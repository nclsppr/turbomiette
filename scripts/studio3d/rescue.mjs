// Two enamel life rings. A 74 px centreline on the 256 px print matches the
// original 0.37 radius on a 1.28-unit plane. Keep the interior transparent.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const sharp = createRequire(import.meta.url)('sharp');
const out = join(process.env.TM_STUDIO_BUILD || '.build/studio3d', 'rescue');
await mkdir(out, {recursive:true});

const ink = '#071430', cream = '#fff8de';
for (const falling of [true,false]) {
  // Inward triangles and outward chevrons also read in monochrome.
  const color = falling ? '#ff5247' : '#06e8ea';
  const arrow = falling ? 'M-16 -112 H16 L0 -94 Z' : 'M-19 -102 L0 -119 L19 -102 V-92 L0 -103 L-19 -92 Z';
  const band = 'M-18 -71.77 A74 74 0 0 1 18 -71.77';
  const marks = Array.from({length:4}, (_,i)=>`
    <g transform="rotate(${i*90})">
      <path d="${band}" stroke-width="20" stroke="${ink}"/>
      <path d="M-15 -72.46 A74 74 0 0 1 15 -72.46" stroke-width="19" stroke="${cream}"/>
      <path d="M28 -72 A77 77 0 0 1 68 -36" stroke-width="4" stroke-linecap="round" stroke="#fff" stroke-opacity=".6"/>
      <path d="${arrow}" stroke="${ink}" stroke-width="11"/>
      <path d="${arrow}" stroke="${cream}" stroke-width="3" fill="${falling ? '#ffbb29' : color}"/>
    </g>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="-128 -128 256 256"
      fill="none" stroke-linejoin="round">
    <circle r="74" stroke="${ink}" stroke-width="34"/>
    <circle r="74" stroke="${cream}" stroke-width="24"/>
    <circle r="74" stroke="${color}" stroke-width="19"/>
    <circle r="67" stroke="${ink}" stroke-width="5" stroke-opacity=".27"/>
    ${marks}
  </svg>`;
  await sharp(Buffer.from(svg)).resize(256,256).png({palette:true,colours:96,dither:0})
    .toFile(join(out,falling ? 'Rescue-Fall.png' : 'Rescue-Return.png'));
}
