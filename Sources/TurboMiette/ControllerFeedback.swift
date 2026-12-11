import GameController
import CoreHaptics
#if os(iOS)
import UIKit
#endif

/// Keep two devices independent. With no compatible haptics engine, the visual cue still plays.
@MainActor
final class ControllerFeedback {
    private var engines: [ObjectIdentifier: CHHapticEngine] = [:]
    private var lastPulse: [Int: Double] = [:]

    func connect(_ controller: GCController) {
        let id = ObjectIdentifier(controller)
        guard engines[id] == nil,
              let engine = controller.haptics?.createEngine(withLocality: .default) else { return }
        engines[id] = engine
        engine.start(completionHandler: { _ in })
    }

    func disconnect(_ controller: GCController) {
        engines.removeValue(forKey: ObjectIdentifier(controller))?.stop(completionHandler: nil)
    }

    func stop() {
        for engine in engines.values { engine.stop(completionHandler: nil) }
        engines.removeAll()
        lastPulse.removeAll()
    }

    func pulse(device: ObjectIdentifier?, player: Int, intensity: Float, time: Double) {
        guard time - lastPulse[player, default: -1] > 0.18 else { return }
        lastPulse[player] = time
        if let device, let engine = engines[device] {
            let event = CHHapticEvent(eventType: .hapticTransient, parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.45)
            ], relativeTime: 0)
            do {
                let pattern = try CHHapticPattern(events: [event], parameters: [])
                let player = try engine.makePlayer(with: pattern)
                try player.start(atTime: CHHapticTimeImmediate)
            } catch {
                // A sleep or route change may have stopped this engine.
                engine.start(completionHandler: { _ in })
            }
        }
        #if os(iOS)
        if device == nil && player == 0 {
            UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: CGFloat(intensity))
        }
        #endif
    }
}
