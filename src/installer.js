/**
 * Main Installer for Danizee Claude Suite
 * Orchestrates plugin installation and configuration
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync, execFileSync } from 'child_process';
import { runConflictChecks } from './utils/conflicts.js';
import { mergeSettings, removeSettings, readSettings, mergeHooks } from './utils/settings.js';
import { writeWorkflowShortcuts, shortcutsExist } from './utils/shortcuts.js';
import * as ruflo from './plugins/ruflo.js';
// Backward compat alias
const claudeFlow = ruflo;
import * as compoundEngineering from './plugins/compound-engineering.js';
import * as frontendDesign from './plugins/frontend-design.js';
import * as dotShortcuts from './plugins/dot-shortcuts.js';
import * as pmShortcuts from './plugins/pm-shortcuts.js';
import * as terminalAgents from './plugins/terminal-agents.js';
import * as autoresearch from './plugins/autoresearch.js';
import * as marathon from './plugins/marathon.js';
import * as bbs from './plugins/bbs.js';
import * as kit from './plugins/kit.js';
import * as persona from './plugins/persona.js';
import * as projects from './plugins/projects.js';
import * as links from './plugins/links.js';
import * as hotreload from './plugins/hotreload.js';
import * as aeo from './plugins/aeo.js';
import * as bc from './plugins/bc.js';
import { checkShadowing } from './lib/marathon/shadow.js';
import os from 'os';

// Get directory of this file for template resolution
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Write a file only when nothing is there yet, so `update` never wipes a project-owned file.
 */
async function writeIfAbsent(filePath, content) {
  try {
    await fs.writeFile(filePath, content, { encoding: 'utf-8', flag: 'wx' });
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  }
}

/**
 * DaniZee Suite Installer
 */
export class DaniZeeSuiteInstaller {
  constructor(options = {}) {
    this.targetDir = options.path || process.cwd();
    this.claudeDir = path.join(this.targetDir, '.claude');
    this.force = options.force || false;
    this.dryRun = options.dryRun || false;
    this.keepSettings = options.keepSettings || false;
    this.withPm = options.withPm || false;
    // User-level commands live here; a same-named file silently shadows a suite command
    this.homeDir = options.homeDir || os.homedir();
  }

  /**
   * Suite command names that a ~/.claude/commands/<name>.md would shadow
   */
  async checkShadowing() {
    const names = Object.keys(dotShortcuts.getCommands());
    return checkShadowing(path.join(this.homeDir, '.claude', 'commands'), names);
  }

  /**
   * Run the installation
   */
  async install() {
    // Check required tools first
    const toolStatus = this.checkRequiredTools();

    // Check for conflicts
    const conflictCheck = await runConflictChecks(this.claudeDir, {
      force: this.force
    });

    if (conflictCheck.hasConflicts && !this.force) {
      const errors = conflictCheck.conflicts.map(c => c.message).join('\n');
      throw new Error(`Installation conflicts detected:\n${errors}`);
    }

    if (this.dryRun) {
      return this.dryRunReport();
    }

    // Before any write: an unreadable settings.json stops here, not after half the files are replaced
    await readSettings(this.claudeDir);
    await terminalAgents.readMcpJson(this.targetDir);

    // Create .claude directory structure
    await this.createDirectoryStructure();

    // Install plugins
    const results = await this.installPlugins();

    // Install Pure Ralph templates
    const ralphResult = await this.installRalphTemplates();

    // Merge settings (marathon and /bc hooks registered idempotently)
    await mergeSettings(this.claudeDir, {
      force: this.force,
      targetDir: this.targetDir,
      hooks: mergeHooks(marathon.getHookEntries(), bc.getHookEntries()),
      onRetiredAllowRules: (rules) => {
        console.log(`Removed ${rules.length === 1 ? 'an allow rule' : 'allow rules'} from .claude/settings.json: ${rules.join(', ')}. `
          + 'An allow rule skips auto mode\'s check of the command; auto mode still approves the safe uses. '
          + 'Put a rule back by hand if a headless wake-up needs it, and later updates will leave it.');
      }
    });

    // Generate WORKFLOW-SHORTCUTS.md
    await writeWorkflowShortcuts(this.targetDir);

    // Create helper scripts
    await this.createHelperScripts();

    // Run post-init hook if it exists
    await this.runPostInitHook();

    // Warn about user-level commands that would shadow suite commands
    const shadowing = await this.checkShadowing();

    return {
      success: true,
      plugins: results,
      ralph: ralphResult,
      shortcuts: path.join(this.targetDir, 'WORKFLOW-SHORTCUTS.md'),
      tools: toolStatus,
      shadowing
    };
  }

  /**
   * Create directory structure
   */
  async createDirectoryStructure() {
    const dirs = [
      this.claudeDir,
      path.join(this.claudeDir, 'commands', 'workflows'),
      path.join(this.claudeDir, 'commands', 'coordination'),
      path.join(this.claudeDir, 'commands', 'analysis'),
      path.join(this.claudeDir, 'commands', '.shortcuts'),
      path.join(this.claudeDir, 'helpers'),
      path.join(this.claudeDir, 'ralph'),
      path.join(this.claudeDir, 'plans')
    ];

    for (const dir of dirs) {
      await fs.mkdir(dir, { recursive: true });
    }

    // Create specs directory at project root for Ralph specs
    await fs.mkdir(path.join(this.targetDir, 'specs'), { recursive: true });
  }

  /**
   * Install Pure Ralph templates
   */
  async installRalphTemplates() {
    const ralphDir = path.join(this.claudeDir, 'ralph');
    const templatesDir = path.join(__dirname, 'templates', 'ralph');

    // Files to copy from templates
    const templateFiles = [
      'loop.sh',
      'PROMPT_build.md',
      'PROMPT_plan.md',
      'AGENTS.md',
      'IMPLEMENTATION_PLAN.md'
    ];
    // The project owns these once seeded: AGENTS.md holds its own validation commands and
    // IMPLEMENTATION_PLAN.md is the loop's live task state. `update` must never overwrite them.
    const projectOwned = new Set(['AGENTS.md', 'IMPLEMENTATION_PLAN.md']);

    for (const file of templateFiles) {
      const sourcePath = path.join(templatesDir, file);
      const destPath = path.join(ralphDir, file);

      try {
        const content = await fs.readFile(sourcePath, 'utf-8');
        if (projectOwned.has(file)) {
          await writeIfAbsent(destPath, content);
          continue;
        }
        await fs.writeFile(destPath, content, 'utf-8');

        // Make loop.sh executable
        if (file === 'loop.sh') {
          await fs.chmod(destPath, 0o755);
        }
      } catch (err) {
        // Template file doesn't exist yet (during development), skip
        console.warn(`Warning: Could not copy Ralph template ${file}: ${err.message}`);
      }
    }

    // Create .gitkeep in specs directory (left alone if the project already has one)
    await writeIfAbsent(
      path.join(this.targetDir, 'specs', '.gitkeep'),
      '# Place Ralph specification files here\n'
    );

    return {
      ralphDir,
      files: templateFiles
    };
  }

  /**
   * Install all plugins
   */
  async installPlugins() {
    const results = [];

    // Install Claude Flow
    results.push(await claudeFlow.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Compound Engineering
    results.push(await compoundEngineering.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Frontend Design
    results.push(await frontendDesign.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Dot Shortcuts (/.full-cycle, /.tdd, etc.)
    results.push(await dotShortcuts.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Terminal Agents MCP server
    results.push(await terminalAgents.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Autoresearch skill, command, and hook
    results.push(await autoresearch.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Marathon helpers, hooks, reviewer kit and rules
    results.push(await marathon.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the /bc helper and its compaction hooks; it imports the marathon library installed above
    results.push(await bc.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install BBS (beg, borrow, steal) helpers; its handoff imports the marathon library installed above
    results.push(await bbs.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the kit helpers (review and safety tools rebuilt from /w-bbs audits)
    results.push(await kit.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the persona-testing helpers (AI testers walk a product from a project file)
    results.push(await persona.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the link thread helpers (read pasted X, LinkedIn and article links into a link library)
    results.push(await links.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install Swift hot reload for agents (simulator-only, Mac-only; nothing it adds ships in the app)
    results.push(await hotreload.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the AEO helper (how often AI tools name the product; config-driven, the project's aeo/ is never written)
    results.push(await aeo.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install the Claude projects rules (standing threads, /mt and /pt, /bc, pushing) into .claude/rules/
    results.push(await projects.install(this.claudeDir, {
      dryRun: this.dryRun,
      targetDir: this.targetDir
    }));

    // Install PM Module (if opted in)
    if (this.withPm) {
      results.push(await pmShortcuts.install(this.claudeDir, {
        dryRun: this.dryRun,
        targetDir: this.targetDir
      }));

      // Initialize PM database
      if (!this.dryRun) {
        try {
          const dataDir = path.join(this.targetDir, 'data');
          await fs.mkdir(dataDir, { recursive: true });
          const { initDatabase } = await import('./lib/db.js');
          initDatabase(path.join(dataDir, 'chief-of-staff.db'));
        } catch (err) {
          console.warn(`Warning: Could not initialize PM database: ${err.message}`);
          console.warn('Install better-sqlite3 to enable PM features: npm install better-sqlite3');
        }
      }
    }

    return results;
  }

  /**
   * Create helper scripts
   */
  async createHelperScripts() {
    const helpersDir = path.join(this.claudeDir, 'helpers');

    // Quick start script
    const quickStart = `#!/bin/bash
# Danizee Claude Suite Quick Start

echo "🚀 Danizee Claude Suite Quick Start"
echo ""
echo "Available workflows:"
echo "  • Full Cycle:     'Run the full cycle workflow on [feature]'"
echo "  • Swarm Build:    'Use swarm to build [task]'"
echo "  • TDD:            'TDD workflow for [feature]'"
echo "  • Full TDD Swarm: 'Full TDD Swarm on [feature]'"
echo "  • Quick Fix:      'Quick fix for [bug]'"
echo "  • Deep Debug:     'Debug workflow for [issue]'"
echo "  • Full Review:    'Full review of PR [number]'"
echo ""
echo "See WORKFLOW-SHORTCUTS.md for complete documentation."
`;

    await fs.writeFile(
      path.join(helpersDir, 'quick-start.sh'),
      quickStart,
      { mode: 0o755 }
    );

    // MCP setup script
    const mcpSetup = `#!/bin/bash
# Setup Claude Flow MCP Server

echo "Setting up Claude Flow MCP server..."
npx ruflo@latest mcp start

echo ""
echo "MCP server started. You can now use memory and swarm operations."
`;

    await fs.writeFile(
      path.join(helpersDir, 'setup-mcp.sh'),
      mcpSetup,
      { mode: 0o755 }
    );
  }

  /**
   * Run post-init hook if .claude/hooks/post-init.sh exists
   */
  async runPostInitHook() {
    const hookPath = path.join(this.claudeDir, 'hooks', 'post-init.sh');

    try {
      await fs.access(hookPath, fs.constants.X_OK);
    } catch {
      // No hook or not executable — skip silently
      return;
    }

    try {
      execFileSync(hookPath, [], {
        cwd: this.targetDir,
        stdio: 'pipe',
        timeout: 30000,
      });
    } catch (err) {
      console.warn(`Warning: post-init hook failed: ${err.message}`);
    }
  }

  /**
   * Check for required tools (gh CLI, etc.)
   * Returns array of tool status objects
   */
  checkRequiredTools() {
    const tools = [];

    // Check GitHub CLI
    try {
      const version = execSync('gh --version', { stdio: 'pipe', encoding: 'utf-8' });
      const versionMatch = version.match(/gh version ([\d.]+)/);
      tools.push({
        name: 'gh',
        displayName: 'GitHub CLI',
        installed: true,
        version: versionMatch ? versionMatch[1] : 'unknown'
      });
    } catch {
      tools.push({
        name: 'gh',
        displayName: 'GitHub CLI',
        installed: false,
        installInstructions: [
          'macOS:   brew install gh',
          'Linux:   sudo apt install gh  (or: sudo dnf install gh)',
          'Windows: winget install GitHub.cli',
          'Or visit: https://cli.github.com/'
        ]
      });
    }

    return tools;
  }

  /**
   * Check installation status
   */
  async check() {
    const status = {
      installed: false,
      claudeDir: false,
      settings: false,
      shortcuts: false,
      ralph: false,
      plugins: {
        claudeFlow: false,
        compoundEngineering: false,
        frontendDesign: false,
        dotShortcuts: false,
        pmShortcuts: false,
        terminalAgents: false,
        marathon: false,
        bc: false,
        bbs: false,
        kit: false,
        persona: false,
        links: false,
        hotreload: false,
        aeo: false,
        projects: false
      },
      shadowing: []
    };

    // Check .claude directory
    try {
      await fs.access(this.claudeDir);
      status.claudeDir = true;
    } catch {
      return status;
    }

    // Check settings
    try {
      const settings = await readSettings(this.claudeDir);
      status.settings = !!settings['danizee-suite'];
    } catch (err) {
      status.settingsError = err.message;
    }

    // Check shortcuts
    status.shortcuts = await shortcutsExist(this.targetDir);

    // Check Ralph installation
    try {
      const ralphDir = path.join(this.claudeDir, 'ralph');
      await fs.access(path.join(ralphDir, 'loop.sh'));
      status.ralph = true;
    } catch {
      status.ralph = false;
    }

    // Check plugins
    status.plugins.claudeFlow = await claudeFlow.isInstalled(this.claudeDir);
    status.plugins.compoundEngineering = await compoundEngineering.isInstalled(this.claudeDir);
    status.plugins.frontendDesign = await frontendDesign.isInstalled(this.claudeDir);
    status.plugins.dotShortcuts = await dotShortcuts.isInstalled(this.claudeDir);
    status.plugins.pmShortcuts = await pmShortcuts.isInstalled(this.claudeDir);
    status.plugins.terminalAgents = await terminalAgents.isInstalled(this.claudeDir);
    status.plugins.marathon = await marathon.isInstalled(this.claudeDir);
    status.plugins.bc = await bc.isInstalled(this.claudeDir);
    status.plugins.bbs = await bbs.isInstalled(this.claudeDir);
    status.plugins.kit = await kit.isInstalled(this.claudeDir);
    status.plugins.persona = await persona.isInstalled(this.claudeDir);
    status.plugins.links = await links.isInstalled(this.claudeDir);
    status.plugins.hotreload = await hotreload.isInstalled(this.claudeDir);
    status.plugins.aeo = await aeo.isInstalled(this.claudeDir);
    status.plugins.projects = await projects.isInstalled(this.claudeDir);
    status.shadowing = await this.checkShadowing();

    // Overall status (core plugins only — PM is optional)
    status.installed = status.claudeDir &&
      status.settings &&
      status.shortcuts &&
      status.ralph &&
      status.plugins.claudeFlow &&
      status.plugins.compoundEngineering &&
      status.plugins.frontendDesign &&
      status.plugins.dotShortcuts;

    return status;
  }

  /**
   * Uninstall the suite
   */
  async uninstall() {
    // Before any removal: the plugins below rewrite settings.json, and an unreadable one must stop all of it
    await readSettings(this.claudeDir);

    // Remove plugins
    await claudeFlow.uninstall(this.claudeDir);
    await compoundEngineering.uninstall(this.claudeDir);
    await frontendDesign.uninstall(this.claudeDir);
    await dotShortcuts.uninstall(this.claudeDir);
    // The Agent Cookbook plugin was removed; clear the marker an older install left
    try {
      await fs.unlink(path.join(this.claudeDir, 'agent-cookbook.json'));
    } catch {
      // Doesn't exist
    }
    await pmShortcuts.uninstall(this.claudeDir);
    await terminalAgents.uninstall(this.claudeDir, { targetDir: this.targetDir });
    await autoresearch.uninstall(this.claudeDir);
    await marathon.uninstall(this.claudeDir);
    await bc.uninstall(this.claudeDir);
    await bbs.uninstall(this.claudeDir);
    await kit.uninstall(this.claudeDir);
    await persona.uninstall(this.claudeDir);
    await links.uninstall(this.claudeDir);
    await hotreload.uninstall(this.claudeDir);
    await aeo.uninstall(this.claudeDir);
    await projects.uninstall(this.claudeDir);

    // Remove settings
    await removeSettings(this.claudeDir, this.keepSettings);

    // Remove WORKFLOW-SHORTCUTS.md
    try {
      await fs.unlink(path.join(this.targetDir, 'WORKFLOW-SHORTCUTS.md'));
    } catch {
      // File doesn't exist
    }

    // Remove helpers
    try {
      await fs.rm(path.join(this.claudeDir, 'helpers'), { recursive: true });
    } catch {
      // Directory doesn't exist
    }

    // Remove Ralph directory
    try {
      await fs.rm(path.join(this.claudeDir, 'ralph'), { recursive: true });
    } catch {
      // Directory doesn't exist
    }

    // Remove plans directory
    try {
      await fs.rm(path.join(this.claudeDir, 'plans'), { recursive: true });
    } catch {
      // Directory doesn't exist
    }

    // Remove empty command directories
    const commandDirs = ['workflows', 'coordination', 'analysis', '.shortcuts'];
    for (const dir of commandDirs) {
      try {
        await fs.rmdir(path.join(this.claudeDir, 'commands', dir));
      } catch {
        // Not empty or doesn't exist
      }
    }

    try {
      await fs.rmdir(path.join(this.claudeDir, 'commands'));
    } catch {
      // Not empty
    }

    return { success: true };
  }

  /**
   * Generate dry run report
   */
  async dryRunReport() {
    return {
      dryRun: true,
      wouldCreate: [
        `${this.claudeDir}/`,
        `${this.claudeDir}/commands/workflows/`,
        `${this.claudeDir}/commands/coordination/`,
        `${this.claudeDir}/commands/analysis/`,
        `${this.claudeDir}/commands/.shortcuts/`,
        `${this.claudeDir}/helpers/`,
        `${this.claudeDir}/ralph/`,
        `${this.claudeDir}/ralph/loop.sh`,
        `${this.claudeDir}/ralph/PROMPT_build.md`,
        `${this.claudeDir}/ralph/PROMPT_plan.md`,
        `${this.claudeDir}/ralph/AGENTS.md`,
        `${this.claudeDir}/ralph/IMPLEMENTATION_PLAN.md`,
        `${this.claudeDir}/plans/`,
        `${this.claudeDir}/settings.json`,
        `${this.targetDir}/specs/`,
        `${this.targetDir}/WORKFLOW-SHORTCUTS.md`,
        `${this.targetDir}/docs/solutions/`
      ],
      plugins: [
        'claude-flow',
        'compound-engineering',
        'frontend-design',
        'dot-shortcuts',
        'pure-ralph',
        'marathon',
        'bc',
        'bbs',
        'kit',
        'persona',
        'links',
        'hotreload',
        'aeo',
        'projects',
        ...(this.withPm ? ['pm-shortcuts'] : [])
      ]
    };
  }
}

export default DaniZeeSuiteInstaller;
