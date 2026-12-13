import SwiftUI
import TurboMietteCore

struct OnlineBoardSheet: View {
    let track: BreakfastTrack
    let difficulty: RaceDifficulty
    @Environment(\.dismiss) private var dismiss
    @State private var response: OnlineBoard?
    @State private var loaded = false
    @State private var cached = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(L("Top 10 · " + track.name)).font(.title2.bold())
            Text(L(difficulty.title))
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if let response {
                        let date = Date(timeIntervalSince1970: Double(response.updatedAt) / 1000)
                        Text(L((cached ? "Dernier classement reçu · " : "Mis à jour le ") + date.formatted())).font(.caption)
                        if response.entries.isEmpty { Text(L("Le premier chrono reste à établir.")) }
                        ForEach(Array(response.entries.enumerated()), id: \.offset) { index, entry in
                            let driver = Driver.roster.first { $0.id == entry.driver }?.name ?? entry.driver
                            Text("\(index+1). \(entry.alias) · \(driver) · " + RaceTimeText.format(Double(entry.timeMs) / 1000))
                                .monospacedDigit()
                        }
                    } else { Text(L(loaded ? "Classement indisponible hors ligne." : "Chargement du classement…")) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
            Button(L("Fermer")) { dismiss() }
        }
        .padding(22).frame(idealWidth: 430, idealHeight: 420)
        .task(id: track.id + difficulty.rawValue) {
            let result = await OnlineRecords.shared.board(track: track.id, difficulty: difficulty)
            response = result.0; cached = result.cached; loaded = true
        }
    }
}

struct TrialBreakdown: View {
    @ObservedObject var session: GameSession
    @ObservedObject private var records = OnlineRecords.shared
    @State private var showBoard = false
    var body: some View {
        if let run = session.engine.completedTrial {
            let index = run.bestLapIndex
            Text(L("Meilleur tour · T\(index + 1) en " + RaceTimeText.format(Double(run.lapsMs[index]) / 1000)))
            let friend = session.challenge != nil
            if let gap = TrialGap(session.engine.checkpointDelta, friend: friend) {
                Text(gap.summary).monospacedDigit().accessibilityLabel(gap.spoken)
            }
            if let s = run.sectorComparison, let gap = TrialGap(Double(s.deltaMs) / 1000, friend: friend) {
                let sector = L("Tour \(s.lap) · secteur \(s.sector) · ")
                Text(sector + gap.summary).font(.caption).accessibilityLabel(sector + gap.spoken)
            }
            if let legacy = session.legacyTime { Text(L("Anciennes règles · record local " + RaceTimeText.format(legacy))).font(.caption) }
            if session.challenge != nil { Text(L("Défi hors classement · Aucun record enregistré.")).font(.caption) }
            else if session.guest { Text(L("Mode invité · chrono non enregistré.")).font(.caption) }
            else if !session.demo {
                if let ticket = session.rankedTicket {
                    if let status = records.messages[ticket] {
                        Text(L(status)).font(.caption)
                        if status == "Publication en attente de connexion." {
                            Button(L("Réessayer la publication")) { Task { await records.retryPending() } }
                        }
                    }
                    else {
                        Button(L("Publier mon chrono sous un pseudo de jeu")) {
                            let track = session.engine.track.id
                            Task { await records.publish(ticket: ticket, track: track, splitsMs: run.splitsMs) }
                        }
                    }
                } else { Text(L("Départ hors ligne · chrono local.")).font(.caption) }
            }
            #if !os(tvOS)
            if !session.demo, !session.guest, !session.practice, let ghost = session.engine.lastTrialGhost {
                GhostExport(ghost: ghost)
            }
            #endif
            Button(L("Voir le top 10")) { showBoard = true }
                .sheet(isPresented: $showBoard) { OnlineBoardSheet(track: session.engine.track, difficulty: session.engine.difficulty) }
        }
    }
}
