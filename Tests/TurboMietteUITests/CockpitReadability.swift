/// Colour coverage of Lola's dial, steering rim and bonnet. The input is
/// a landscape, top-left-first RGBA image of the full simulated phone display.
struct CockpitReadability {
    let dial: Int
    let rim: Int
    let bonnet: Int

    // In archived 2622 × 1206 frames both intact parts cover over 60% of
    // their samples. The exposed metal dial measured 0%. The panel alone
    // can contribute up to 30% of the wheel sample without the rim.
    var complete: Bool { dial >= 40 && rim >= 45 }

    init?(rgba: UnsafeRawBufferPointer, width: Int, height: Int) {
        guard width >= 320, height > 0, abs(Double(width) / Double(height) - 2622.0 / 1206) < 0.02,
              rgba.count == 4 * width * height else { return nil }

        func coverage(x: Double, y: Double, radius: Double,
                      matches: (UInt8, UInt8, UInt8) -> Bool) -> Int {
            let cx = Int(x * Double(width)), cy = Int(y * Double(height))
            let r = Int(radius * Double(height))
            var hits = 0, total = 0
            for dy in -r...r {
                for dx in -r...r where dx * dx + dy * dy <= r * r {
                    let i = ((cy + dy) * width + cx + dx) * 4
                    if matches(rgba[i], rgba[i + 1], rgba[i + 2]) { hits += 1 }
                    total += 1
                }
            }
            return hits * 100 / total
        }

        // The rubber is blue-black. A blank black canvas must fail.
        func rubber(_ red: UInt8, _ green: UInt8, _ blue: UInt8) -> Bool {
            max(red, green, blue) < 100 && blue > red
        }
        // Avoid the metal bezel and the lamps to the right of the wheel.
        dial = coverage(x: 0.370, y: 0.855, radius: 0.038, matches: rubber)
        rim = coverage(x: 0.500, y: 0.796, radius: 0.029, matches: rubber)

        // Diagnostic only. Sample both cyan shoulders below the dashboard.
        func paint(_ x: Double) -> Int {
            coverage(x: x, y: 0.990, radius: 0.008) { red, green, blue in
                red < 80 && green > 110 && blue > green
            }
        }
        bonnet = (paint(0.400) + paint(0.600)) / 2
    }
}
