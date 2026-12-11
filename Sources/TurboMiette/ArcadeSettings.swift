import SwiftUI

/// Take a snapshot before starting or resuming, never read defaults in the render loop.
struct ArcadePreferences {
    static let volumes = [0.0, 0.25, 0.5, 0.75, 1.0]
    static let zones = [0.06, 0.12, 0.20, 0.30]
    static let gains = [0.75, 1.0, 1.25, 1.5]
    let music: Float
    let effects: Float
    let night, vibrate, comfort, largeText, invertRemote, invertPad, leftHanded, invertKeys: Bool
    let deadZone, sensitivity: Double

    init(defaults: UserDefaults = .standard) {
        func value(_ key: String, _ choices: [Double], _ fallback: Int) -> Double {
            let index = defaults.object(forKey: key) as? Int ?? fallback
            return choices[choices.indices.contains(index) ? index : fallback]
        }
        music = Float(value("audio.music", Self.volumes, 4))
        effects = Float(value("audio.effects", Self.volumes, 4))
        night = defaults.bool(forKey: "audio.night")
        vibrate = defaults.bool(forKey: "input.vibrate")
        comfort = defaults.bool(forKey: "hud.comfort")
        largeText = defaults.bool(forKey: "hud.large")
        invertPad = defaults.bool(forKey: "input.reversePad")
        invertKeys = defaults.bool(forKey: "input.reverseKeys")
        leftHanded = defaults.bool(forKey: "input.leftHanded")
        invertRemote = defaults.bool(forKey: "input.reverseRemote")
        deadZone = value("input.zone", Self.zones, 1)
        sensitivity = value("input.gain", Self.gains, 1)
    }
}

struct ArcadeSettings: View {
    private let onClose: (() -> Void)?
    init(onClose: (() -> Void)? = nil) { self.onClose = onClose }
    private func close() {
        if let onClose { onClose() } else { dismiss() }
    }
    @Environment(\.dismiss) private var dismiss
    @AppStorage("audio.music") private var music = 4
    @AppStorage("audio.effects") private var effects = 4
    @AppStorage("audio.night") private var night = false
    @AppStorage("input.vibrate") private var vibrate = false
    @AppStorage("hud.comfort") private var comfort = false
    @AppStorage("hud.large") private var largeText = false
    @AppStorage("input.zone") private var zone = 1
    @AppStorage("input.gain") private var gain = 1
    @AppStorage("input.reversePad") private var invertPad = false
    @AppStorage("input.reverseKeys") private var invertKeys = false
    @AppStorage("input.leftHanded") private var leftHanded = false
    @AppStorage("input.reverseRemote") private var invertRemote = false

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text(L("Réglages")).font(.title.bold())
                Spacer()
                Button(L("Terminé")) { close() }.accessibilityIdentifier("closeRaceSettings")
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    LanguageSelection()
                    Text(L("Son et sensations")).font(.headline).foregroundStyle(Palette.yellow)
                    level("Musique", choices: ArcadePreferences.volumes, selection: $music)
                    level("Moteurs et bruitages", choices: ArcadePreferences.volumes, selection: $effects)
                    Toggle(L("Mode nuit · chocs et fanfares atténués"), isOn: $night)
                    Toggle(L("Vibrations sur les appareils compatibles"), isOn: $vibrate)
                    Text(L("Conduite")).font(.headline).foregroundStyle(Palette.yellow)
                    level("Zone neutre du stick", choices: ArcadePreferences.zones, selection: $zone)
                    level("Sensibilité analogique", choices: ArcadePreferences.gains, selection: $gain)
                    Toggle(L("Manette · inverser frein et turbo"), isOn: $invertPad)
                        .accessibilityIdentifier("reversePad")
                    Text(L(invertPad ? "✕ ou L2 pour freiner, ○ pour le turbo." : "○ ou L2 pour freiner, ✕ pour le turbo.")).font(.caption)
                    #if !os(tvOS)
                    Toggle(L("Clavier · inverser frein et turbo"), isOn: $invertKeys)
                    Toggle(L("Solo · direction à droite"), isOn: $leftHanded)
                    #endif
                    #if os(tvOS)
                    Toggle(L("Siri Remote · inverser frein et turbo"), isOn: $invertRemote)
                    Text(L(invertRemote ? "Lecture/Pause pour freiner, clic central pour le turbo."
                         : "Clic central pour freiner, Lecture/Pause pour le turbo.")).font(.caption)
                    #endif
                    Button(L("Réinitialiser les commandes")) {
                        gain = 1
                        zone = 1
                        invertRemote = false
                        invertPad = false
                        leftHanded = false
                        invertKeys = false
                    }
                    Toggle(L("Grand affichage en course"), isOn: $largeText)
                    Toggle(L("Confort · mouvements et effets réduits"), isOn: $comfort)
                }
                .padding(18)
            }
        }
        .padding(24)
        .foregroundStyle(Palette.paper)
        .background(Palette.ink)
        .tint(Palette.cyan)
        .preferredColorScheme(.dark)
        #if os(tvOS)
        .onExitCommand { close() }
        #elseif os(macOS)
        .frame(minWidth: 580, minHeight: 590)
        #endif
    }

    private func level(_ title: String, choices: [Double], selection: Binding<Int>) -> some View {
        let index = choices.indices.contains(selection.wrappedValue) ? selection.wrappedValue : 0
        return Button {
            selection.wrappedValue = (index + 1) % choices.count
        } label: {
            HStack {
                Text(L(title))
                Spacer()
                Text(L("\(Int((choices[index] * 100).rounded())) %")).monospacedDigit()
                Image(systemName: "arrow.triangle.2.circlepath").accessibilityHidden(true)
            }
            .frame(minHeight: 44)
        }
        .accessibilityHint(L("Activer pour sélectionner le niveau suivant."))
    }
}
