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
        .accessibilityLabel(L("Agrandir le circuit"))
        .accessibilityValue(L(track.name))
        .accessibilityIdentifier("enlarge-track-" + track.artworkID)
        #if os(macOS)
        .sheet(isPresented: $enlarged) {
            EnlargedTrackArtwork(track: track).frame(width: 800, height: 500)
        }
        #else
        .fullScreenCover(isPresented: $enlarged) { EnlargedTrackArtwork(track: track) }
        #endif
    }
}

private struct EnlargedTrackArtwork: View {
    let track: BreakfastTrack
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Palette.ink.ignoresSafeArea()
            TrackSelectionArtwork(track: track)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityIdentifier("enlarged-track-" + track.artworkID)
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
