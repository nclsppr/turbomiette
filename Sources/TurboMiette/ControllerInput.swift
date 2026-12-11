import GameController
import TurboMietteCore

/// Reads the same logical controls on DualShock 4, DualSense and other extended pads.
/// One instance lasts for a whole cup, including scene rebuilds between its rounds.
@MainActor
final class ControllerInput {
    private typealias Seats = RaceControllerSeats<ObjectIdentifier>
    private var seats: Seats
    private var resampleAfterMenu = false
    private var heldUntilRelease = Set<ObjectIdentifier>()
    private var pads: [ObjectIdentifier: Pad] = [:]
    private let demo: Bool
    var preferences = ArcadePreferences()
    private let feedback = ControllerFeedback()
    private var tactileDevices = Set<ObjectIdentifier>()

    func stopFeedback() {
        feedback.stop()
        tactileDevices.removeAll()
    }

    func vibrate(player: Int, intensity: Float, time: Double) {
        guard preferences.vibrate, !demo, seats.devices.indices.contains(player) else { return }
        feedback.pulse(device: seats.devices[player], player: player, intensity: intensity, time: time)
    }
    var waitingFor: Int? { seats.waiting.min() }
    var labels: [String?] { seats.devices.map { id in id.flatMap { pads[$0]?.name } } }

    init(players: Int, demo: Bool) {
        self.demo = demo
        #if os(tvOS)
        seats = Seats(players: players, requiresControllers: !demo)
        #else
        seats = Seats(players: players, requiresControllers: false)
        #endif
    }

    private struct Pad {
        let name: String
        let input: RaceInput
        let confirm: Bool
        let pause: Bool
        let camera: Bool
        var active: Bool { input.steering != 0 || input.brake || input.boost || pause || camera }
    }

    private func read(_ controller: GCController) -> Pad? {
        if let pad = controller.extendedGamepad {
            let steering = Seats.steering(horizontal: Double(pad.leftThumbstick.xAxis.value),
                                          digital: Double(pad.dpad.xAxis.value),
                                          deadZone: preferences.deadZone, sensitivity: preferences.sensitivity)
            let input = RaceInput(steering: steering,
                                  brake: (preferences.invertPad ? pad.buttonA : pad.buttonB).isPressed
                                      || pad.leftTrigger.value >= 0.35,
                                  boost: (preferences.invertPad ? pad.buttonB : pad.buttonA).isPressed)
            let name: String
            if pad is GCDualSenseGamepad { name = "DualSense" }
            else if pad is GCDualShockGamepad { name = "DUALSHOCK 4" }
            else { name = controller.vendorName ?? "Manette" }
            return Pad(name: name, input: input,
                       confirm: pad.buttonA.isPressed, pause: pad.buttonMenu.isPressed, camera: pad.buttonY.isPressed)
        }
        #if os(tvOS)
        if let remote = controller.microGamepad {
            let profile = controller.physicalInputProfile
            let click = profile.buttons[GCInputDirectionalCenterButton] ?? remote.buttonA
            let cardinal = profile.dpads[GCInputDirectionalCardinalDpad]
            // Use the physical ring in click-only mode. The touch surface also
            // allows steering while pressing the centre, without a gyroscope.
            if !remote.reportsAbsoluteDpadValues { remote.reportsAbsoluteDpadValues = true }
            let steering = Seats.steering(horizontal: Double(remote.dpad.xAxis.value),
                                          digital: Double(cardinal?.xAxis.value ?? 0),
                                          deadZone: preferences.deadZone, sensitivity: preferences.sensitivity)
            let input = RaceInput(steering: steering,
                                  brake: preferences.invertRemote ? remote.buttonX.isPressed : click.isPressed,
                                  boost: preferences.invertRemote ? click.isPressed : remote.buttonX.isPressed)
            return Pad(name: "Télécommande", input: input, confirm: click.isPressed,
                       pause: remote.buttonMenu.isPressed, camera: false)
        }
        #endif
        return nil
    }

    func poll(racing: Bool, allowJoin: Bool) {
        pads.removeAll(keepingCapacity: true)
        var connected: [ObjectIdentifier] = []
        var confirm = Set<ObjectIdentifier>()
        var active = Set<ObjectIdentifier>()
        for controller in GCController.controllers() {
            guard let pad = read(controller) else { continue }
            let id = ObjectIdentifier(controller)
            connected.append(id)
            pads[id] = pad
            if pad.confirm { confirm.insert(id) }
            if pad.active { active.insert(id) }
            if racing && !demo && preferences.vibrate && seats.devices.contains(id),
               tactileDevices.insert(id).inserted { feedback.connect(controller) }
        }
        if racing && resampleAfterMenu {
            heldUntilRelease = active
            resampleAfterMenu = false
        } else {
            heldUntilRelease.formIntersection(active)
        }
        if !demo {
            seats.sample(connected: connected, confirm: confirm, active: active, racing: racing, allowJoin: allowJoin)
        }
    }

    func disconnect(_ controller: GCController) -> Bool {
        tactileDevices.remove(ObjectIdentifier(controller))
        feedback.disconnect(controller)
        return seats.disconnect(ObjectIdentifier(controller))
    }

    func useLocalControls() { seats.useLocalControls() }

    /// The press that confirms a seat or dismisses a menu must never spend turbo.
    func releaseBeforeDriving() {
        // SwiftUI can consume the menu press before Game Controller sees it.
        resampleAfterMenu = true
    }

    var pause: Bool {
        pads.contains { (id, pad) in pad.pause && (demo || waitingFor != nil || seats.devices.contains(id)) }
    }

    var camera: Bool {
        guard let first = seats.devices[0], !heldUntilRelease.contains(first) else { return false }
        return pads[first]?.camera == true
    }

    func merge(into input: inout RaceInput, player: Int) {
        guard seats.devices.indices.contains(player), let id = seats.devices[player],
              !heldUntilRelease.contains(id), let pad = pads[id] else { return }
        if pad.input.steering != 0 { input.steering = pad.input.steering }
        input.boost = input.boost || pad.input.boost
        input.brake = input.brake || pad.input.brake
    }
}

#if os(tvOS)
import SwiftUI
import UIKit

/// Only installed on the starting grid and while driving. Menus and podiums
/// regain the ordinary tvOS focus engine as soon as the surface is removed.
struct ControllerCapture: UIViewControllerRepresentable {
    final class Surface: UIView {
        override var canBecomeFirstResponder: Bool { true }
        override var canBecomeFocused: Bool { true }
    }

    final class Host: GCEventViewController {
        var onFocusLoss: (() -> Void)?

        override func didUpdateFocus(in context: UIFocusUpdateContext, with coordinator: UIFocusAnimationCoordinator) {
            super.didUpdateFocus(in: context, with: coordinator)
            if context.previouslyFocusedView === view, context.nextFocusedView !== view {
                onFocusLoss?()
            }
        }

        override func loadView() {
            view = Surface(frame: .zero)
            controllerUserInteractionEnabled = false
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            view.becomeFirstResponder()
        }
    }

    let onFocusLoss: () -> Void
    func makeUIViewController(context: Context) -> Host {
        let controller = Host()
        controller.onFocusLoss = onFocusLoss
        return controller
    }
    func updateUIViewController(_ controller: Host, context: Context) {}
    static func dismantleUIViewController(_ controller: Host, coordinator: ()) {
        controller.onFocusLoss = nil
        controller.controllerUserInteractionEnabled = true
        controller.view.resignFirstResponder()
    }
}
#endif
