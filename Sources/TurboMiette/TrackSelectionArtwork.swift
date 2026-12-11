import SwiftUI
import TurboMietteCore

/// Illustrated selection art derived from production-scene reference renders.
/// Racing continues to use the native RealityKit scene.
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
