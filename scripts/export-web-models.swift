import AppKit
import CryptoKit
import Foundation
import ImageIO
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers
import simd

private typealias JSON = [String: Any]

@MainActor
enum ExportTextureLibrary {
    private static var files: [MaterialScalarParameter: String] = [:]
    static var directory = URL(fileURLWithPath: ".")

    static func record(_ resource: TextureResource, image: CGImage, name: String) {
        let filename = name.lowercased().map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined()
        // JPEG preserves the calibrated RGB values (including the green roughness
        // channel sampled by glTF). Preserve alpha on the radial contact decal.
        let alpha = name == "Soft contact opacity" || name == "Thawing pool of ice"
        let file = filename + (alpha ? ".png" : ".jpg")
        let url = directory.appendingPathComponent(file) as CFURL
        guard let dest = CGImageDestinationCreateWithURL(url, (alpha ? UTType.png : .jpeg).identifier as CFString, 1, nil) else {
            fatalError("Cannot create texture \(file)")
        }
        var pixels = image
        if name.lowercased().contains("rough") {
            // glTF samples roughness from G and multiplies metalness by B.
            // RealityKit uses a separate scalar metallic factor, so B stays one.
            let w = image.width, h = image.height
            let cs = CGColorSpace(name: CGColorSpace.sRGB)!
            guard let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                bytesPerRow: w*4, space: cs, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue),
                let buffer = c.data else { fatalError("Cannot pack roughness") }
            c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
            let channels = buffer.assumingMemoryBound(to: UInt8.self)
            for i in 0..<(w*h) { channels[i*4] = 255; channels[i*4+2] = 255 }
            pixels = c.makeImage()!
        }
        CGImageDestinationAddImage(dest, pixels, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
        precondition(CGImageDestinationFinalize(dest), "Could not write \(file)")
        files[.texture(resource)] = file
    }

    static func file(_ texture: TextureResource) -> String {
        guard let name = files[.texture(texture)] else { fatalError("Unregistered texture") }
        return name
    }
}

@MainActor
private final class GLB {
    var binary = Data()
    var views: [JSON] = [], accessors: [JSON] = [], meshes: [JSON] = [], nodes: [JSON] = []
    var materials: [JSON] = [], images: [JSON] = [], textures: [JSON] = []
    var extensions: Set<String> = []
    var materialsByJSON: [Data: Int] = [:], meshByParts: [Data: Int] = [:], textureByFile: [String: Int] = [:]
    // Standard primitives often share buffer contents even when RealityKit
    // returns a different Swift wrapper for a MeshResource.
    var accessByBytes: [String: Int] = [:]

    func accessor<T>(_ values: [T], type: String, component: Int, count: Int, bounds: ([Float], [Float])? = nil) -> Int {
        let bytes = values.withUnsafeBufferPointer { Data(buffer: $0) }
        let hash = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined() + type + String(component)
        if let n = accessByBytes[hash] { return n }
        while binary.count % 4 != 0 { binary.append(0) }
        let view = views.count
        views.append(["buffer": 0, "byteOffset": binary.count, "byteLength": bytes.count])
        binary.append(bytes)
        var a: JSON = ["bufferView": view, "componentType": component, "count": count, "type": type]
        if let (min, max) = bounds { a["min"] = min; a["max"] = max }
        accessByBytes[hash] = accessors.count; accessors.append(a)
        return accessors.count - 1
    }

    func color(_ color: NSColor) -> [Float] {
        let c = color.usingColorSpace(.sRGB) ?? color
        func linear(_ component: CGFloat) -> Float {
            let v = Float(max(0, min(1, component)))
            return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
        }
        return [linear(c.redComponent), linear(c.greenComponent), linear(c.blueComponent), Float(c.alphaComponent)]
    }

    func texture(_ value: MaterialParameters.Texture, scale: SIMD2<Float>) -> JSON {
        let file = ExportTextureLibrary.file(value.resource)
        let index: Int
        if let existing = textureByFile[file] { index = existing }
        else {
            index = images.count
            images.append(["uri": "../textures/" + file])
            textures.append(["source": index])
            textureByFile[file] = index
        }
        var info: JSON = ["index": index]
        if scale != [1, 1] {
            info["extensions"] = ["KHR_texture_transform": ["scale": [scale.x, scale.y], "offset": [0, 1 - scale.y]]]
            extensions.insert("KHR_texture_transform")
        }
        return info
    }

    func material(_ value: any Material) throws -> Int {
        var m: JSON = [:], pbr: JSON = [:], ext: JSON = [:]
        if let p = value as? PhysicallyBasedMaterial {
            let scale = p.textureCoordinateTransform.scale
            pbr = ["baseColorFactor": color(p.baseColor.tint), "metallicFactor": p.metallic.scale, "roughnessFactor": p.roughness.scale]
            if let t = p.baseColor.texture { pbr["baseColorTexture"] = texture(t, scale: scale) }
            if let t = p.normal.texture { m["normalTexture"] = texture(t, scale: scale) }
            if let t = p.roughness.texture { pbr["metallicRoughnessTexture"] = texture(t, scale: scale) }
            if p.clearcoat.scale > 0 {
                ext["KHR_materials_clearcoat"] = ["clearcoatFactor": p.clearcoat.scale, "clearcoatRoughnessFactor": p.clearcoatRoughness.scale]
            }
            if let sheen = p.sheen {
                ext["KHR_materials_sheen"] = ["sheenColorFactor": Array(color(sheen.tint).prefix(3)), "sheenRoughnessFactor": 0.75]
            }
            if p.anisotropyLevel.scale > 0 {
                ext["KHR_materials_anisotropy"] = ["anisotropyStrength": p.anisotropyLevel.scale, "anisotropyRotation": p.anisotropyAngle.scale * Float.pi * 2]
            }
            if p.emissiveIntensity > 0 {
                let rgb = color(p.emissiveColor.color).prefix(3).map { min(1, $0 * p.emissiveIntensity) }
                if rgb.contains(where: { $0 > 0 }) { m["emissiveFactor"] = rgb }
            }
            if case let .transparent(opacity) = p.blending {
                var rgba = color(p.baseColor.tint); rgba[3] *= opacity.scale
                pbr["baseColorFactor"] = rgba; m["alphaMode"] = "BLEND"
            }
            if p.faceCulling == .none { m["doubleSided"] = true }
        } else if let p = value as? UnlitMaterial {
            var rgba = color(p.color.tint)
            if case let .transparent(opacity) = p.blending { rgba[3] *= opacity.scale; m["alphaMode"] = "BLEND" }
            pbr = ["baseColorFactor": rgba, "metallicFactor": 0, "roughnessFactor": 1]
            if let t = p.color.texture { pbr["baseColorTexture"] = texture(t, scale: [1,1]) }
            ext["KHR_materials_unlit"] = JSON()
            if p.faceCulling == .none { m["doubleSided"] = true }
        } else if let p = value as? SimpleMaterial {
            pbr = ["baseColorFactor": color(p.color.tint)]
            if case let .float(r) = p.roughness { pbr["roughnessFactor"] = r }
            if case let .float(v) = p.metallic { pbr["metallicFactor"] = v }
        } else { throw ExportError.unsupportedMaterial(String(describing: value)) }
        if !ext.isEmpty { m["extensions"] = ext; extensions.formUnion(ext.keys) }
        m["pbrMetallicRoughness"] = pbr
        let key = try JSONSerialization.data(withJSONObject: m, options: .sortedKeys)
        if let n = materialsByJSON[key] { return n }
        materialsByJSON[key] = materials.count; materials.append(m)
        return materials.count - 1
    }

    struct Geometry { let attrs: [String: Int]; let indices: Int; let slot: Int }
    var geometryCache: [ObjectIdentifier: (MeshResource, [Geometry])] = [:]
    func geometry(_ mesh: MeshResource) throws -> [Geometry] {
        let key = ObjectIdentifier(mesh)
        if let (_, found) = geometryCache[key] { return found }
        var result: [Geometry] = []
        let contents = mesh.contents
        for instance in contents.instances {
            guard let model = contents.models.first(where: { $0.id == instance.model }) else { throw ExportError.missingMesh }
            let t = instance.transform
            let basis = simd_float3x3(columns: (t.columns.0.xyz, t.columns.1.xyz, t.columns.2.xyz)).inverse.transpose
            for part in model.parts {
                let points = part.positions.elements.map { (t * SIMD4<Float>($0,1)).xyz }
                guard let first = points.first, let tris = part.triangleIndices?.elements, !tris.isEmpty else { continue }
                let low = points.reduce(first, simd_min), high = points.reduce(first, simd_max)
                var attrs = ["POSITION": accessor(points.flatMap(\.array), type: "VEC3", component: 5126, count: points.count, bounds: (low.array, high.array))]
                if let normals = part.normals?.elements {
                    let ns = normals.map { n -> SIMD3<Float> in
                        let v = basis * n
                        return simd_length_squared(v) > 0.0000001 ? simd_normalize(v) : [0,1,0]
                    }
                    attrs["NORMAL"] = accessor(ns.flatMap(\.array), type: "VEC3", component: 5126, count: ns.count)
                }
                if let uv = part.textureCoordinates?.elements {
                    // RealityKit UV zero is the lower image edge; glTF starts at the top.
                    attrs["TEXCOORD_0"] = accessor(uv.flatMap { [$0.x, 1 - $0.y] }, type: "VEC2", component: 5126, count: uv.count)
                }
                let index = points.count < 65536 ? accessor(tris.map(UInt16.init), type: "SCALAR", component: 5123, count: tris.count)
                    : accessor(tris, type: "SCALAR", component: 5125, count: tris.count)
                result.append(Geometry(attrs: attrs, indices: index, slot: part.materialIndex))
            }
        }
        geometryCache[key] = (mesh, result)
        return result
    }

    func node(_ entity: Entity) throws -> Int {
        let index = nodes.count; nodes.append([:])
        let n = entity.name
        let retain = n == "CockpitEnclosure" || n.hasPrefix("Zone ") || n.hasPrefix("car-") || n.hasPrefix("wheel")
            || n == "LegacyDriver" || n == "LegacyCabin" || n == "RoofNumber"
            || n == "Lola star helmet" || n == "Driver head" || n.hasPrefix("Malia blonde")
            || n.hasPrefix("Pampy golden") || n.hasPrefix("Car brake") || n.hasPrefix("Car turbo")
            || n == "Moving cockpit steering wheel" || n == "Speed needle" || n.hasPrefix("Boost charge lamp")
        var item: JSON = retain ? ["name": n] : [:]
        let t = entity.transform
        let q = t.rotation.normalized.vector
        if t.translation != .zero { item["translation"] = t.translation.array }
        if t.scale != [1,1,1] { item["scale"] = t.scale.array }
        if q != [0,0,0,1] { item["rotation"] = [q.x,q.y,q.z,q.w] }
        if let model = entity.components[ModelComponent.self] {
            let mats = try model.materials.map(material)
            var primitives: [JSON] = []
            for part in try geometry(model.mesh) {
                guard mats.indices.contains(part.slot) else { throw ExportError.missingMaterial }
                primitives.append(["attributes": part.attrs, "indices": part.indices, "material": mats[part.slot]])
            }
            if !primitives.isEmpty {
                let key = try JSONSerialization.data(withJSONObject: primitives, options: .sortedKeys)
                if let m = meshByParts[key] { item["mesh"] = m }
                else { item["mesh"] = meshes.count; meshByParts[key] = meshes.count; meshes.append(["primitives": primitives]) }
            }
        }
        let kids = try entity.children.filter(\.isEnabled).map(node)
        if !kids.isEmpty { item["children"] = kids }
        nodes[index] = item
        return index
    }

    func save(_ entity: Entity, url: URL) throws {
        let root = try node(entity)
        guard !meshes.isEmpty else { throw ExportError.missingMesh }
        var doc: JSON = ["asset": ["version":"2.0", "generator":"Turbo Miette native RealityKit exporter"],
            "scene": 0, "scenes": [["nodes": [root]]], "nodes": nodes, "meshes": meshes,
            "materials": materials, "accessors": accessors, "bufferViews": views, "buffers": [["byteLength": binary.count]]]
        if !textures.isEmpty { doc["textures"] = textures; doc["images"] = images }
        if !extensions.isEmpty { doc["extensionsUsed"] = extensions.sorted() }
        var json = try JSONSerialization.data(withJSONObject: doc, options: [.sortedKeys, .withoutEscapingSlashes])
        while json.count % 4 != 0 { json.append(0x20) }; while binary.count % 4 != 0 { binary.append(0) }
        var glb = Data()
        func word(_ n: Int) { var v = UInt32(n).littleEndian; withUnsafeBytes(of: &v) { glb.append(contentsOf: $0) } }
        word(0x46546C67); word(2); word(28 + json.count + binary.count)
        word(json.count); word(0x4E4F534A); glb.append(json); word(binary.count); word(0x004E4942); glb.append(binary)
        try glb.write(to: url, options: .atomic)
        print("\(url.lastPathComponent) \(glb.count) bytes, \(meshes.count) meshes, \(nodes.count) nodes")
    }
}

private extension SIMD4<Float> { var xyz: SIMD3<Float> { [x,y,z] } }
private extension SIMD3<Float> { var array: [Float] { [x,y,z] } }
private enum ExportError: Error { case unsupportedMaterial(String), missingMesh, missingMaterial }

@main @MainActor private enum ExportWebModels {
    /// Partition the static render meshes by position before the offline
    /// optimizer joins matching materials. The camera can still cull a whole
    /// metre of scenery behind it. The enclosure stays independently switchable.
    static func zones(_ source: Entity) -> Entity {
        let root = Entity()
        var cells: [String: Entity] = [:]
        func visit(_ node: Entity, routeGuide: Bool) {
            guard node.isEnabled else { return }
            let isGuide = routeGuide || node.name == WorldArt.routeGuideName
            if let model = node.components[ModelComponent.self] {
                let t = node.transformMatrix(relativeTo: nil)
                let c = t * SIMD4<Float>(model.mesh.bounds.center, 1)
                let noShadow = isGuide || node.name.hasPrefix("Handmade flat art") || model.materials.allSatisfy { $0 is UnlitMaterial }
                if node.name == "Outdoor surrounding ground" {
                    // gltfpack derives its position precision from scene bounds.
                    // Contract this one quad around its centre while packing.
                    // instance-track restores its scale on the retained pivot.
                    let contraction: Float = 64
                    let pivot = Entity()
                    pivot.name = "Zone Surroundings scale " + String(Int(contraction))
                    let quad = Entity()
                    quad.components.set(model)
                    quad.transform = Transform(matrix: t)
                    pivot.position = quad.position
                    quad.position = .zero
                    quad.scale /= [contraction, 1, contraction]
                    pivot.addChild(quad)
                    root.addChild(pivot)
                    return
                }
                let layer = isGuide ? "RouteGuide " : noShadow ? "FlatArt " : ""
                let key = "Zone \(layer)\(Int(floor(c.x / 8))) \(Int(floor(c.z / 8)))"
                let cell = cells[key] ?? Entity()
                if cells[key] == nil { cells[key] = cell; cell.name = key; root.addChild(cell) }
                let copy = Entity(); copy.components.set(model); copy.transform = Transform(matrix: t)
                cell.addChild(copy)
            }
            for child in node.children { visit(child, routeGuide: isGuide) }
        }
        visit(source, routeGuide: false)
        return root
    }

    static func main() throws {
        let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        for folder in ["tracks","cars","cockpits","textures"] {
            try FileManager.default.createDirectory(at: root.appendingPathComponent(folder), withIntermediateDirectories: true)
        }
        ExportTextureLibrary.directory = root.appendingPathComponent("textures")
        for driver in Driver.roster {
            try GLB().save(WorldArt.makeCar(driver: driver), url: root.appendingPathComponent("cars/\(driver.id).glb"))
            try GLB().save(CockpitArt(driver: driver).root, url: root.appendingPathComponent("cockpits/\(driver.id).glb"))
        }
        for track in BreakfastTrack.allCircuits {
            let scene = Entity(); scene.name = track.id
            let table = WorldArt.makeTable(track: track)
            StudioLighting.addDirectLights(to: table)
            scene.addChild(zones(table))
            let enclosure = FirstPersonTrackArt.make(track: track)
            enclosure.isEnabled = true
            let cockpit = zones(enclosure); cockpit.name = "CockpitEnclosure"; scene.addChild(cockpit)
            try GLB().save(scene, url: root.appendingPathComponent("tracks/\(track.id).glb"))
        }
    }
}
