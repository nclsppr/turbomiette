/// Stable, session-local assignments. Never follow the order of Bluetooth devices
/// after a driver has joined. A controller removed mid-race leaves a reserved seat.
public struct RaceControllerSeats<Device: Hashable> {
    public private(set) var devices: [Device?]
    public private(set) var waiting: Set<Int>
    private var released: Set<Device> = []
    private let requiresControllers: Bool

    public init(players: Int, requiresControllers: Bool) {
        devices = Array(repeating: nil, count: players)
        waiting = requiresControllers ? Set(devices.indices) : []
        self.requiresControllers = requiresControllers
    }

    /// The caller must pause before advancing the race if this returns true.
    @discardableResult
    public mutating func disconnect(_ id: Device) -> Bool {
        released.remove(id)
        guard let index = devices.firstIndex(of: id) else { return false }
        devices[index] = nil
        waiting.insert(index)
        return true
    }

    /// Joining after a disconnect requires a fresh confirmation, even when the
    /// OS reuses a device identity. A held button from the garage cannot join.
    public mutating func sample(connected: [Device], confirm: Set<Device>, active: Set<Device>,
                                racing: Bool, allowJoin: Bool = true) {
        let present = Set(connected)
        let lost = devices.compactMap { $0 }.filter { !present.contains($0) }
        for device in lost {
            disconnect(device)
        }
        let pressed = confirm.intersection(released)
        released = present.subtracting(confirm)
        guard lost.isEmpty, allowJoin else { return }
        if let index = waiting.min() {
            if let device = connected.first(where: { pressed.contains($0) && !devices.contains($0) }) {
                devices[index] = device
                waiting.remove(index)
            }
        } else if racing && !requiresControllers {
            // On touch and keyboard platforms a spare pad may join by driving.
            for device in connected where active.contains(device) && !devices.contains(device) {
                guard let index = devices.firstIndex(of: nil) else { break }
                devices[index] = device
            }
        }
    }

    public mutating func useLocalControls() {
        if !requiresControllers { waiting.removeAll() }
    }

    public static func steering(horizontal: Double, digital: Double = 0,
                                deadZone: Double = 0.12, sensitivity: Double = 1) -> Double {
        if digital.isFinite, abs(digital) > 0.5 { return digital > 0 ? -1 : 1 }
        let zone = deadZone.isFinite ? min(0.5, max(0, deadZone)) : 0.12
        guard horizontal.isFinite, abs(horizontal) > zone else { return 0 }
        let linear = (min(1, abs(horizontal)) - zone) / (1 - zone)
        let gain = sensitivity.isFinite ? min(2, max(0.5, sensitivity)) : 1
        // Smooth gain curve that always reaches full lock at the end of travel.
        let magnitude = gain * linear / (1 + (gain - 1) * linear)
        return horizontal > 0 ? -magnitude : magnitude
    }
}
