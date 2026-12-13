/// Dark coverage of Lola's dial and the top of her steering rim. The input is
/// a landscape, top-left-first RGBA image of the full simulated phone display.
struct CockpitReadability {
    let dial: Int
    let rim: Int

    // In archived 2622 × 1206 frames both intact parts cover over 60% of
    // their samples. The exposed metal dial measured 0%. The panel alone
    // can contribute up to 30% of the wheel sample without the rim.
    var complete: Bool { dial >= 40 && rim >= 45 }

    init?(rgba: UnsafeRawBufferPointer, width: Int, height: Int) {
        guard width >= 320, height > 0, abs(Double(width) / Double(height) - 2622.0 / 1206) < 0.02,
              rgba.count == 4 * width * height else { return nil }

        func darkPercent(x: Double, y: Double, radius: Double) -> Int {
            let cx = Int(x * Double(width)), cy = Int(y * Double(height))
            let r = Int(radius * Double(height))
            var dark = 0, total = 0
            for dy in -r...r {
                for dx in -r...r where dx * dx + dy * dy <= r * r {
                    let i = ((cy + dy) * width + cx + dx) * 4
                    let red = rgba[i], green = rgba[i + 1], blue = rgba[i + 2]
                    // The rubber is blue-black. A blank black canvas must fail.
                    if max(red, green, blue) < 100 && blue > red { dark += 1 }
                    total += 1
                }
            }
            return dark * 100 / total
        }

        // Avoid the metal bezel and the lamps to the right of the wheel.
        dial = darkPercent(x: 0.370, y: 0.855, radius: 0.038)
        rim = darkPercent(x: 0.500, y: 0.796, radius: 0.029)
    }
}
