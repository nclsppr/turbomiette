// GarageLayout.bridgeHeading, in the rotated workshop. The 0.32-high
// central deck extends .48 either way. Both ramps drop over 2.08 units.
const bridgeLength=Math.hypot(.37,.55);
export const bridgeX=-.37/bridgeLength, bridgeNorth=.55/bridgeLength;

export function bridgeDeck(x,north) {
  const dx=x-6.36, dy=north-14.12;
  if (Math.abs(dx*bridgeNorth-dy*bridgeX)>1.2) return 0;
  return bridgeProfile(dx,dy);
}

export function bridgeProfile(dx,dy) {
  const along=Math.abs(dx*bridgeX+dy*bridgeNorth);
  return along<2.56 ? Math.min(.32,(2.56-along)/6.5) : 0;
}
