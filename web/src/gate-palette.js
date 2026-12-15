// The four arches in route order. Core reports the finish as nextGate=0.
export const archColours = [0xfff035, 0x00dcec, 0xff329b, 0xfff035];
const enamel = archColours.map(value=>'#'+value.toString(16).padStart(6,'0'));
export function gateColour(number) {
  return enamel[number-1] ?? enamel[3];
}
