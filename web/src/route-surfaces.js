// Small paper cutouts on the garage plan, projected from the driving
// surfaces. The route and its gate numbers always sit above the cutouts.
const ink='#091443';
const round=n=>Math.round(n*10)/10;
const tones={
  coffee:'#a85421', jam:'#f22567', oil:'#432e91', ice:'#28caef',
  wood:'#db8437', cloth:'#fa7992', ruler:'#ffbb28', toast:'#e8922f'
};

// The short kitchen race ends at the first gate, before the return leg.
export function mapSurfaces(course) {
  const surfaces=course.mapSurfaces ?? [];
  if (!course.sprintLeg) return surfaces;
  const end=course.gateGeometry[0].y;
  return surfaces.filter(p=>p.center.y-p.size.y/2<end);
}

// Each sticker is offset from the material so it cannot hide a turn.
const stickers={
  jam:[12,44,`<path fill="#fa3676" d="M0-8Q15-11 10 2Q6 13 0 14Q-6 13-10 2Q-15-11 0-8Z"/>
    <path fill="#7cde60" d="M0-6L-9-12L-3-12L0-16L3-12L9-12L4-6L0-3Z"/>
    <path stroke="#fff2af" d="M-6 0v1M0 4v1M5 0v1M-2 9h.1"/>`],
  coffee:[-41,21,`<path fill="#fff" d="M7-6H12C20-6 17 5 8 5M-15 9H14Q12 14 0 14T-15 9Z"/>
    <path fill="#fcf3d8" d="M-12-6H10Q10 10 0 10Q-12 10-12-6Z"/>
    <ellipse cx="-1" cy="-6" rx="11" ry="4" fill="#96451f"/>
    <path stroke="#ffe6b4" fill="none" d="M-6-6q3-2 8-1"/>`],
  toast:[-18,40,`<path fill="#ee9534" d="M-11-2C-20-16 20-16 11-2V11H-11Z"/>
    <path fill="#ffe39a" stroke="none" d="M-8-3C-15-11 15-11 8-3V8H-8Z"/>
    <path fill="#fff657" d="M-5-3L3-5L5 1L-3 3Z"/>`],
  oil:[-40,14,`<path fill="#6457cf" d="M0-15Q5-9 10 1A11 11 0 1 1-10 1Q-5-9 0-15Z"/>
    <path stroke="#fff" stroke-width="3" fill="none" d="M-5 6Q-7 3-3-2"/>`],
  ice:[-41,47,`<path fill="none" d="M-10 6v5M6 6v5M-14 12H10q5 0 6-4"/>
    <path fill="#fff" d="M-12-12H0L2-4Q3-1 10 0Q15 1 14 6H-12Z"/>
    <path fill="#ff4683" d="M-13-14H1v5H-13Z"/>
    <path stroke="#286bc6" d="M-3-5H1M-1-2H3M2 1H6"/>`]
};

function stickerPoint(kind,x,y) {
  const [dx,dy]=stickers[kind];
  return [round(x+dx),round(y+dy)];
}

export function surfaceSigns(course,project) {
  return mapSurfaces(course).filter(p=>Object.hasOwn(stickers,p.kind))
    .map(p=>stickerPoint(p.kind,...project(p.center)));
}

function sticker(kind,x,y) {
  const [dx,dy,art]=stickers[kind];
  const [u,v]=stickerPoint(kind,x,y);
  return `<g transform="translate(${u} ${v})" stroke="${ink}" stroke-width="2">
    <path d="M0 0L${-dx} ${-dy}" stroke-width="5"/>
    <path d="M0 0L${-dx} ${-dy}" stroke="white" stroke-width="2"/>
    <circle r="19" cy="2"/><circle r="19" fill="white"/>
    <circle r="16" stroke="none" fill="${tones[kind]}" opacity=".2"/>${art}
  </g>`;
}

function patch(kind,room,w,h) {
  const oval=`<ellipse rx="${w/2}" ry="${h/2}"/>`;
  const rect=(r=3)=>`<rect x="-${w/2}" y="-${h/2}" width="${w}" height="${h}" rx="${r}"/>`;
  if (kind==='cloth' && room==='unicorn-bedroom') return {shape:oval,fill:'#b152ca',detail:`
    <ellipse rx="${w/2-4}" ry="${h/2-4}" stroke="#ffe1b2" stroke-dasharray="3 3" fill="#f69ece"/>
    <path d="M0-16L5-6L16-5L8 3L10 14L0 9L-10 14L-8 3L-16-5L-5-6Z" fill="#ffe679" stroke="#ad477f"/>`};
  if (kind==='cloth') return {shape:rect(),fill:'url(#gingham)'};
  if (kind==='wood') {
    const root=room==='forest-picnic';
    return {shape:rect(root?10:3),fill:root?'#965027':'#ed9d47',detail:`
      <path d="M${-w*.4} -11q4 -2 9 0t10 0M${w*.4} 11q-7 2-14 0t-11 0" stroke="#ffd08a" fill="none"/>
      ${root?'<path d="M-7-13Q-18-10-21-21Q-11-23-7-13Z" fill="#a6ed62"/>':
        [-1,1].map(i=>[-1,1].map(j=>`<circle cx="${i*(w/2-5)}" cy="${j*(h/2-5)}" r="1.8" fill="#d9e6fd"/>`).join('')).join('')}`};
  }
  if (kind==='ruler') return {shape:rect(1),fill:'#ffce48'};
  if (kind==='ice') return {shape:rect(5),fill:'#7af6ff'};
  if (kind==='toast') return {shape:rect(2),fill:tones.toast,detail:`
    <rect x="${2-w/2}" y="${2-h/2}" width="${w-4}" height="${h-4}" rx="1" fill="#ffe39a" stroke="none"/>`};
  return {shape:oval,fill:tones[kind]};
}

export function terrainArt(course,{project,scale}) {
  let floor='', lane='';
  const room=course.trackID ?? course.id;
  for(const [index,p] of mapSurfaces(course).entries()) {
    if (!Object.hasOwn(tones,p.kind)) continue;
    const [x,y]=project(p.center), w=round(p.size.x*scale), h=round(p.size.y*scale);
    const angle=round(-p.rotation*180/Math.PI);
    if (![x,y,w,h,angle].every(Number.isFinite)) continue;
    const transform=`translate(${x} ${y}) rotate(${angle})`;
    const {shape,fill,detail=''}=patch(p.kind,room,w,h);
    floor+=`<g data-surface="${p.kind}" transform="${transform}" stroke="${ink}" stroke-width="1.6" fill="${fill}">${shape}${detail}</g>`;
    if (Object.hasOwn(stickers,p.kind)) floor+=sticker(p.kind,x,y);
    if (p.kind==='cloth') continue;
    const id='patch'+index;
    lane+=`<clipPath id="${id}" transform="${transform}">${shape}</clipPath>
      <g clip-path="url(#${id})"><use href="#lap" stroke="${tones[p.kind]}" stroke-width="10"/>
      <use href="#lap" stroke="#fff" opacity=".75" stroke-width="2" stroke-dasharray="2 6"/></g>`;
  }
  return {floor,lane};
}
