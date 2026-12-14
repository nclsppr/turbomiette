import Foundation

/// Keep the folds sharp. Within each face the two triangles of a swept
/// blade can have different inclinations. Average their cross products
/// only at shared vertices, as in Three.js computeVertexNormals().
struct DieCastMesh: Encodable {
    typealias Face = [SIMD3<Float>]

    var positions = [SIMD3<Float>]()
    var normals = [SIMD3<Float>]()
    var indices = [UInt32]()

    init(_ faces: [Face]) {
        for face in faces {
            let start = positions.count
            positions += face
            normals += Array(repeating: .zero, count: face.count)
            for i in 1..<(face.count - 1) {
                let a = face[i] - face[0], b = face[i+1] - face[0]
                let cross = SIMD3<Float>(a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x)
                for vertex in [start, start + i, start + i + 1] {
                    normals[vertex] += cross
                    indices.append(UInt32(vertex))
                }
            }
        }
        for i in normals.indices {
            let n = normals[i]
            normals[i] = n / (n.x*n.x + n.y*n.y + n.z*n.z).squareRoot()
        }
    }
}
