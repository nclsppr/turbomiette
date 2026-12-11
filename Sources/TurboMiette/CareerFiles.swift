#if !os(tvOS)
import SwiftUI
import UniformTypeIdentifiers
import TurboMietteCore

private extension UTType {
    static let raceGhostFile = UTType(exportedAs: "fr.turbomiette.ghost", conformingTo: .json)
    static let localCareerFile = UTType(exportedAs: "fr.turbomiette.career", conformingTo: .json)
}

private struct RaceDocument: FileDocument {
    static let readableContentTypes: [UTType] = [.raceGhostFile, .localCareerFile]
    let data: Data

    init(data: Data) { self.data = data }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents, data.count <= 2 * 1024 * 1024 else {
            throw CocoaError(.fileReadCorruptFile)
        }
        self.data = data
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }

    /// Read at most one byte over the limit, including from cloud providers.
    static func read(_ url: URL, limit: Int) throws -> Data {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let values = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
        guard values.isRegularFile == true, values.isSymbolicLink != true else { throw CocoaError(.fileReadCorruptFile) }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        var result = Data()
        while let block = try file.read(upToCount: min(64 * 1024, limit + 1 - result.count)), !block.isEmpty {
            result.append(block)
            guard result.count <= limit else { throw CocoaError(.fileReadTooLarge) }
        }
        return result
    }
}

struct GhostExport: View {
    let ghost: RaceGhost
    @State private var document: RaceDocument?
    @State private var exporting = false
    @State private var failed = false

    var body: some View {
        Button(L("Exporter ce fantôme")) {
            guard let data = try? JSONEncoder().encode(ghost), GhostChallenge(data) != nil else {
                failed = true
                return
            }
            document = RaceDocument(data: data)
            exporting = true
        }
        .accessibilityIdentifier("exportGhost")
        .fileExporter(isPresented: $exporting, document: document, contentType: .raceGhostFile,
                      defaultFilename: "Turbo-Miette") { result in
            if case .failure = result { failed = true }
        }
        .alert(L("Export du fantôme impossible"), isPresented: $failed) { Button(L("Fermer")) {} }
    }
}

struct CareerFiles: View {
    let onStart: (CareerStart) -> Void
    @State private var document: RaceDocument?
    @State private var exporting = false
    @State private var importing = false
    @State private var loading = false
    @State private var preview: Data?
    @State private var challenge: GhostChallenge?
    @State private var message = ""
    @State private var askRestore = false
    @State private var askUndo = false
    private var career: LocalCareer { .shared }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(L("Fichiers de jeu")).font(.headline)
            Text(L("La sauvegarde contient les deux profils et les coupes en cours. Les fantômes et les réglages restent sur cet appareil."))
                .font(.caption)
            Button(L("Exporter les profils")) {
                guard let data = try? career.archive() else {
                    message = L("Export impossible.")
                    return
                }
                document = RaceDocument(data: data)
                exporting = true
            }.accessibilityIdentifier("exportCareer")
            Button(L("Ouvrir une sauvegarde ou un fantôme")) {
                message = ""
                challenge = nil
                importing = true
            }.accessibilityIdentifier("importCareerOrGhost").disabled(loading)
            if let challenge {
                VStack(alignment: .leading) {
                    Text(L(challenge.track.name) + " · " + challenge.driver.name)
                    Text(L(challenge.difficulty.title) + " · " + RaceTimeText.format(challenge.ghost.finishTime))
                    Text(L("Défi hors classement · Aucun record enregistré.")).font(.caption)
                    HStack {
                        Button(L("Défier ce fantôme")) { onStart(.challenge(challenge)) }
                            .accessibilityIdentifier("startGhostChallenge")
                        Button(L("Annuler")) { self.challenge = nil }
                    }
                }
            }
            if career.hasPrevious {
                Button(L("Récupérer les profils avant import")) { askUndo = true }
            }
            if loading { ProgressView() }
            if !message.isEmpty { Text(message).font(.caption).foregroundStyle(Palette.yellow) }
        }
        .buttonStyle(.bordered)
        .fileExporter(isPresented: $exporting, document: document, contentType: .localCareerFile,
                      defaultFilename: "Turbo-Miette") { result in
            if case .failure = result { message = L("Export impossible.") }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.localCareerFile, .raceGhostFile, .json]) { result in
            guard let url = try? result.get() else { return }
            loading = true
            Task {
                let data = await Task.detached(priority: .userInitiated) {
                    try? RaceDocument.read(url, limit: 2 * 1024 * 1024)
                }.value
                loading = false
                if let data, career.preview(data) != nil {
                    preview = data
                    askRestore = true
                } else if let data, let entry = GhostChallenge(data) {
                    challenge = entry
                } else {
                    message = L("Fichier illisible, trop volumineux ou incompatible.")
                }
            }
        }
        .alert(L("Remplacer les deux profils ?"), isPresented: $askRestore) {
            Button(L("Annuler"), role: .cancel) { preview = nil }
            Button(L("Restaurer"), role: .destructive) {
                guard let preview else { return }
                message = L(career.restore(preview) ? "Profils restaurés." : "Restauration impossible.")
                self.preview = nil
            }
        } message: {
            if let preview, let cups = career.preview(preview) {
                Text(L("Coupes") + " · \(cups)\n" + L("Les profils actuels remplaceront la copie de secours."))
            }
        }
        .alert(L("Annuler la restauration ?"), isPresented: $askUndo) {
            Button(L("Annuler"), role: .cancel) {}
            Button(L("Récupérer"), role: .destructive) {
                message = L(career.undoRestore() ? "Profils restaurés." : "Restauration impossible.")
            }
        } message: {
            Text(L("Les progrès réalisés depuis l’import seront perdus."))
        }
    }
}
#endif
