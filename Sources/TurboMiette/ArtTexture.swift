import CoreGraphics
import RealityKit

/// Retain the source image only in the offline glTF exporter. Gameplay creates
/// exactly the same RealityKit texture on each supported Apple platform.
@MainActor
func artTexture(image: CGImage, withName name: String, options: TextureResource.CreateOptions) throws -> TextureResource {
    let resource = try TextureResource(image: image, withName: name, options: options)
    #if WEB_ASSET_EXPORT
    ExportTextureLibrary.record(resource, image: image, name: name)
    #endif
    return resource
}
