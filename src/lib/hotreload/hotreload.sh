#!/usr/bin/env bash
# Simulator-only Swift hot reload for agents. Run it from an app repository on the Mac.
# Release, TestFlight and App Store builds never contain any of it: InjectionLite is injected at
# launch into a Debug build on the simulator, and project.yml is never changed. See README.md.
#
#   hotreload.sh setup       add HotReload.swift and the .gitignore lines to this app (once)
#   hotreload.sh loader      build the InjectionLite library once (about a minute)
#   hotreload.sh build       Debug build of the app for hot reload (a full build: run after
#                            changing what something is, assets, project.yml or packages)
#   hotreload.sh run         install and launch on the hot reload simulator, start the event log
#   hotreload.sh wait [file] wait for the reload of a save: exit 0 reloaded, 1 failed, 2 timeout,
#                            3 not running; one JSON line on stdout, errors as file:line on stderr
#   hotreload.sh events [n]  the last n events, one JSON line each
#   hotreload.sh shot [png]  screenshot of the hot reload simulator (relative names go in .hotreload/)
#   hotreload.sh status      what is built and running
#   hotreload.sh buildlog    the newest whole build log, the one hot reload reads
#   hotreload.sh stop        quit the app and the event log
#   hotreload.sh plan        print the commands, run nothing (works on Linux)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="${HOTRELOAD_APP_ROOT:-$(git -C "$PWD" rev-parse --show-toplevel 2>/dev/null || pwd)}"
STATE="$APP_ROOT/.hotreload"
DD="$STATE/DerivedData"            # the name keeps InjectionLite from reloading generated files
DEVICE_NAME="${HOTRELOAD_DEVICE:-EziHQ Hot Reload}"
DEVICE_TYPE="${HOTRELOAD_DEVICE_TYPE:-iPhone 17}"
DRY="${HOTRELOAD_DRY_RUN:-0}"

die() { echo "hotreload: $*" >&2; exit 64; }
[ -f "$APP_ROOT/project.yml" ] || die "no project.yml in $APP_ROOT"
APP_NAME="$(sed -n 's/^name:[[:space:]]*//p' "$APP_ROOT/project.yml" | head -1 | tr -d '"')"
BUNDLE_ID="$(sed -n 's/.*PRODUCT_BUNDLE_IDENTIFIER:[[:space:]]*//p' "$APP_ROOT/project.yml" | head -1 | tr -d '"')"
[ -n "$APP_NAME" ] && [ -n "$BUNDLE_ID" ] || die "could not read name and PRODUCT_BUNDLE_IDENTIFIER from project.yml"

# Prints a command; runs it unless this is a dry run.
run() { printf '+'; printf ' %q' "$@" | sed 's/\\ / /g'; printf '\n'; [ "$DRY" = 1 ] || "$@"; }

one_build_at_a_time() {
  [ "$DRY" = 1 ] || [ "${HOTRELOAD_ALLOW_PARALLEL:-0}" = 1 ] && return 0
  if pgrep -x xcodebuild >/dev/null 2>&1; then
    die "another xcodebuild is running (maybe another thread's build). Wait for it; this Mac runs one build at a time."
  fi
}

udid() {
  if [ -n "${HOTRELOAD_UDID:-}" ]; then echo "$HOTRELOAD_UDID"; return; fi
  local id
  id="$(xcrun simctl list devices available -j | node -e '
    let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
      const all=Object.values(JSON.parse(s).devices).flat();
      const d=all.find(x=>x.name===process.argv[1]); if(d) console.log(d.udid);})' "$DEVICE_NAME")"
  if [ -z "$id" ]; then
    id="$(xcrun simctl create "$DEVICE_NAME" "$DEVICE_TYPE")"
    echo "hotreload: created simulator \"$DEVICE_NAME\" ($DEVICE_TYPE)" >&2
  fi
  echo "$id"
}

loader_path() {
  if [ -n "${HOTRELOAD_LOADER:-}" ]; then echo "$HOTRELOAD_LOADER"; return; fi
  find "$STATE/LoaderData/Build/Products/Debug-iphonesimulator" \
    \( -path '*HotReloadLoader.framework/HotReloadLoader' -o -name 'libHotReloadLoader.dylib' \) \
    -type f 2>/dev/null | head -1
}

# The newest build log that is a whole gzip file. A fresh build can leave a cut-off log (seen on
# Dani's Mac: 40,960 bytes, fails gunzip -t, though xcodebuild exited 0), and InjectionLite then
# cannot find any compile command, so a cut-off log is skipped.
newest_build_log() {
  if [ "$DRY" = 1 ]; then echo "$DD/Logs/Build/<newest>.xcactivitylog"; return; fi
  ls -t "$DD"/Logs/Build/*.xcactivitylog 2>/dev/null | while IFS= read -r f; do
    if gunzip -t "$f" 2>/dev/null; then echo "$f"; break; fi
  done || true   # with pipefail, no logs (or ls cut short by break) must not stop the script
}

cmd_loader() {
  one_build_at_a_time
  mkdir -p "$STATE"
  (cd "$HERE/Loader" && run xcodebuild -scheme HotReloadLoader -configuration Debug \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$STATE/LoaderData" \
    -skipPackagePluginValidation -quiet build)
  [ "$DRY" = 1 ] || { [ -n "$(loader_path)" ] && echo "hotreload: loader ready at $(loader_path)"; } || die "loader built but not found"
}

cmd_build() {
  one_build_at_a_time
  local id; id="$(udid)"
  mkdir -p "$STATE"
  (cd "$APP_ROOT" && run xcodegen generate --quiet)
  local cmd=(xcodebuild -project "$APP_NAME.xcodeproj" -scheme "$APP_NAME"
    -configuration Debug -destination "id=$id" -derivedDataPath "$DD" -quiet
    'OTHER_LDFLAGS=$(inherited) -Xlinker -interposable'
    EMIT_FRONTEND_COMMAND_LINES=YES COMPILATION_CACHE_ENABLE_CACHING=NO build)
  # EMIT_FRONTEND_COMMAND_LINES prints tens of KB of compiler command lines even with -quiet;
  # keep them in build.log and show only errors and warnings.
  if [ "$DRY" = 1 ]; then printf '+'; printf ' %s' "${cmd[@]}"; printf ' > %s 2>&1\n' "$STATE/build.log"; return 0; fi
  local rc=0
  (cd "$APP_ROOT" && "${cmd[@]}") > "$STATE/build.log" 2>&1 || rc=$?
  grep -E '(error|warning): ' "$STATE/build.log" | grep -Ev 'swift-frontend|-frontend ' | sort -u | head -40 || true
  if [ "$rc" -ne 0 ]; then echo "hotreload: build failed (exit $rc). Full log: $STATE/build.log" >&2; exit "$rc"; fi
  # A cut-off newest log leaves hot reload without compile commands. A second (incremental, a few
  # seconds) build writes a fresh one; do that once.
  local newest; newest="$(ls -t "$DD"/Logs/Build/*.xcactivitylog 2>/dev/null | head -1)"
  if [ -n "$newest" ] && ! gunzip -t "$newest" 2>/dev/null; then
    echo "hotreload: the build log was cut off; building once more so hot reload can read it." >&2
    (cd "$APP_ROOT" && "${cmd[@]}") >> "$STATE/build.log" 2>&1 || { echo "hotreload: second build failed. Full log: $STATE/build.log" >&2; exit 1; }
  fi
  [ -n "$(newest_build_log)" ] || echo "hotreload: no readable build log yet; hot reload will ask for a rebuild." >&2
  echo "hotreload: build ok. Full log: $STATE/build.log"
}

stop_follower() {
  if [ -f "$STATE/follower.pid" ]; then kill "$(cat "$STATE/follower.pid")" 2>/dev/null || true; rm -f "$STATE/follower.pid"; fi
}

cmd_run() {
  local id loader app buildlog
  id="$(udid)"; loader="$(loader_path)"; app="$DD/Build/Products/Debug-iphonesimulator/$APP_NAME.app"
  buildlog="$(newest_build_log)"
  if [ "$DRY" != 1 ]; then
    [ -n "$loader" ] || die "no loader yet: run hotreload.sh loader"
    [ -d "$app" ] || die "no hot reload build yet: run hotreload.sh build"
    [ -n "$buildlog" ] || die "no build log in $DD: run hotreload.sh build"
  fi
  local extra=()
  # InjectionLite's boot code imports XCTest; if the loader links it, let dyld find it.
  if [ "$DRY" = 1 ] || otool -L "$loader" 2>/dev/null | grep -q XCTest; then
    local plat; plat="$( [ "$DRY" = 1 ] && echo '<iphonesimulator platform>' || xcrun --sdk iphonesimulator --show-sdk-platform-path)"
    extra+=("SIMCTL_CHILD_DYLD_FALLBACK_FRAMEWORK_PATH=$plat/Developer/Library/Frameworks"
            "SIMCTL_CHILD_DYLD_FALLBACK_LIBRARY_PATH=$plat/Developer/usr/lib")
  fi
  [ "$DRY" = 1 ] || { stop_follower; mkdir -p "$STATE"; : > "$STATE/app.log"; : > "$STATE/events.jsonl"; }
  run xcrun simctl bootstatus "$id" -b
  [ "${HOTRELOAD_SHOW:-0}" = 1 ] && run open -a Simulator --args -CurrentDeviceUDID "$id"
  run xcrun simctl install "$id" "$app"
  if [ "$DRY" = 1 ]; then
    echo "+ node $HERE/events.mjs follow $STATE/app.log $STATE/events.jsonl &"
  else
    nohup node "$HERE/events.mjs" follow "$STATE/app.log" "$STATE/events.jsonl" >/dev/null 2>&1 &
    echo $! > "$STATE/follower.pid"
  fi
  run env "SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=$loader" "SIMCTL_CHILD_INJECTION_DIRECTORIES=$APP_ROOT" \
    SIMCTL_CHILD_NSUnbufferedIO=YES ${extra[@]+"${extra[@]}"} \
    xcrun simctl launch --terminate-running-process --stdout="$STATE/app.log" --stderr="$STATE/app.log" \
    "$id" "$BUNDLE_ID" -HotReloadingBuildLogsDir "$buildlog"
  [ "$DRY" = 1 ] && return 0
  for _ in $(seq 1 40); do
    if grep -q '"event":"ready"' "$STATE/events.jsonl" 2>/dev/null; then
      echo "hotreload: $APP_NAME is running with hot reload. Save a file, then: .claude/helpers/hotreload/hotreload.sh wait <file>"
      return 0
    fi
    sleep 0.5
  done
  echo "hotreload: the app started but InjectionLite did not report in 20 s. Last lines of $STATE/app.log:" >&2
  tail -20 "$STATE/app.log" >&2
  stop_follower
  exit 1
}

# Adds the Debug-only SwiftUI hook to the app and the ignore lines. Never touches project.yml.
cmd_setup() {
  [ -d "$APP_ROOT/$APP_NAME" ] || die "no app folder $APP_ROOT/$APP_NAME"
  local dest="$APP_ROOT/$APP_NAME/Debug/HotReload.swift"
  if [ "$DRY" = 1 ]; then echo "+ cp $HERE/HotReload.swift $dest"; return 0; fi
  mkdir -p "$(dirname "$dest")"
  cp "$HERE/HotReload.swift" "$dest"
  touch "$APP_ROOT/.gitignore"
  local line
  for line in ".hotreload/" ".claude/helpers/hotreload/Loader/.swiftpm/"; do
    grep -qxF "$line" "$APP_ROOT/.gitignore" || { [ -z "$(tail -c1 "$APP_ROOT/.gitignore")" ] || echo >> "$APP_ROOT/.gitignore"; echo "$line" >> "$APP_ROOT/.gitignore"; }
  done
  echo "hotreload: added $APP_NAME/Debug/HotReload.swift and the .gitignore lines."
  if grep -rq --include='*.swift' --exclude='HotReload.swift' '\.hotReloadable()' "$APP_ROOT/$APP_NAME" 2>/dev/null; then
    echo "hotreload: .hotReloadable() is on the root view."
  else
    echo "hotreload: add .hotReloadable() to the root view in the App file (the view inside WindowGroup), then build." >&2
  fi
}

cmd_stop() {
  stop_follower
  [ "$DRY" = 1 ] || xcrun simctl terminate "$(udid)" "$BUNDLE_ID" 2>/dev/null || true
  echo "hotreload: stopped"
}

cmd_status() {
  echo "app: $APP_NAME ($BUNDLE_ID)  root: $APP_ROOT"
  echo "simulator: $DEVICE_NAME"
  echo "loader: $(loader_path || true)"
  [ -d "$DD/Build/Products/Debug-iphonesimulator/$APP_NAME.app" ] && echo "build: yes" || echo "build: no"
  if [ -f "$STATE/follower.pid" ] && kill -0 "$(cat "$STATE/follower.pid")" 2>/dev/null; then echo "event log: running"; else echo "event log: stopped"; fi
  [ -f "$STATE/events.jsonl" ] && { echo "last event:"; tail -1 "$STATE/events.jsonl"; } || true
}

case "${1:-}" in
  setup) cmd_setup ;;
  loader) cmd_loader ;;
  build) cmd_build ;;
  run) cmd_run ;;
  wait)
    if [ -n "${2:-}" ]; then exec node "$HERE/events.mjs" wait "$STATE/events.jsonl" --file "$2" --timeout "${HOTRELOAD_TIMEOUT:-30}"; fi
    exec node "$HERE/events.mjs" wait "$STATE/events.jsonl" --timeout "${HOTRELOAD_TIMEOUT:-30}" ;;
  events) exec node "$HERE/events.mjs" tail "$STATE/events.jsonl" "${2:-20}" ;;
  shot)
    # simctl does not use this folder, so give it an absolute path.
    # A relative name goes under .hotreload, which git ignores.
    out="${2:-shot.png}"; case "$out" in /*) ;; *) out="$STATE/$out" ;; esac; mkdir -p "$(dirname "$out")"
    run xcrun simctl io "$(udid)" screenshot "$out" ;;
  buildlog) newest_build_log ;;
  status) cmd_status ;;
  stop) cmd_stop ;;
  plan) DRY=1; echo "# loader"; cmd_loader; echo "# build"; cmd_build; echo "# run"; cmd_run ;;
  *) die "usage: hotreload.sh setup|loader|build|run|wait [file]|events [n]|shot [png]|status|buildlog|stop|plan" ;;
esac
