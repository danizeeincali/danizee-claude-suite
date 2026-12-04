// Installed by claude-suite (`/hr`, .claude/helpers/hotreload/hotreload.sh setup).
// Do not edit here: the suite's update replaces it.
//
// `.hotReloadable()` on the app's root view redraws the window after a hot reload, so a saved
// edit shows without a rebuild. It does something only in a Debug build that was launched with
// .claude/helpers/hotreload/hotreload.sh; in Release it returns the view unchanged.
import SwiftUI

extension View {
    /// Redraws this view's tree after each hot reload (Debug only). App-level models keep their
    /// state; @State inside the tree (an open sheet, a scroll position) starts again.
    @ViewBuilder
    func hotReloadable() -> some View {
        #if DEBUG
        modifier(HotReloadRefresh())
        #else
        self
        #endif
    }
}

#if DEBUG
import Combine

private struct HotReloadRefresh: ViewModifier {
    @State private var generation = 0

    func body(content: Content) -> some View {
        content
            .id(generation)
            .onReceive(
                NotificationCenter.default
                    .publisher(for: Notification.Name("INJECTION_BUNDLE_NOTIFICATION"))
                    .receive(on: RunLoop.main)
            ) { _ in
                generation += 1
                let drawn = generation
                // One runloop turn later the new tree is on screen; .claude/helpers/hotreload's `wait`
                // returns on this line.
                DispatchQueue.main.async { print("🔥 ✨ Redrawn \(drawn)") }
            }
    }
}
#endif
