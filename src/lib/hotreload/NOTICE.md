# Notice

- The hot reload engine is [InjectionLite](https://github.com/johnno1962/InjectionLite) by John
  Holdsworth, MIT licence. It is not copied here: `Loader/Package.swift` fetches it, pinned to 3.0.3,
  when `hotreload.sh loader` runs on a Mac.
- The approach (simulator-only injection with DYLD_INSERT_LIBRARIES, command-line-only build
  settings, JSON results for agents) follows Aswin's X Article "I cut my iOS edit loop from minutes
  to about a second (Swift hot reload for agents)", 2026-12-02.
- First built and checked in ezi-design (`tools/hotreload`) and the Rota app, 2026-12-04.
