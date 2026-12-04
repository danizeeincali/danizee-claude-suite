// Nothing to call: loading this library runs InjectionLite's +load, which starts watching the
// worktree named in INJECTION_DIRECTORIES. The reference keeps the InjectionLite class linked in.
import InjectionLite

@_cdecl("ezihq_hotreload_loader_anchor")
public func ezihqHotReloadLoaderAnchor() -> AnyClass {
    InjectionLite.self
}
