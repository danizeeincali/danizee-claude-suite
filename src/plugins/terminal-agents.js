/**
 * Terminal Agents Plugin for Danizee Claude Suite
 * Installs the MCP server for terminal agent orchestration (tmux + git worktrees).
 */

import fs from 'fs/promises';
import path from 'path';
import { getMcpServerSource } from '../mcp/terminal-agents.js';

export function getNamespace() {
  return 'terminal-agents';
}

/**
 * Install terminal-agents MCP server
 */
export async function install(claudeDir, options = {}) {
  const targetDir = options.targetDir || path.resolve(claudeDir, '..');

  if (options.dryRun) {
    return { plugin: 'terminal-agents', namespace: getNamespace() };
  }

  // Write MCP server script to helpers/
  const helpersDir = path.join(claudeDir, 'helpers');
  await fs.mkdir(helpersDir, { recursive: true });
  const mcpServerPath = path.join(helpersDir, 'terminal-agents-mcp.js');
  await fs.writeFile(mcpServerPath, getMcpServerSource(), 'utf-8');

  // Configure .mcp.json
  const mcpJsonPath = path.join(targetDir, '.mcp.json');
  const mcpConfig = (await readMcpJson(targetDir)) || { mcpServers: {} };
  if (!mcpConfig.mcpServers || typeof mcpConfig.mcpServers !== 'object') mcpConfig.mcpServers = {};

  mcpConfig.mcpServers['terminal-agents'] = {
    command: 'node',
    args: ['.claude/helpers/terminal-agents-mcp.js'],
  };

  await fs.writeFile(mcpJsonPath, JSON.stringify(mcpConfig, null, 2), 'utf-8');

  return {
    plugin: 'terminal-agents',
    namespace: getNamespace(),
    mcpServerPath,
  };
}

/**
 * The project's .mcp.json, or null when there is none. It lists the owner's own MCP servers: one that does not parse
 * used to be replaced by a file holding only terminal-agents, on every init and update. Now it throws, naming the file.
 */
export async function readMcpJson(targetDir) {
  const mcpJsonPath = path.join(targetDir, '.mcp.json');
  let text;
  try {
    text = await fs.readFile(mcpJsonPath, 'utf-8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`cannot read ${mcpJsonPath}: ${err.message}. Nothing was changed.`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new Error(`${mcpJsonPath} is not valid JSON (${err.message}). Fix it by hand, then run this again. Nothing was changed.`);
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${mcpJsonPath} is not a JSON object. Fix it by hand, then run this again. Nothing was changed.`);
  }
  return value;
}

/**
 * Check if terminal-agents is installed
 */
export async function isInstalled(claudeDir) {
  try {
    await fs.access(path.join(claudeDir, 'helpers', 'terminal-agents-mcp.js'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Uninstall terminal-agents MCP server
 */
export async function uninstall(claudeDir, options = {}) {
  const targetDir = options.targetDir || path.resolve(claudeDir, '..');

  // Remove MCP server file
  try {
    await fs.unlink(path.join(claudeDir, 'helpers', 'terminal-agents-mcp.js'));
  } catch { /* doesn't exist */ }

  // Remove from .mcp.json
  const mcpJsonPath = path.join(targetDir, '.mcp.json');
  try {
    const existing = await fs.readFile(mcpJsonPath, 'utf-8');
    const mcpConfig = JSON.parse(existing);
    if (mcpConfig.mcpServers) {
      delete mcpConfig.mcpServers['terminal-agents'];
      await fs.writeFile(mcpJsonPath, JSON.stringify(mcpConfig, null, 2), 'utf-8');
    }
  } catch { /* file doesn't exist */ }

  // Remove agent registry
  try {
    await fs.unlink(path.join(claudeDir, 'terminal-agents.json'));
  } catch { /* doesn't exist */ }
}

export default { getNamespace, install, isInstalled, uninstall, readMcpJson };
