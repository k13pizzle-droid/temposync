// swift-tools-version:5.9
import PackageDescription

// Prints thousands of routines from the real RoutineKit so compare.js can check the JavaScript port.
let package = Package(
    name: "RoutineDump",
    platforms: [.macOS(.v13)],
    dependencies: [.package(path: "../../../Packages/RoutineKit")],
    targets: [.executableTarget(name: "RoutineDump", dependencies: ["RoutineKit"])]
)
