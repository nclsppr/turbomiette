import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createEngine} from '../src/engine.js';
import {tr} from '../src/i18n.js';
import messages from '../../Sources/TurboMiette/Translations.json' with {type:'json'};

const root = fileURLToPath(new URL('../../',import.meta.url));
const app = join(root,'Sources/TurboMiette');
const dictionary = {...messages.exact,...messages.phrases};
assert.equal(Object.keys(dictionary).length,Object.keys(messages.exact).length+Object.keys(messages.phrases).length);
const lines = Object.entries(dictionary);
for (const [source,english] of lines) {
  assert.ok(source && english.trim(),source);
  assert.equal(tr(source),source,'French by default');
  assert.equal(tr(source,'en'),english,source);
}

// Test the actual content passed from the shared Swift engine to the browser.
const {catalog} = await createEngine(await readFile(join(root,'web/public/runtime/race.wasm')));
const required = new Set(Object.values(catalog.artworkDescriptions));
for (const item of [...catalog.tracks, ...catalog.drivers, ...catalog.grandPrix,
  ...catalog.grandPrix.flatMap(c=>c.objectives), catalog.season, ...catalog.season.stages]) {
  for (const key of ['name','vehicleName','title','subtitle','quote','bio','brief']) {
    if (item[key]) required.add(item[key]);
  }
}
const html = await readFile(join(root,'web/index.html'),'utf8');
for (const match of html.matchAll(/>([^<>\n]+)<|(?:aria-label|alt|placeholder|title)="([^"]+)"/g)) {
  const value = (match[1]??match[2]).trim();
  if (/\p{L}/u.test(value)) required.add(value);
}
for (const file of (await readdir(app)).filter(x=>x.endsWith('.swift'))) {
  const source = await readFile(join(app,file),'utf8');
  for (const match of source.matchAll(/\bL\(("(?:\\n|[^"\\\n])*")\)/g)) required.add(JSON.parse(match[1]));
}
const known = new Set([...Object.keys(dictionary), ...Object.keys(dictionary).map(s=>s.toUpperCase())]);
assert.deepEqual([...required].filter(t=>!known.has(t)),[],'Missing English text');

const examples = [
  ['La Bricabrac · Pampy · Vitesse 52 sur 100 · Tenue 96 sur 100',
    'La Bricabrac · Pampy · Speed 52 out of 100 · Grip 96 out of 100'],
  ['J2 · DÉRAPAGE · TURBO +13 %','P2 · DRIFT · TURBO +13 %'],
  ['DÉRAPAGE · TURBO moins de 1 %','DRIFT · TURBO less than 1 %'],
  ['Trois quarts avant droit · 0°','Front right three-quarter view · 0°'],
  ['Profil droit · 45°','Right side · 45°'],
  ['Mini-carte · Porte 3','Minimap · Gate 3'],['Mini-carte · Arrivée','Minimap · Finish'],
  ['Mini-carte · Porte 2 · Reviens','Minimap · Gate 2 · Go back'],
  ['Mini-carte · Porte 2 · Traverse','Minimap · Gate 2 · Cross'],
  ['Mini-carte · Chute !','Minimap · Falling!'],
  ['Mini-carte · Retour en piste','Minimap · Back on track'],
  ['J1 · Tartines en cavale · Tour 2/3','P1 · Toast on the Run · Lap 2/3'],
  ['Porte 2 oubliée','Gate 2 missed'],
  ['Chapitre 1 · Le minuteur de Rita · 2 objectifs sur 3','Chapter 1 · Rita’s Timer · 2 goals out of 3'],
  ['J2 · Choisis tes commandes','P2 · Select your controls'],
  ['M · N. Chaque manette rejoint à son tour avec Options ou Menu.',
    'M · N. Each controller joins in turn with Options or Menu.'],
  ['Porte 1 · Reviens','Gate 1 · Go back'],['Porte 2 · Traverse','Gate 2 · Cross'],
  ['PORTE 3 · REVIENS','GATE 3 · GO BACK'],['J2 · Retour en piste','P2 · Back on track'],
  ['1ᵉʳ','1st'],['2ᵉ','2nd'],['3ᵉ','3rd'],['4ᵉ','4th'],
  ['Meilleur tour · T2 en 0:34.112','Best lap · L2 in 0:34.112'],
  ['★ 0/3   ·   Lola · Tout droit, turbo maintenant !','★ 0/3   ·   Lola · Straight ahead, turbo now!'],
  ['3 TOURS · PORTES 1 → 2 → 3','3 LAPS · GATES 1 → 2 → 3'],
  ['Saison 2/3 · Étoile polaire','Season 2/3 · North Star'],
  ['Succès · Première spéciale · Champion de saison','Achievements · First special stage · Season champion'],
  ['Tournesol42 · Bob Myrtille · 0:28.211','Tournesol42 · Bob Myrtille · 0:28.211'],
];
for (const [source,english] of examples) assert.equal(tr(source,'en'),english,source);
console.log(lines.length+' translations checked, '+required.size+' labels and '+examples.length+' dynamic examples');

if (process.argv.includes('--swift')) {
  const temp = await mkdtemp(join(tmpdir(),'turbo-catalog-'));
  const check = join(temp,'check');
  try {
    execFileSync(process.env.SWIFTC || 'swiftc',[
      '-D','CHECK_TRANSLATIONS','-module-cache-path',join(temp,'cache'),'-parse-as-library',
      join(app,'Localization.swift'),join(root,'scripts/check-translations.swift'),'-o',check
    ],{stdio:'inherit'});
    const examplesFile = join(temp,'fixtures.json');
    await writeFile(examplesFile,JSON.stringify([...lines,...examples]));
    execFileSync(check,[join(app,'Translations.json'),examplesFile],{stdio:'inherit'});
  } finally { await rm(temp,{recursive:true,force:true}); }
}
