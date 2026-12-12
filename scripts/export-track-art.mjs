import {projection,projectGate,layoutData} from './track-projection.mjs';
// Usage: bash scripts/export-track-art.sh (Sharp is only used at export time).
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createEngine} from '../web/src/engine.js';
const sharp = createRequire(import.meta.url)('sharp');
const root = new URL('../', import.meta.url);
const file = name => new URL(name, root);
const sources = 'Resources/Art/Tracks/';
const manifestURL = file(sources + 'generation-manifest.json');
const manifest = JSON.parse(await readFile(manifestURL));
const guides = JSON.parse(await readFile(process.argv[2]));
const {catalog} = await createEngine(await readFile(file('web/public/runtime/race.wasm')));
const courses = [...catalog.tracks, ...catalog.season.stages];
const hash = data => createHash('sha256').update(data).digest('hex');
const ink = '#091940', paper = '#fffdf0';
const colors = ['#ffce17', '#24e5ff', '#ff448d', '#ffcf17'];
const digits = [
  'M-14 -14 L0 -24 H10 V23 H-3 V-8 L-13 -2 Z',
  'M-18 -10 Q-16 -26 1 -25 Q19 -25 18 -10 Q18 -1 4 9 L-1 13 H18 V24 H-18 V14 L0 -3 Q12 -15 1 -15 Q-5 -15 -6 -8 Z',
  'M-17 -23 H16 V-13 L6 -4 Q20 -2 17 12 Q13 29 -11 23 L-20 17 L-13 8 Q3 20 5 9 Q6 3 -8 5 V-4 L1 -13 H-17 Z'
];
function marker({center:[x,y],left,right},i) {
  const [a,b]=left, [c,d]=right, color=colors[i], finish=i===3;
  const length=Math.hypot(c-a,d-b), angle=Math.atan2(d-b,c-a)*180/Math.PI;
  // In perspective a projected midpoint can be off-centre. In the bedroom
  // the ramp correction can move it off the projected chord as well.
  const across=((x-a)*(c-a)+(y-b)*(d-b))/length;
  const offset=((y-b)*(c-a)-(x-a)*(d-b))/length;
  const top=32;
  // Keep the number on the far post, clear of the crossing.
  const [bx,by]=b<d?left:right;
  const symbol=finish ?
    '<path d="M-19 23V-20" stroke="'+ink+'" stroke-width="6"/><path d="M-16 -20H23V10H-16Z" fill="url(#flag)" stroke="'+ink+'" stroke-width="3"/>' :
    '<path d="'+digits[i]+'" fill="'+ink+'"/>';
  const poles=[left,right].map(([u,v])=>`
    <g transform="translate(${u} ${v})">
      <ellipse rx="6" ry="4" fill="${ink}"/>
      <path d="M0 0V-${top}" stroke="${ink}" stroke-width="7"/>
      <path d="M0 0V-${top}" stroke="white" stroke-dasharray="5 5" stroke-width="5"/>
    </g>`).join('');
  const stripe=finish?14:8;
  return `<g stroke-linejoin="round">
    <g transform="translate(${a} ${b}) rotate(${angle})" fill="none">
      <path d="M0 0L${across} ${offset}L${length} 0" stroke="${ink}" stroke-width="${stripe+1}"/>
      <path d="M0 0L${across} ${offset}L${length} 0" stroke="url(#${finish?'finish':'check'})" stroke-width="${stripe}"/>
    </g>
    ${poles}
    <g transform="translate(0 -${top})" stroke-linecap="round">
      <path d="M${left}L${right}" stroke="${ink}" stroke-width="10"/>
      <path d="M${left}L${right}" stroke="${color}" stroke-width="7"/>
      <path d="M${left}L${right}" transform="translate(0 -2)" stroke="white" stroke-opacity=".54" stroke-width="2"/>
    </g>
    <g transform="translate(${bx} ${by-top}) scale(.53)">
      <circle cy="5" r="44" fill="${ink}" opacity=".55"/>
      <circle r="43" fill="${color}" stroke="${ink}" stroke-width="5"/>
      <path d="M-27 -23Q0 -46 27 -23" stroke="#fff" opacity=".65" stroke-width="4" fill="none"/>
      ${symbol}
    </g>
  </g>`;
}
function overlay(guide, gates, occlusion='') {
  const line = 'M'+guide.join('L')+'Z';
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">
    <defs>
      <clipPath id="ground">
        <path clip-rule="evenodd" d="M0 0H1600V1000H0Z${occlusion}"/>
      </clipPath>
      <pattern id="finish" width="14" height="14" patternUnits="userSpaceOnUse" y="-7">
        <rect width="14" height="14" fill="white"/><path fill="${ink}" d="M0 0h7v7H0ZM7 7h7v7H7Z"/>
      </pattern>
      <pattern id="check" width="8" height="8" patternUnits="userSpaceOnUse" y="-4">
        <rect width="8" height="8" fill="white"/><path fill="#091940" d="M0 0h4v4H0ZM4 4h4v4H4Z"/>
      </pattern>
      <pattern id="flag" width="20" height="20" x="-16" y="-20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" fill="white"/><path fill="${ink}" d="M0 0h10v10H0ZM10 10h10v10H10Z"/>
      </pattern>
    </defs>
    <g clip-path="url(#ground)" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="6 14">
      <path d="${line}" stroke="${ink}" stroke-opacity=".42" stroke-width="5"/>
      <path d="${line}" stroke="${paper}" stroke-width="2.8"/>
    </g>
    ${gates.map(marker).join('')}
  </svg>`);
}

for (const scene of manifest.scenes) {
  const data = await readFile(file(sources + scene.source));
  const {width,height,format,hasAlpha} = await sharp(data).metadata();
  if (format !== 'png' || hasAlpha || width < 1536 || Math.abs(width / height - 1.6) > 0.005)
    throw new Error('Expected an opaque 16:10 master PNG for '+scene.id);
  scene.sha256 = hash(data);
  const base = catalog.tracks.find(t=>t.id===scene.id);
  const project = projection(scene.camera,base.size);
  for (const track of manifest.outputs.filter(t=>t.scene===scene.id)) {
    const course = courses.find(c=>c.id===track.id);
    const guide = guides[course.id].map(p=>project(...p).map(n=>n.toFixed(2)));
    track.layout = hash(layoutData(course,scene.camera));
    const gates = course.gateGeometry.map(g=>projectGate(g,project));
    const input = overlay(guide, gates, scene.camera.occlusion);
    const map = await sharp(data).resize(1600,1000,{fit:'fill'}).composite([{input}]).png().toBuffer();
    const apple = await sharp(map).resize(1536,960).jpeg({quality:92, chromaSubsampling:'4:4:4', mozjpeg:true}).toBuffer();
    const web = await sharp(map).resize(1280,800).webp({quality:88, effort:5}).toBuffer();
    const set = 'Sources/TurboMiette/Assets.xcassets/'+track.imageset+'.imageset/';
    await writeFile(file(set+'poster.jpg'), apple);
    await writeFile(file('web/public/art/'+track.id+'.webp'), web);
    track.sha256 = {apple:hash(apple),web:hash(web)};
    console.log(track.id,apple.length,web.length);
  }
}
await writeFile(manifestURL,JSON.stringify(manifest,null,2)+'\n');
