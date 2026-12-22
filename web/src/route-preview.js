import {souvenir} from './route-souvenirs.js';
import {mapSurfaces,surfaceSigns,terrainArt} from './route-surfaces.js';
import {gateColour} from './gate-palette.js';

// A raised paper course for the garage. The room supplies the backdrop,
// but the line and its pins always belong to the requested layout.
const rooms=new Map([
  ['breakfast',['#ffd88c','#d56a3b']],['unicorn-bedroom',['#ffc2e1','#8655c6']],
  ['garage-workshop',['#b0ceef','#535596']],['sandbox-square',['#fff196','#e79732']],
  ['forest-picnic',['#bfe873','#229778']],['christmas-garden',['#bff6ff','#4686de']]
]);
const ink='#091443';
const round=value=>Math.round(value*10)/10;

export function projectRoute(course) {
  const {sprintLeg,gateGeometry}=course ?? {};
  const sprint=sprintLeg!==undefined;
  const route=sprint ? sprintLeg : course?.route;
  if (!Array.isArray(route) || route.length<3 || !Array.isArray(gateGeometry) || gateGeometry.length!==4) return null;
  // The two kitchen sprints end at gate one. Core cuts the line there,
  // possibly off-centre, so keep the pin at the actual centre of the gate.
  const gates=sprint ? [gateGeometry[0],route[0]] : gateGeometry;
  const marks=[...route,...gates];
  if (!marks.every(p=>Number.isFinite(p?.x) && Number.isFinite(p?.y))) return null;
  const xs=marks.map(p=>p.x), ys=marks.map(p=>p.y);
  const west=Math.min(...xs), south=Math.min(...ys);
  const w=Math.max(...xs)-west, h=Math.max(...ys)-south;
  const scale=Math.min(258/w,144/h);
  if (!(w>0 && h>0 && scale>0 && Number.isFinite(scale))) return null;
  const project=p=>[round(160+(p.x-west-w/2)*scale),round(100-(p.y-south-h/2)*scale)];
  const points=route.map(project), pins=gates.map(project);
  return {course,points,pins,project,scale,sprint,path:`M${points.join(' ')}${sprint ? '' : 'Z'}`};
}

// Use exactly the garage map's line on the small cup stamps.
export function routeOutline(course) {
  return projectRoute(course)?.path ?? null;
}

// Project once per preview. Both the printed chevrons and the tour
// need the same distance to the edges of the rotated patches.
export function surfaceGap({course,project,scale}) {
  const patches=mapSurfaces(course).map(({center,size,rotation,kind})=>{
    const [a,b]=project(center), c=Math.cos(rotation), s=Math.sin(rotation);
    const w=size.x*scale/2, h=size.y*scale/2;
    return (x,y,strips)=>{
      // The picnic cloth and bedroom rug sit underneath the route.
      if (strips && kind==='cloth') return Infinity;
      // Inverse of the rotation on the SVG after flipping north.
      const u=Math.abs((x-a)*c-(y-b)*s), v=Math.abs((x-a)*s+(y-b)*c);
      return Math.hypot(Math.max(0,u-w),Math.max(0,v-h));
    };
  });
  return (x,y,strips=false)=>{
    let gap=Infinity;
    for (const distance of patches) gap=Math.min(gap,distance(x,y,strips));
    return gap;
  };
}

export function routeArrows(plan,gapToGround=surfaceGap(plan)) {
  const {course,project,points,pins,sprint}=plan;
  const signs=surfaceSigns(course,project);
  const candidates=[];
  for (let j=0;j<points.length-(sprint?1:0);j++) {
    const [x,y]=points[j], [u,v]=points[(j+1)%points.length];
    if (Math.hypot(u-x,v-y)<15) continue;
    const cx=round((x+u)/2), cy=round((y+v)/2);
    if (signs.some(([a,b])=>Math.hypot(cx-a,cy-b)<36) || gapToGround(cx,cy)<15) continue;
    const gap=Math.min(...pins.map(([a,b])=>Math.hypot(cx-a,cy-b)));
    if (gap>=39) candidates.push({x:cx,y:cy,angle:round(Math.atan2(v-y,u-x)*180/Math.PI),gap});
  }
  const arrows=[];
  while (arrows.length<4) {
    let best;
    for (const p of candidates) if (p.gap>=35 && (!best || p.gap>best.gap)) best=p;
    if (!best) break;
    arrows.push([best.x,best.y,best.angle]);
    for (const p of candidates) p.gap=Math.min(p.gap,Math.hypot(p.x-best.x,p.y-best.y));
  }
  return arrows;
}

// The short dash leaves the upper left of the card free above the straight.
// Keep the still life behind the road, away from the two players and finish.
const breakfastTray=`<g id="breakfast-tray" stroke-linejoin="round">
  <g transform="translate(91 54) rotate(-7)">
    <rect x="-67" y="-33" width="134" height="73" rx="6" opacity=".18"/>
    <rect x="-67" y="-37" width="134" height="73" rx="6" fill="url(#gingham)" stroke="#fff2ce" stroke-width="2"/>
    <rect x="-63" y="-33" width="126" height="65" rx="4" fill="none" stroke="#ce3751" stroke-dasharray="2 3"/>
  </g>
  <g transform="translate(59 55) rotate(12)">
    <circle cy="4" r="31" opacity=".24"/>
    <circle r="31" fill="#fffaf0" stroke="#273358" stroke-width="2"/>
    <circle r="27" fill="#cde9f8" stroke="#4193c1" stroke-width="1.5"/>
    <circle r="23" fill="#fffcf1"/>
    <path d="M-17-8C-27-26 27-26 17-8V13Q17 18 12 18H-12Q-17 18-17 13Z" fill="#e89333" stroke="#864323" stroke-width="2.5"/>
    <path d="M-14-9C-22-21 22-21 14-9V12Q14 14 11 14H-11Q-14 14-14 12Z" fill="#ffe79a"/>
    <g fill="#ee4778"><ellipse cx="-10" cy="4" rx="3" ry="1.7"/><ellipse cx="10" cy="4" rx="3" ry="1.7"/></g>
    <circle cx="-8" r="2"/><circle cx="8" r="2"/>
    <path d="M-4 4Q0 10 4 4" fill="none" stroke="#543027" stroke-width="2"/>
    <rect x="-6" y="-14" width="12" height="9" rx="2" fill="#ffce1d" stroke="#fff9bd" stroke-width="2" transform="rotate(-12)"/>
  </g>
  <g transform="translate(123 50)">
    <circle cy="4" r="26" opacity=".2"/>
    <circle r="26" fill="#91e3ee" stroke="#164675" stroke-width="2"/>
    <circle r="22" fill="#5bb2d8"/>
    <path d="M15-7Q37 0 15 7" fill="none" stroke="white" stroke-width="5"/>
    <circle r="18" fill="#924224" stroke="#fff" stroke-width="4"/>
    <path d="M0 10C-22-4-7-15 0-7C7-15 22-4 0 10" fill="#ffdda0"/>
  </g>
</g>`;

export function routePreview(course) {
  const plan=projectRoute(course);
  if (!plan) return null;
  const {pins,sprint,path}=plan;
  const {floor,lane}=terrainArt(course,plan);
  const [light,shade]=rooms.get(course.trackID ?? course.id) ?? ['#94d2ff','#3b54b1'];

  const arrows=routeArrows(plan).map(([x,y,angle])=>
    `<use href="#arrow" transform="translate(${x} ${y}) rotate(${angle})"/>`);
  const flag=`<rect x="-18" y="-12" width="36" height="28" rx="4"/><rect x="-16" y="-12" width="32" height="24" fill="url(#flag)" stroke="${ink}" stroke-width="3"/>`;
  const badges=pins.map(([x,y],i)=>{
    if (sprint && i===1) return `<g transform="translate(${x} ${y})">
      <rect x="-19" y="-21" width="38" height="42" rx="9"/>
      <path d="M-11 -16L12 -9L-11 -2L-6 -9Z" fill="#62f5f2"/>
      <path d="M-11 2L12 9L-11 16L-6 9Z" fill="#ffe339"/>
    </g>`;
    if (i===3) return `<g transform="translate(${x} ${y})">${flag}</g>`;
    return `<g transform="translate(${x} ${y})">
      ${sprint ? `<g transform="translate(0 -35)">${flag}</g>` : ''}
      <circle cy="3" r="19" fill="${ink}"/><circle r="18" fill="${gateColour(i+1)}" stroke="${ink}" stroke-width="3"/>
      <path d="M-11 -8Q-6 -15 4 -13" fill="none" stroke="white" stroke-width="2" opacity=".65"/>
      <text y="10" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="28">${i+1}</text>
    </g>`;
  }).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 320 200" fill="${ink}" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="floor" x2=".45" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
      <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1.5" fill="white"/></pattern>
      <pattern id="gingham" width="16" height="16" patternUnits="userSpaceOnUse">
        <rect width="16" height="16" fill="#fff2c9"/><path fill="#ef3754" opacity=".6" d="M0 0h8v16H0Z"/><path fill="#ef3754" opacity=".6" d="M0 0h16v8H0Z"/>
      </pattern>
      <pattern id="flag" y="-12" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="white"/><path d="M0 0h8v8H0zM8 8h8v8H8z"/></pattern>
      <path id="lap" d="${path}" fill="none"/>
      <path id="arrow" d="M-5 -9L5 0L-5 9" stroke="${ink}" stroke-width="7" fill="none"/>
    </defs>
    <rect width="320" height="200" fill="url(#floor)"/><rect width="320" height="200" fill="url(#dots)" opacity=".3"/>
    <rect x="5" y="5" width="310" height="190" rx="13" stroke="white" stroke-width="2" opacity=".45" fill="none"/>
    ${sprint ? breakfastTray : souvenir(course)}
    ${floor}
    <use href="#lap" y="4" stroke="${ink}" stroke-width="16" opacity=".32"/>
    <use href="#lap" stroke="${ink}" stroke-width="16"/><use href="#lap" stroke="#fff9df" stroke-width="10"/>
    ${lane}${arrows.join('')}<g id="gates">${badges}</g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
