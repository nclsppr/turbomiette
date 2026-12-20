// One enamel silhouette for the garage legend and the live replay.
// The two eyes and scalloped hem stay upright at the smallest map size.
const body='M-9 9V-1a9 9 0 0 1 18 0V9L4.5 5L0 9L-4.5 5Z';
const eyes='M-6-4H-2V2H-6ZM2-4H6V2H2Z';
const ice='#83f6ff', ink='#091443';

export function ghostIcon() {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','-14 -14 28 28');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','ghost-icon');
  svg.innerHTML=`<path d="${body}" fill="${ice}" stroke="${ink}" stroke-width="6" stroke-linejoin="round" paint-order="stroke"/>
    <path d="${eyes}" fill="${ink}"/>`;
  return svg;
}

let outline, face;
export function drawGhostMarker(ctx) {
  outline ??= new Path2D(body);
  face ??= new Path2D(eyes);
  ctx.lineJoin='round';
  ctx.strokeStyle=ink;
  ctx.lineWidth=6;
  ctx.stroke(outline);
  ctx.fillStyle=ice;
  ctx.fill(outline);
  ctx.fillStyle=ink;
  ctx.fill(face);
}
