import RealityKit
import TurboMietteCore
import simd

/// Flat household surfaces with metric UVs anchored in a shared coordinate frame.
/// Positions stay local to the box; `origin` is its centre in that same frame.
/// Place the entity at `origin` without applying another scale to the mesh.
@MainActor
enum SurfaceTextureGeometry {
    private struct Key: Hashable {
        let size: SIMD3<Float>
        let origin: SIMD3<Float>
        let tileMeters: Float
        let woodGrainAlongX: Bool
    }

    private struct Face {
        let normal: SIMD3<Float>
        let tangent: SIMD3<Float>
        let bitangent: SIMD3<Float>
        let corners: [SIMD3<Float>]
    }

    private static var meshes: [Key: MeshResource] = [:]

    /// One texture repeat covers `tileMeters` physical metres on every face.
    /// A common origin frame keeps adjacent tabletop fragments in phase.
    /// For wood, the top's UVs are (global z, global x) / tileWorld.
    static func box(size: SIMD3<Float>, origin: SIMD3<Float>, tileMeters: Float,
                    woodGrainAlongX: Bool = false) -> MeshResource? {
        guard size.x.isFinite, size.y.isFinite, size.z.isFinite,
              size.x > 0, size.y > 0, size.z > 0,
              origin.x.isFinite, origin.y.isFinite, origin.z.isFinite,
              tileMeters.isFinite, tileMeters > 0 else { return nil }

        let tileWorld = Float(HouseholdScale.world(meters: Double(tileMeters)))
        let half = size * 0.5
        guard tileWorld.isFinite, tileWorld > 0,
              half.x > 0, half.y > 0, half.z > 0 else { return nil }

        let key = Key(size: size, origin: origin, tileMeters: tileMeters,
                      woodGrainAlongX: woodGrainAlongX)
        if let existing = meshes[key] { return existing }

        // Every corner list is counterclockwise from outside. The UV axes form
        // a right-handed tangent basis: cross(tangent, bitangent) == normal.
        let faces: [Face] = [
            Face(normal: [1, 0, 0], tangent: [0, 0, -1], bitangent: [0, 1, 0],
                 corners: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]),
            Face(normal: [-1, 0, 0], tangent: [0, 0, 1], bitangent: [0, 1, 0],
                 corners: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]),
            Face(normal: [0, 1, 0],
                 tangent: woodGrainAlongX ? [0, 0, 1] : [1, 0, 0],
                 bitangent: woodGrainAlongX ? [1, 0, 0] : [0, 0, -1],
                 corners: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]),
            Face(normal: [0, -1, 0], tangent: [1, 0, 0], bitangent: [0, 0, 1],
                 corners: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]),
            Face(normal: [0, 0, 1], tangent: [1, 0, 0], bitangent: [0, 1, 0],
                 corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]),
            Face(normal: [0, 0, -1], tangent: [-1, 0, 0], bitangent: [0, 1, 0],
                 corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]])
        ]

        var positions: [SIMD3<Float>] = []
        var normals: [SIMD3<Float>] = []
        var tangents: [SIMD3<Float>] = []
        var bitangents: [SIMD3<Float>] = []
        var uv: [SIMD2<Float>] = []
        var indices: [UInt32] = []
        positions.reserveCapacity(24); normals.reserveCapacity(24)
        tangents.reserveCapacity(24); bitangents.reserveCapacity(24)
        uv.reserveCapacity(24); indices.reserveCapacity(36)

        for face in faces {
            let base = UInt32(positions.count)
            for corner in face.corners {
                let local = corner * half
                let global = origin + local
                let coordinate = SIMD2<Float>(simd_dot(global, face.tangent),
                                               simd_dot(global, face.bitangent)) / tileWorld
                guard coordinate.x.isFinite, coordinate.y.isFinite else { return nil }
                positions.append(local)
                normals.append(face.normal)
                tangents.append(face.tangent)
                bitangents.append(face.bitangent)
                uv.append(coordinate)
            }
            indices += [base, base + 1, base + 2, base, base + 2, base + 3]
        }

        var descriptor = MeshDescriptor(name: "Metric UV household box")
        descriptor.positions = .init(positions)
        descriptor.normals = .init(normals)
        descriptor.tangents = .init(tangents)
        descriptor.bitangents = .init(bitangents)
        descriptor.textureCoordinates = .init(uv)
        descriptor.primitives = .triangles(indices)
        guard let result = try? MeshResource.generate(from: [descriptor]) else { return nil }
        meshes[key] = result
        return result
    }
}
