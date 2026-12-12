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

    var body: some View {
        ArtworkZoomButton(title: L("Agrandir le circuit"), name: L(track.name),
                          identifier: "track-" + track.artworkID, size: CGSize(width: 800, height: 500),
                          artwork: TrackSelectionArtwork(track: track))
    }
}

struct VehicleArtworkZoomButton: View {
    let index: Int

    var body: some View {
        let driver = Driver.roster[index]
        ArtworkZoomButton(title: L("Agrandir le pilote et son bolide"), name: L(driver.crewName),
                          identifier: "driver-" + driver.id, size: CGSize(width: 720, height: 540),
                          artwork: VehiclePortrait(index: index))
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
            EnlargedArtwork(identifier: identifier, artwork: artwork)
                .frame(width: size.width, height: size.height)
        }
        #else
        .fullScreenCover(isPresented: $enlarged) {
            EnlargedArtwork(identifier: identifier, artwork: artwork)
        }
        #endif
    }
}

private struct EnlargedArtwork<Artwork: View>: View {
    let identifier: String
    let artwork: Artwork
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Palette.ink.ignoresSafeArea()
            artwork
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityIdentifier("enlarged-" + identifier)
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
