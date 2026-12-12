// Enamel route badges, authored nose-right in the gate's local driving frame.
// Apple and the browser use the same small RGBA textures, including the rim.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const sharp = createRequire(import.meta.url)('sharp');
const out = join(process.env.TM_STUDIO_BUILD || '/tmp/tm3d', 'gates');
await mkdir(out, {recursive:true});

// Keep both rings legible on a ~26 px badge. The 32 px undercoat leaves
// (32 - 11) / 2 = 10.5 px of navy outside the ivory stroke at source size.
const plate='M 32 18 H 172 Q 180 18 188 26 L 236 78 Q 244 87 236 96 L 188 148 Q 180 156 172 156 H 32 Q 10 156 20 140 L 47 92 Q 50 87 47 82 L 20 34 Q 10 18 32 18 Z';
const chevron = 'M 0 45 L 37 87 L 0 129';
const enamel = ['#fff035','#00dcec','#ff329b','#fff035'];
const checks=Array.from({length:15},(_,i)=>{
  const x=56+i%3*17, y=44+Math.floor(i/3)*17;
  return i%2 ? '' : `<path fill="#fff9e6" d="M${x} ${y}h17v17h-17Z"/>`;
}).join('');

for(const [i,color] of enamel.entries()) {
  const finish=i===3;
  const arrows=(finish?[126,173]:[53,110,167]).map(x=>`
    <g transform="translate(${x},0)" fill="none">
      <path d="${chevron}" stroke="#000720" stroke-width="33" transform="translate(0,4)"/>
      <path d="${chevron}" stroke="${color}" stroke-width="28"/>
      <path d="M 0 37 L 37 79" stroke="white" stroke-opacity=".48" stroke-width="8"/>
    </g>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="516" height="348" viewBox="0 0 258 174"
                  stroke-linecap="round" stroke-linejoin="round">
    <defs><linearGradient id="ink" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#23386a"/><stop offset=".5" stop-color="#0a1332"/><stop offset="1" stop-color="#061432"/>
    </linearGradient></defs>
    <path d="${plate}" fill="#061432" stroke="#061432" stroke-width="32"/>
    <path d="${plate}" fill="url(#ink)" stroke="#fff8de" stroke-width="11"/>
    ${finish?checks:''}${arrows}
  </svg>`;
  await sharp(Buffer.from(svg)).resize(258,174).png({palette:true,colours:112,dither:0,compressionLevel:9})
    .toFile(join(out,`GateApproach-${i+1}.png`));
}
