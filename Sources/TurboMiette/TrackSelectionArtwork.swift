import SwiftUI
import TurboMietteCore

/// The same scene can have distinct maps for a classic circuit and a special stage.
struct TrackSelectionArtwork: View {
    let track: BreakfastTrack

    var body: some View {
        Image(track.artworkName)
            .resizable()
            .scaledToFit()
            .aspectRatio(1.6, contentMode: .fit)
            .background(Palette.cobalt)
            .accessibilityLabel(L(track.artworkDescription))
    }
}

/// Keep preview and start actions separate, including when a stage is a button.
struct TrackArtworkZoomButton: View {
    let track: BreakfastTrack
    let route: [BreakfastTrack]

    var body: some View {
        ArtworkZoomButton(title: L("Agrandir le circuit"), name: L(track.name),
                          identifier: "track-" + track.artworkID, size: CGSize(width: 800, height: 560),
                          artwork: TrackMapBrowser(track: track, route: route))
    }
}

/// This page is local to the cover. Neither browsing nor closing sets the starting circuit.
private struct TrackMapBrowser: View {
    let route: [BreakfastTrack]
    @State private var page: Int

    init(track: BreakfastTrack, route: [BreakfastTrack]) {
        let start = route.firstIndex { $0.artworkID == track.artworkID }
        self.route = start == nil ? [track] : route
        _page = State(initialValue: start ?? 0)
    }

    var body: some View {
        let track = route[page]
        VStack(spacing: 8) {
            TrackSelectionArtwork(track: track)
                .accessibilityIdentifier("enlarged-track-" + track.artworkID)
            if route.count > 1 {
                HStack(spacing: 12) {
                    turnPage(forward: false)
                    VStack(spacing: 2) {
                        Text(L("Aperçu") + " \(page + 1)/\(route.count) · " + L("Départ inchangé"))
                            .font(.caption.bold()).foregroundStyle(Palette.yellow)
                        Text(L(track.name)).font(.headline.bold()).foregroundStyle(Palette.paper)
                    }
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .combine)
                    turnPage(forward: true)
                }
                // Keep both targets in place as the track name changes.
                #if os(tvOS)
                .frame(maxWidth: 960)
                #else
                .frame(maxWidth: 460)
                #endif
                .padding(.horizontal, 12)
                .padding(.bottom, 8)
            }
        }
    }

    private func turnPage(forward: Bool) -> some View {
        Button {
            page = (page + (forward ? 1 : -1) + route.count) % route.count
        } label: {
            Label(forward ? L("Carte suivante") : L("Carte précédente"),
                  systemImage: forward ? "chevron.right" : "chevron.left")
                .labelStyle(.iconOnly)
                .font(.headline.bold())
                .frame(minWidth: 44, minHeight: 44)
        }
        #if !os(tvOS)
        .buttonStyle(.plain)
        .foregroundStyle(Palette.paper)
        .background(Palette.cobalt, in: Circle())
        #endif
        #if os(macOS)
        .keyboardShortcut(forward ? .rightArrow : .leftArrow, modifiers: [])
        #endif
        .accessibilityIdentifier(forward ? "nextMap" : "previousMap")
        .accessibilityValue(L("Aperçu") + " · " + L(route[page].name))
    }
}

struct VehicleArtworkZoomButton: View {
    let index: Int

    var body: some View {
        let driver = Driver.roster[index]
        ArtworkZoomButton(title: L("Agrandir le pilote et son bolide"), name: L(driver.crewName),
                          identifier: "driver-" + driver.id, size: CGSize(width: 720, height: 540),
                          artwork: VehiclePortrait(index: index)
                            .accessibilityIdentifier("enlarged-driver-" + driver.id))
    }
}

private struct ArtworkZoomButton<Artwork: View>: View {
    let title: String
    let name: String
    let identifier: String
    let size: CGSize
    let artwork: Artwork
    @State private var enlarged = false

    var body: some View {
        Button { enlarged = true } label: {
            Image(systemName: "plus.magnifyingglass")
                .font(.headline.bold())
                .frame(minWidth: 44, minHeight: 44)
                #if !os(tvOS)
                .foregroundStyle(Palette.yellow)
                .background(Palette.ink, in: Circle())
                .overlay(Circle().strokeBorder(Palette.cyan, lineWidth: 2))
                #endif
        }
        #if !os(tvOS)
        .buttonStyle(.plain)
        #endif
        .accessibilityLabel(title)
        .accessibilityValue(name)
        .accessibilityIdentifier("enlarge-" + identifier)
        #if os(macOS)
        .sheet(isPresented: $enlarged) {
            EnlargedArtwork(artwork: artwork)
                .frame(width: size.width, height: size.height)
        }
        #else
        .fullScreenCover(isPresented: $enlarged) {
            EnlargedArtwork(artwork: artwork)
        }
        #endif
    }
}

private struct EnlargedArtwork<Artwork: View>: View {
    let artwork: Artwork
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Palette.ink.ignoresSafeArea()
            artwork
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            Button { dismiss() } label: {
                Label(L("Fermer"), systemImage: "xmark")
                    .labelStyle(.iconOnly)
                    .font(.headline.bold())
                    .frame(minWidth: 44, minHeight: 44)
            }
            #if !os(tvOS)
            .buttonStyle(.plain)
            .foregroundStyle(Palette.paper)
            .background(Palette.ink, in: Circle())
            #endif
            .padding(12)
        }
        #if os(tvOS) || os(macOS)
        .onExitCommand { dismiss() }
        #endif
    }
}
