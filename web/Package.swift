// swift-tools-version: 6.0
import PackageDescription

let exports = ["catalog", "stage_ribbon", "route_border", "ghost_key", "valid_ghost", "valid_resume", "last_trial", "start", "resume", "step", "meta", "next", "ghost", "input_buffer", "json_length", "frame_count", "boost_start_charge"]
let package = Package(
    name: "TurboMietteBrowser",
    platforms: [.macOS(.v15)],
    dependencies: [.package(name: "TurboMiette", path: "..")],
    targets: [.executableTarget(
        name: "RaceBridge",
        dependencies: [.product(name: "TurboMietteCore", package: "TurboMiette")],
        path: "Bridge",
        linkerSettings: [.unsafeFlags(["-Xclang-linker", "-mexec-model=reactor"]
            + exports.flatMap { ["-Xlinker", "--export=tm_" + $0] }, .when(platforms: [.wasi]))]
    )]
)
