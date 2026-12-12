#if os(iOS)
import SwiftUI
import UIKit

/// A held driving input starts on touch-down, independently of drag recognition.
struct DrivingTouchButton: UIViewRepresentable {
    let label: String
    let spokenLabel: String
    let symbol: String
    let color: Color
    let size: CGFloat
    @Binding var held: Bool

    func makeUIView(context: Context) -> DrivingTouchControl {
        let control = DrivingTouchControl()
        configure(control)
        return control
    }

    func updateUIView(_ control: DrivingTouchControl, context: Context) {
        configure(control)
    }

    private func configure(_ control: DrivingTouchControl) {
        control.onHoldChanged = { held = $0 }
        control.configure(label: L(label), spokenLabel: L(spokenLabel), symbol: symbol, color: UIColor(color), size: size)
        control.synchronize(held: held)
    }

    static func dismantleUIView(_ control: DrivingTouchControl, coordinator: Void) {
        control.cancelTracking(with: nil)
        control.onHoldChanged = nil
    }
}

final class DrivingTouchControl: UIControl {
    var onHoldChanged: ((Bool) -> Void)?
    private let icon = UIImageView()
    private let title = UILabel()
    private let face = UIView()
    private var fillColor = UIColor.white
    private var pressed = false
    private var accessibleRelease: DispatchWorkItem?
    private var controlSize: CGFloat = 0
    private var caption = ""

    init() {
        super.init(frame: .zero)
        isExclusiveTouch = false
        isMultipleTouchEnabled = false
        isAccessibilityElement = true
        accessibilityTraits = .button
        backgroundColor = .clear
        face.isUserInteractionEnabled = false
        face.layer.cornerRadius = 20
        face.layer.borderWidth = 2
        face.layer.borderColor = UIColor(Palette.ink).withAlphaComponent(0.8).cgColor
        face.layer.shadowColor = UIColor(Palette.ink).cgColor
        face.layer.shadowOpacity = 0.85
        face.layer.shadowRadius = 0
        icon.contentMode = .scaleAspectFit
        icon.tintColor = UIColor(Palette.ink)
        title.textAlignment = .center
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.82
        title.textColor = UIColor(Palette.ink)
        addSubview(face)
        face.addSubview(icon)
        face.addSubview(title)
        updateAppearance()
        NotificationCenter.default.addObserver(self, selector: #selector(releaseForInterruption),
                                               name: UIApplication.willResignActiveNotification, object: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func configure(label: String, spokenLabel: String, symbol: String, color: UIColor, size: CGFloat) {
        guard caption != label || accessibilityLabel != spokenLabel || controlSize != size || fillColor != color else { return }
        caption = label
        accessibilityLabel = spokenLabel
        controlSize = size
        fillColor = color
        title.text = label.uppercased()
        let font = UIFont.systemFont(ofSize: max(9, size * 0.115), weight: .black)
        title.font = font.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: font.pointSize) } ?? font
        icon.image = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: size * 0.29, weight: .black))
        updateAppearance()
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        face.bounds = bounds
        face.center = CGPoint(x: bounds.midX, y: bounds.midY)
        face.layer.shadowPath = UIBezierPath(roundedRect: face.bounds, cornerRadius: 20).cgPath
        let symbolHeight = controlSize * 0.34
        let gap = max(2, controlSize * 0.045)
        let labelHeight = title.font.lineHeight
        let top = (bounds.height - symbolHeight - gap - labelHeight) / 2
        icon.frame = CGRect(x: 0, y: top, width: bounds.width, height: symbolHeight)
        title.frame = CGRect(x: 2, y: top + symbolHeight + gap, width: bounds.width - 4, height: labelHeight)
    }

    override func beginTracking(_ touch: UITouch, with event: UIEvent?) -> Bool {
        guard isEnabled else { return false }
        accessibleRelease?.cancel()
        changeHeld(true)
        return true
    }

    override func continueTracking(_ touch: UITouch, with event: UIEvent?) -> Bool { true }
    override func endTracking(_ touch: UITouch?, with event: UIEvent?) {
        changeHeld(false)
        super.endTracking(touch, with: event)
    }
    override func cancelTracking(with event: UIEvent?) {
        changeHeld(false)
        super.cancelTracking(with: event)
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window == nil { changeHeld(false) }
    }

    @objc private func releaseForInterruption() { changeHeld(false) }

    /// External pause/reset clears the visual state without writing during a SwiftUI update.
    func synchronize(held: Bool) {
        guard pressed != held else { return }
        pressed = held
        updateAppearance()
    }

    private func changeHeld(_ value: Bool) {
        guard pressed != value else { return }
        pressed = value
        if !value { accessibleRelease?.cancel(); accessibleRelease = nil }
        updateAppearance()
        onHoldChanged?(value)
    }

    private func updateAppearance() {
        // Feedback is immediate and does not wait for the race HUD's refresh.
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        face.backgroundColor = fillColor.withAlphaComponent(pressed ? 1 : 0.9)
        face.layer.shadowOffset = CGSize(width: 0, height: pressed ? 1 : 4)
        face.transform = pressed ? CGAffineTransform(scaleX: 0.94, y: 0.94) : .identity
        CATransaction.commit()
    }

    override func accessibilityActivate() -> Bool {
        guard isEnabled else { return false }
        accessibleRelease?.cancel()
        changeHeld(true)
        let release = DispatchWorkItem { [weak self] in self?.changeHeld(false) }
        accessibleRelease = release
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: release)
        return true
    }
}
#endif
