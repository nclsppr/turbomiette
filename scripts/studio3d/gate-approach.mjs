// Enamel route badges, authored nose-right in the gate's local driving frame.
// Apple and the browser use the same small RGBA textures, including the rim.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const sharp = createRequire(import.meta.url)('sharp');
const out = join(process.env.TM_STUDIO_BUILD || '/tmp/tm3d', 'gates');
await mkdir(out, {recursive:true});

const plate='M 24 16 H 174 Q 183 16 190 23 L 242 78 Q 250 87 242 96 L 190 151 Q 183 158 174 158 H 24 Q 8 158 16 144 L 48 92 Q 51 87 48 82 L 16 30 Q 8 16 24 16 Z';
const chevron = 'M 0 43 L 38 87 L 0 131';
const enamel = ['#fff035','#00dcec','#ff329b','#fff035'];
const checks=Array.from({length:18},(_,i)=>{
  const x=57+i%3*14, y=45+Math.floor(i/3)*14;
  return i%2 ? '' : `<path fill="#fff9e6" d="M${x} ${y}h14v14h-14Z"/>`;
}).join('');

for(const [i,color] of enamel.entries()) {
  const finish=i===3;
  const arrows=(finish?[116,171]:[49,109,169]).map(x=>`
    <g transform="translate(${x},0)" fill="none">
      <path d="${chevron}" stroke="#000720" stroke-width="35" transform="translate(0,4)"/>
      <path d="${chevron}" stroke="${color}" stroke-width="27"/>
      <path d="M 0 36 L 38 80" stroke="white" stroke-opacity=".55" stroke-width="6"/>
    </g>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="516" height="348" viewBox="0 0 258 174"
                  stroke-linecap="round" stroke-linejoin="round">
    <defs><linearGradient id="ink" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#2c4579"/><stop offset=".5" stop-color="#101d45"/><stop offset="1" stop-color="#071430"/>
    </linearGradient></defs>
    <path d="${plate}" fill="#071430" stroke="#071430" stroke-width="19"/>
    <path d="${plate}" fill="url(#ink)" stroke="#fff8de" stroke-width="9"/>
    ${finish?checks:''}${arrows}
  </svg>`;
  await sharp(Buffer.from(svg)).resize(258,174).png({palette:true,colours:128,dither:0})
    .toFile(join(out,`GateApproach-${i+1}.png`));
}
