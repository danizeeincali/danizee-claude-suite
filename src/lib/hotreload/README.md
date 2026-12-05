# Hot reload for agents (simulator only)

Save a Swift file and see the change in the running simulator app in seconds, without a
rebuild. Measured on Dani's 8 GB M1 with Rota (2026-12-04): the first reload of a session took
about 18 s, later ones 3 to 6 s (compile 2 to 3 s, then link and rebind), against about a minute
for a rebuild and relaunch. Made for coding agents: every save gives one JSON line, and `wait` exits 0 when the
reload worked and 1 with `file:line` errors when it did not.

It runs on the Mac only (it needs Xcode and the iOS Simulator), never in a cloud container.
Based on Aswin's write-up of Swift hot reload for agents (X, 2026-12-02) and
[InjectionLite](https://github.com/johnno1962/InjectionLite) by John Holdsworth (MIT), pinned
to 3.0.3 in `Loader/Package.swift`.

## It never ships
- InjectionLite is not a dependency of the app. `Loader/` builds it as a separate library that is
  inserted at launch with `SIMCTL_CHILD_DYLD_INSERT_LIBRARIES`, on the simulator only.
- The hot reload build is a Debug build into `.hotreload/DerivedData` (ignored by git). Its extra
  settings (`-Xlinker -interposable`, `EMIT_FRONTEND_COMMAND_LINES=YES`,
  `COMPILATION_CACHE_ENABLE_CACHING=NO`) are passed on the xcodebuild command line; project.yml
  is not changed, so Release, TestFlight and App Store builds are exactly as before.
- The only file in the app is `<App>/Debug/HotReload.swift`, whose observer is inside `#if DEBUG`.

## Use it (from the app repository, on the Mac)
```
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh setup    # once per app
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh loader   # once per checkout, and after a pin bump
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh build    # a normal Debug build, once
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh run      # installs and launches with hot reload
# edit Rota/Screens/WeekView.swift, then:
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh wait Rota/Screens/WeekView.swift
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh shot     # screenshot to .hotreload/shot.png
cd ~/code/rota && rm -rf .hotreload                   # when done: the build output is about 550 MB
cd ~/code/rota && .claude/helpers/hotreload/hotreload.sh stop
```
`build` and `loader` refuse to start while another xcodebuild runs: the Mac builds one thing at
a time. Hot reload uses its own simulator, "EziHQ Hot Reload" (`HOTRELOAD_DEVICE` picks another,
for example one that is already booted, to save memory). It watches only the worktree it was
launched from, so agents in other worktrees don't collide.

`wait` returns once the new view is on screen (`"redrawn":true`), so a `shot` right after it shows
the change. If no redraw is reported within 3 s it still exits 0 with `"redrawn":false` and a
hint: check that `.hotReloadable()` is on the root view, and take the screenshot a moment later.

`wait` prints one JSON line: `{"result":"reloaded","file":"WeekView.swift","ms":4120,"redrawn":true,...}` or
`{"result":"failed","reason":"compile","action":"fix","errors":[...]}`. Exit codes: 0 reloaded,
1 failed, 2 no result within `HOTRELOAD_TIMEOUT` seconds (30), 3 hot reload not running.
`events` shows the last 20 events; the raw app output is `.hotreload/app.log`, and `build` keeps
its full output in `.hotreload/build.log` and prints only errors and warnings. If the build's log comes out cut off
(it happens on a first build), `build` builds once more; `buildlog` prints the log hot reload reads. One save can
trigger two recompiles; `wait` returns on the first result.

## What reloads and what needs a rebuild
Changed what code does: it reloads. Changed what something is: rebuild (`build`, then `run`).
- Reloads: view bodies and layout, colours, fonts, copy, view-model logic, tap handlers.
- Rebuild: stored properties, enum cases, function signatures, new types, generics, launch code,
  assets, Info.plist, project.yml, packages, macros. A changed type size is blocked and reported as
  `"reason":"type-shape","action":"rebuild"`.

Decide before saving. Edits in a package under `Core/` reload too when they change only code.

## SwiftUI
Put `.hotReloadable()` on the root view in the App file (once per app). After each reload it
redraws the window: models held by the App keep their state, @State inside the tree starts
again (an open sheet closes). Navigate back with the UI if needed.

## Install into an app
claude-suite installs this folder as `.claude/helpers/hotreload` in every repo, and `/hr` runs it.
In an iOS app (a repo with project.yml), run `hotreload.sh setup` once: it adds
`<App>/Debug/HotReload.swift` and the .gitignore lines; then add `.hotReloadable()` to the root
view. Bump the InjectionLite pin in `Loader/Package.swift` when Xcode changes and check one reload.
