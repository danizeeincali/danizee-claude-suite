# /w-hotreload

Simulator-only Swift hot reload for an iOS app on the Mac. Save a Swift file and the running simulator app changes in seconds (first reload of a session about 18 s, then 3 to 6 s), without a rebuild. Every save gives one JSON line, so you know if it worked before you take a screenshot. Built on InjectionLite 3.0.3 (MIT); nothing it adds ships in the app.

## Usage
```
/w-hotreload              start hot reload in this app and work in the edit-wait-look loop
/w-hotreload setup        add it to an app that has never used it
/w-hotreload stop         quit it and free the disk
/hr                       (alias)
```

Every command is one script, run from the app repository: `.claude/helpers/hotreload/hotreload.sh <verb>`. Read `.claude/helpers/hotreload/README.md` once for the details.

## Before you start
- **Mac only.** It needs Xcode and the iOS Simulator. In a cloud container (Linux, no `xcrun`) say so in one line: in a Claude project the work goes to the owner's Mac through Remote Control. `hotreload.sh plan` prints the commands and works anywhere.
- If `.claude/helpers/hotreload/hotreload.sh` is missing, say so in one line and stop: the suite is not installed here.
- It needs a `project.yml` (XcodeGen) at the repository root.
- **One build at a time.** `build` and `loader` refuse while any other xcodebuild runs, which may be another thread's build. Wait for it; never kill another build, and never set `HOTRELOAD_ALLOW_PARALLEL=1` on a shared Mac.
- Simulator and Debug only. Never use it for a TestFlight, App Store or Release build, and never add InjectionLite to project.yml.

## 1. Set up (once per app)
1. `hotreload.sh setup` copies `HotReload.swift` to `<App>/Debug/` and adds `.hotreload/` to .gitignore.
2. Add `.hotReloadable()` to the root view in the App file (for example `ContentView().hotReloadable()`). Commit both on the work branch.

## 2. Start (once per session)
1. `hotreload.sh loader` (once per checkout, about a minute).
2. `hotreload.sh build` (a normal Debug build into `.hotreload/DerivedData`). Only errors and warnings are printed; the full log is `.hotreload/build.log`.
3. `hotreload.sh run` installs and launches the app on the "EziHQ Hot Reload" simulator and waits for the ready event.

## 3. The loop
For each change:
1. **Decide first: reload or rebuild.** Changing what code does reloads: view bodies, layout, colours, fonts, copy, view-model logic, tap handlers. Changing what something is needs `build` then `run`: stored properties, enum cases, function signatures, new types, generics, launch code, assets, Info.plist, project.yml, packages, macros.
2. Edit and save one file.
3. `hotreload.sh wait <that file>`. It prints one JSON line and exits:
   - **0** reloaded. `"redrawn":true` means the new view is on screen. `"redrawn":false` means no redraw was seen in 3 s: check `.hotReloadable()` is on the root view, then take the screenshot a moment later.
   - **1** failed. `"action":"fix"`: the errors are on stderr as `file:line: message`; fix them and save again. `"action":"rebuild"` (a changed type shape, or no build log): `build`, then `run`.
   - **2** no result in 30 s (`HOTRELOAD_TIMEOUT`). Look at `hotreload.sh events`, then rebuild.
   - **3** hot reload is not running: `run`.
4. `hotreload.sh shot` saves `.hotreload/shot.png`. Open it and look before moving on.
5. After a reload, @State inside the tree starts again (an open sheet closes). Navigate back with the UI if needed.

Hot reload is for seeing changes fast. It does not replace the tests: run the project's checks as usual before you commit.

## 4. Finish
1. `hotreload.sh stop`.
2. `rm -rf .hotreload` in the app repository: the build output is about 550 MB.
3. Delete the simulator if this Mac is short of disk: `xcrun simctl delete "EziHQ Hot Reload"`.

## Never
- Never commit `.hotreload/`, never put the hot reload build settings in project.yml, and never ship the loader.
- Never start a second xcodebuild while one runs.
