// The same miniature meshes and pivots as CockpitArt, without loading RealityKit.
// All fixed parts share a draw per finish. Only the wheel, needle and lamps move.
import Foundation

@main
private struct CockpitExport {
    typealias JSON = [String: Any]
    var bytes = Data()
    var views = [JSON]()
    var accessors = [JSON]()
    var meshes = [JSON]()

    mutating func accessor<T>(_ values: [T], _ type: String, _ width: Int, bounds: JSON = [:]) -> Int {
        while bytes.count % 4 != 0 { bytes.append(0) }
        values.withUnsafeBytes { data in
            views.append(["buffer": 0, "byteOffset": bytes.count, "byteLength": data.count])
            bytes.append(contentsOf: data)
        }
        var entry = bounds
        entry["bufferView"] = views.count - 1
        entry["type"] = type
        entry["count"] = values.count / width
        entry["componentType"] = T.self == UInt16.self ? 5123 : 5126
        accessors.append(entry)
        return accessors.count - 1
    }

    mutating func mesh(_ parts: [CockpitGeometry], material: Int? = nil) -> Int {
        let points = parts.flatMap(\.positions)
        var low = points[0], high = points[0]
        var faces = [Int: [UInt16]]()
        var start = 0
        for shape in parts {
            for p in shape.positions {
                low = pointwiseMin(low, p)
                high = pointwiseMax(high, p)
            }
            for (i, slot) in shape.finishes.enumerated() {
                let index = material ?? Int(slot)
                for corner in 0..<3 {
                    faces[index, default: []].append(UInt16(start + Int(shape.indices[i * 3 + corner])))
                }
            }
            start += shape.positions.count
        }
        let attributes = [
            "POSITION": accessor(points.flatMap { [$0.x, $0.y, $0.z] }, "VEC3", 3,
                                 bounds: ["min": [low.x, low.y, low.z], "max": [high.x, high.y, high.z]]),
            "NORMAL": accessor(parts.flatMap(\.normals).flatMap { [$0.x, $0.y, $0.z] }, "VEC3", 3),
            // RealityKit measures V upwards from the bottom of the image.
            "TEXCOORD_0": accessor(parts.flatMap(\.uv).flatMap { [$0.x, 1 - $0.y] }, "VEC2", 2)
        ]
        let primitives: [JSON] = faces.keys.sorted().map { slot in
            ["attributes": attributes, "material": slot, "indices": accessor(faces[slot]!, "SCALAR", 1)]
        }
        meshes.append(["primitives": primitives])
        return meshes.count - 1
    }

    // HouseholdMaterials' sRGB tints, surface maps and reflective coatings.
    enum Surface: String, CaseIterable { case plastic, metal, rubber }
    static func surface(_ color: UInt32, _ roughness: Float = 1, _ metal: Float = 0, map: Surface? = nil) -> JSON {
        let linear: [Float] = [16, 8, 0].map { shift in
            let v = Float((color >> shift) & 255) / 255
            return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
        }
        var pbr: JSON = ["baseColorFactor": linear + [1], "roughnessFactor": roughness, "metallicFactor": metal]
        guard let map else {
            return ["pbrMetallicRoughness": pbr, "extensions": ["KHR_materials_unlit": JSON()]]
        }
        let first = Surface.allCases.firstIndex(of: map)! * 3
        pbr["baseColorTexture"] = ["index": first]
        pbr["metallicRoughnessTexture"] = ["index": first + 2]
        var result: JSON = ["pbrMetallicRoughness": pbr, "normalTexture": ["index": first + 1]]
        if map == .plastic {
            result["extensions"] = ["KHR_materials_clearcoat": ["clearcoatFactor": 0.68, "clearcoatRoughnessFactor": 0.13]]
        } else if map == .metal {
            result["extensions"] = ["KHR_materials_anisotropy": ["anisotropyStrength": 0.32, "anisotropyRotation": Double.pi / 2]]
        }
        return result
    }

    mutating func save(driver: Driver, directory: URL) throws {
        let colors = CockpitGeometry.colors(driverID: driver.id, base: driver.colorHex)
        // Match the raw indices of CockpitGeometry.Finish, then the unlit pointer and lamps.
        var materials = [
            Self.surface(0x18243D, 0.77, map: .rubber), Self.surface(0xD2E0EA, 0.21, 0.86, map: .metal),
            Self.surface(colors.trim, 0.24, map: .plastic), Self.surface(colors.paint, 0.16, 0.26, map: .plastic),
            Self.surface(0xFFEB71), Self.surface(0x79F6CC), Self.surface(0xFFF375)
        ]
        // Body kits tint these two finishes on the bonnet, panel and wheel.
        materials[Int(CockpitGeometry.Finish.paint.rawValue)]["name"] = "CockpitPaint"
        materials[Int(CockpitGeometry.Finish.trim.rawValue)]["name"] = "CockpitTrim"
        let images = Surface.allCases.flatMap { kind in
            ["albedo", "normal", "roughness"].map { ["uri": "../textures/household-\(kind.rawValue)-\($0).jpg"] }
        }
        let body = mesh([.bonnet(driverID: driver.id), .dashboard(driverID: driver.id, number: driver.portraitIndex + 1)])
        let wheel = mesh([.wheel(driverID: driver.id)])
        let lens = CockpitGeometry.lens()
        let pointer = mesh([lens], material: 4)
        let lamp = mesh([lens], material: 5)
        let lastLamp = mesh([lens], material: 6)
        func xyz(_ v: SIMD3<Float>) -> [Float] { [v.x, v.y, v.z] }
        var nodes: [JSON] = [
            ["scale": [0.4, 0.4, 0.4], "mesh": body],
            ["name": "Moving cockpit steering wheel", "translation": xyz(CockpitGeometry.axle), "mesh": wheel],
            ["name": "Speed needle", "translation": xyz(CockpitGeometry.dial + [0, 0, 0.010]), "children": [3]],
            // race-camera.js controls the width on this child, before mesh quantization.
            ["name": "Enamel pointer", "translation": [0, 0.011, 0], "scale": [0.004, 0.029, 0.002], "mesh": pointer]
        ]
        for i in 0..<6 {
            nodes.append(["name": "Boost charge lamp \(i+1)", "translation": xyz(CockpitGeometry.lamp(i)),
                          "scale": [0.0055, 0.009, 0.002], "mesh": i == 5 ? lastLamp : lamp])
        }
        nodes[0]["children"] = [1, 2] + Array(4..<nodes.count)
        let document: JSON = [
            "asset": ["version": "2.0", "generator": "Turbo Miette CockpitGeometry"],
            "scene": 0, "scenes": [["nodes": [0]]], "nodes": nodes, "meshes": meshes,
            "materials": materials, "images": images, "textures": images.indices.map { ["source": $0] },
            "extensionsUsed": ["KHR_materials_clearcoat", "KHR_materials_anisotropy", "KHR_materials_unlit"],
            "accessors": accessors, "bufferViews": views,
            "buffers": [["byteLength": bytes.count, "uri": "data:application/octet-stream;base64," + bytes.base64EncodedString()]]
        ]
        let json = try JSONSerialization.data(withJSONObject: document, options: [.sortedKeys, .withoutEscapingSlashes])
        try json.write(to: directory.appendingPathComponent(driver.id + ".gltf"))
    }

    static func main() throws {
        let destination = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        for driver in Driver.roster {
            var export = CockpitExport()
            try export.save(driver: driver, directory: destination)
        }
    }
}
