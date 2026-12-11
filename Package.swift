// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "TurboMiette",
    platforms: [.iOS(.v18), .macOS(.v15), .tvOS("26.0")],
    products: [.library(name: "TurboMietteCore", targets: ["TurboMietteCore"])],
    targets: [
        .target(name: "TurboMietteCore", path: "Sources/TurboMietteCore"),
        .testTarget(name: "TurboMietteCoreTests", dependencies: ["TurboMietteCore"], path: "Tests/TurboMietteCoreTests")
    ]
)
