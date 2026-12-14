import Darwin
import Foundation
import TurboMietteCore

/// Opt-in local measurements for a continuous demo race. The normal game never records samples.
@MainActor
final class EnduranceProfile {
    static let enabled = ProcessInfo.processInfo.arguments.contains("--endurance") && ProcessInfo.processInfo.arguments.contains("--demo")
    static let shared = EnduranceProfile()
    private var intervals: [Double] = []
    private var elapsed = 0.0
    private var reportedFirstFrame = false
    #if os(tvOS) && targetEnvironment(simulator)
    private var firstWindow = true
    #endif

    func frame(dt: Double, engine: RaceEngine) {
        guard dt.isFinite, dt > 0 else { return }
        if !reportedFirstFrame {
            FileHandle.standardOutput.write(Data("TM_PROFILE_READY\n".utf8))
            reportedFirstFrame = true
        }
        intervals.append(dt * 1000)
        elapsed += dt
        #if os(tvOS) && targetEnvironment(simulator)
        // Distinguish a stopped scene from a failure in the first sample.
        // Milestones never substitute for a completed measurement window.
        if firstWindow {
            if elapsed >= 5 && elapsed - dt < 5 {
                FileHandle.standardOutput.write(Data("TM_STAGE half-window\n".utf8))
            }
            if elapsed >= 10 {
                firstWindow = false
                FileHandle.standardOutput.write(Data("TM_STAGE sample-start\n".utf8))
            }
        }
        #endif
        guard elapsed >= 10 else { return }
        let sorted = intervals.sorted()
        var vm = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: vm) / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &vm) { ptr in
            ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
            }
        }
        let footprint = result == KERN_SUCCESS ? Int(vm.phys_footprint >> 20) : -1
        let stats = String(format: "fps=%.2f p95_ms=%.2f", Double(intervals.count) / elapsed, sorted[(sorted.count * 95 - 1) / 100])
        let p99 = String(format: "%.2f", sorted[(sorted.count * 99 - 1) / 100])
        let line = "TM_PROFILE track=\(engine.track.id) phase=\(engine.phase.rawValue) \(stats) footprint_mib=\(footprint) thermal=\(ProcessInfo.processInfo.thermalState.rawValue) p99_ms=\(p99)\n"
        FileHandle.standardOutput.write(Data(line.utf8))
        elapsed = 0
        intervals.removeAll(keepingCapacity: true)
    }
}
