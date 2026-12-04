// swift-tools-version:5.9
// A dynamic library that carries InjectionLite, for DYLD_INSERT_LIBRARIES on the simulator only.
// No app links it. Pinned: bump INJECTIONLITE with a new Xcode and check one reload by hand.
import PackageDescription

let package = Package(
    name: "HotReloadLoader",
    platforms: [.iOS(.v17)],
    products: [
        .library(name: "HotReloadLoader", type: .dynamic, targets: ["HotReloadLoader"]),
    ],
    dependencies: [
        .package(url: "https://github.com/johnno1962/InjectionLite.git", exact: "3.0.3"),
    ],
    targets: [
        .target(
            name: "HotReloadLoader",
            dependencies: [.product(name: "InjectionLite", package: "InjectionLite")],
            // Keep InjectionLite's Objective-C boot code (its +load starts the file watcher).
            linkerSettings: [.unsafeFlags(["-Xlinker", "-ObjC"])]
        ),
    ]
)
