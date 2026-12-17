// Inspect the real Three.js scene. Requires web/node_modules and a built race.wasm.
// node scripts/studio3d/inspect.mjs [--before] [view names, e.g. lola virage]
// STUDIO_WIDTH=800 for proofs. Full frames go to /tmp/tm3d/views/{before,after}/.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const web = fileURLToPath(new URL('../../web/',import.meta.url));
const require = createRequire(web+'package.json');
const { chromium } = require('playwright');
const { createServer } = require('vite');
const {values:{before,check},positionals} = parseArgs({options:{before:{type:'boolean'},check:{type:'boolean'}},allowPositionals:true});
// Exercise the same hook as the Vite transform without needing a GPU or a browser.
if (check) {
  const file = web+'src/scene.js';
  const code = instrument(readFileSync(file,'utf8'), file);
  if (!code?.includes('return { T, renderer, ...current };')) throw Error('Inspection hook missing');
  console.log('Studio inspection camera hook verified');
  process.exit(0);
}
const width = Number(process.env.STUDIO_WIDTH || 1600), height = Math.round(width/1.6);
const folder = (process.env.TM_STUDIO_BUILD || '/tmp/tm3d')+'/views/'+(before?'before':'after');
const room = 'unicorn-bedroom', garden = 'christmas-garden';
// Eye and target use the same metre / game unit conversion as scene.js. A span selects orthographic.
const views = {
  siesteDeBob: {driver:'bob',eye:[.51,.298,.138],target:[.012,.232,.051],fov:10},
  raccourciDePrune: {driver:'prune',eye:[.48,.342,.147],target:[.005,.221,.052],fov:10},
  majordomeDuBaron: {driver:'baron',eye:[.46,.329,.152],target:[.004,.228,.051],fov:10},
  bulleExpress: {driver:'bob',eye:[.76,.387,.274],target:[-.031,.262,.002],fov:16},
  paniqueRS: {driver:'prune',eye:[.74,.396,.276],target:[-.048,.256,.002],fov:16},
  motteGT: {driver:'baron',eye:[.76,.389,.277],target:[-.047,.264,.002],fov:16},
  grilleEnvol: {track:'garage-workshop',walls:true,eye:[23.10,.48,-8.42],target:[0,3.35,-9.21],fov:49},
  cielDuGarage: {track:'garage-workshop',walls:true,eye:[15.65,6.46,-7.88],target:[.29,7.28,-9.23],fov:36},
  avionDuJour: {track:'garage-workshop',walls:true,eye:[6.82,7.22,-5.36],target:[.36,7.36,-5.36],fov:35},
  fuseeDuSoir: {track:'garage-workshop',walls:true,eye:[6.82,7.22,-13.04],target:[.36,7.36,-13.04],fov:35},
  reliefDuCiel: {track:'garage-workshop',walls:true,eye:[3.72,7.81,-8.49],target:[.34,7.35,-5.44],fov:35},
  pistePolaire: {track:garden,eye:[23.1,.47,-12.2],target:[25,1,3.56],fov:45},
  lanterneDuSud: {track:garden,eye:[22.91,1.29,-3.52],target:[19.68,1.8,3.78],fov:37},
  lugeRouge: {track:garden,eye:[23.07,2.95,-.88],target:[19.68,2.16,3.79],fov:45},
  petitManchot: {track:garden,eye:[20.81,2.98,.89],target:[19.64,2.79,3.76],fov:41},
  patinsEnBois: {track:garden,eye:[16.45,1.63,1.1],target:[19.68,1.19,3.7],fov:30},
  porteDesReves: {track:room,walls:true,eye:[19.2,11.8,-5.2],target:[27.04,11.8,-5.84],fov:46},
  nuitDePampy: {track:room,walls:true,eye:[22.37,11.67,-4.48],target:[27,11.92,-5.84],fov:53},
  arcEnCiel: {track:room,walls:true,eye:[15.7,7.45,-17.2],target:[27.2,7.45,-17.2],fov:50},
  envolDuLit: {track:room,walls:true,eye:[5.5,4.31,-13.55],target:[27.2,8.7,-12.9],fov:44},
  petitsPas: {track:room,walls:true,eye:[20.95,2.31,-7.04],target:[27.12,4.1,-5.84],fov:47},
  gare: {track:room,eye:[6,12.7,-27.36],target:[5.33,12.36,-29.75],fov:34},
  depuisLeQuai: {track:room,eye:[4.26,11.97,-27.61],target:[5.69,12.1,-29.86],fov:33},
  viaducRouge: {track:room,eye:[22.23,9.7,-26.07],target:[22.89,9.61,-30.07],fov:32},
  sonnerie: {track:room,eye:[5.25,12.1,-27.91],target:[6.94,12.44,-29.96],fov:42},
  panorama: {track:room,eye:[20.6,12.38,-18.54],target:[21.5,12.2,-30.18],fov:47},
  cheminDeFer: {track:room,eye:[19.64,10.71,-23.8],target:[21.5,9.92,-30.1],fov:41},
  ballonCiel: {track:room,eye:[23.78,14.1,-25.69],target:[23.23,14.43,-30.18],fov:43},
  matin: {track:room,eye:[17.75,14.34,-25.52],target:[19.87,14.53,-30.08],fov:43},
  arrierePlan: {track:room,eye:[16.2,6.45,-13.7],target:[20,10.33,-26.52],fov:57},
  depuisLeLit: {track:room,eye:[7.7,4.72,-14.4],target:[7.05,9.4,-29.55],fov:49},
  etagere: {track:room,eye:[5.77,13.49,-21.94],target:[5.25,12.21,-30.05],fov:35},
  contes: {track:room,eye:[3.58,12.87,-26.62],target:[3.72,12.5,-29.87],fov:38},
  bonneEtoile: {track:room,eye:[7.73,12.88,-26.92],target:[7,12.28,-30.05],fov:42},
  couchant: {track:room,eye:[13.3,15.98,-4.81],target:[13.8,9,-30.14],fov:42},
  faon: {track:garden,eye:[7.86,6.47,-20.1],target:[8.24,5.8,-23.7],fov:42},
  boisDuFaon: {track:garden,eye:[10.76,6.95,-20.8],target:[8.24,5.65,-23.61],fov:43},
  grelot: {track:garden,eye:[6.22,4.23,-20.88],target:[8.24,5.57,-23.66],fov:40},
  belvedere: {track:garden,eye:[3.88,2.31,-15.3],target:[8.24,5.28,-23.66],fov:36},
  refuge: {track:garden,eye:[14.7,9,-7],target:[7.84,5.55,-24.5],fov:36},
  facade: {track:garden,eye:[7.84,6.3,-14],target:[7.84,5.02,-24.55],fov:43},
  volets: {track:garden,eye:[10.32,5.95,-20.87],target:[11.25,5.01,-24.79],fov:39},
  barriere: {track:garden,eye:[18.5,1.7,-16.1],target:[14,3.46,-23.45],fov:37},
  bassin: {track:garden,eye:[27,8,-10.24],target:[34,.31,-10.24],fov:44},
  luge: {track:garden,eye:[33.65,1.54,-8.55],target:[37.41,.87,-9.32],fov:43},
  nounours: {track:garden,eye:[34.94,1.7,-10.21],target:[37.26,1.39,-9.19],fov:36},
  cacao: {track:garden,eye:[35.68,1.45,-8.89],target:[37.04,.81,-9.26],fov:30},
  patinette: {track:garden,eye:[36.28,.55,-6.78],target:[37.57,.08,-8.82],fov:32},
  pompon: {track:garden,eye:[36.14,2.76,-8.25],target:[37.42,1.64,-9.25],fov:34},
  banquise: {track:garden,eye:[29.7,3.5,-6.4],target:[34.38,.97,-9.99],fov:33},
  chaton: {track:garden,eye:[11.69,5.31,-22.35],target:[11.49,5.08,-24.80],fov:32},
  velours: {track:garden,eye:[3.12,5.38,-21.4],target:[4.46,5.07,-24.68],fov:33},
  noeud: {track:garden,eye:[8.44,3.36,-20.85],target:[8.24,2.62,-23.03],fov:43},
  epicea: {track:garden,eye:[20.32,3.65,-20.3],target:[21.42,2.69,-23.26],fov:41},
  lucarne: {track:garden,eye:[0,6.1,-16.8],target:[5.67,4.95,-24.62],fov:37},
  palissade: {track:garden,eye:[19,6.5,-11.1],target:[14,3.23,-23.7],fov:36},
  echarpeBleue: {track:garden,eye:[33.9,1.02,-11.6],target:[37.56,.78,-9.45],fov:36},
  bottine: {track:garden,eye:[28.86,.86,-18.76],target:[31.37,.69,-20.07],fov:38},
  moufles: {track:garden,eye:[30.23,1.88,-17.65],target:[31.86,-.11,-17.93],fov:31},
  flocons: {track:garden,eye:[30.93,1.92,-17.92],target:[31.75,.01,-17.92],fov:33},
  bonnetNeige: {track:garden,eye:[30.93,1.15,-18.81],target:[31.65,.05,-18.40],fov:34},
  etoileDuPatin: {track:garden,eye:[29.2,1.12,-20.82],target:[31.12,.81,-20.69],fov:37},
  revers: {track:garden,eye:[30.38,.98,-17.89],target:[31.57,-.12,-18.39],fov:26},
  tricot: {track:garden,eye:[33.29,1.19,-17.35],target:[32.37,-.16,-17.79],fov:37},
  paire: {track:garden,eye:[28.67,1.95,-17.25],target:[31.92,.76,-19.92],fov:29},
  terrier: {track:garden,eye:[30.6,2.75,-17.72],target:[32.08,2.07,-20.32],fov:35},
  vanille: {track:garden,eye:[30.86,2.37,-18.86],target:[31.5,2.17,-20.52],fov:41},
  caramel: {track:garden,eye:[31.62,2.4,-18.48],target:[32.71,2.14,-20.08],fov:39},
  rateau: {track:'sandbox-square',eye:[17.95,1.23,-4.3],target:[16.91,.16,-6.73],fov:38},
  tortue: {track:'sandbox-square',eye:[14.76,.7,-6.09],target:[15.78,.14,-6.72],fov:39},
  carapace: {track:'sandbox-square',eye:[15.97,1.46,-6.25],target:[15.98,.14,-6.72],fov:39},
  nage: {track:'sandbox-square',eye:[15.02,.32,-7.05],target:[15.66,.15,-6.72],fov:43},
  duManche: {track:'sandbox-square',eye:[16.41,1.68,-3.62],target:[16.96,.14,-6.72],fov:37},
  noisette:{track:'forest-picnic',eye:[11.5,2.02,-7.52],target:[13.23,2.52,-9.96],fov:36},
  ecureuil:{track:'forest-picnic',eye:[12.08,3.51,-8.09],target:[13.20,2.52,-10.08],fov:38},
  panache:{track:'forest-picnic',eye:[10.63,3.06,-11.32],target:[13.04,2.49,-10.54],fov:37},
  bouchon:{track:'forest-picnic',eye:[13.38,2.44,-7.18],target:[13.27,2.26,-9.8],fov:34},
  gourmand:{track:'forest-picnic',eye:[9.9,.53,-5.06],target:[14.12,1.9,-10.8],fov:38},
  recolte:{track:'forest-picnic',eye:[13.32,6.44,-7.2],target:[14.36,1.91,-10.64],fov:42},
  coccinelle:{track:'forest-picnic',eye:[20.94,1.86,-10.65],target:[22.24,1.19,-11.2],fov:31},
  logis:{track:'forest-picnic',eye:[19.70,1.04,-9.65],target:[22.24,.76,-11.2],fov:38},
  heurtoir:{track:'forest-picnic',eye:[20.45,.57,-10.14],target:[22.24,.36,-11.2],fov:26},
  lucarne:{track:'forest-picnic',eye:[6.62,.92,-9.70],target:[8.24,.55,-11.44],fov:33},
  maisonnette:{track:'forest-picnic',eye:[5.26,1.12,-10.96],target:[8.24,.74,-11.44],fov:39},
  gardienne:{track:'forest-picnic',eye:[5.32,.38,-12.2],target:[8.24,.79,-11.44],fov:37},
  antennes:{track:'forest-picnic',eye:[6.92,1.46,-11.93],target:[8.24,1.26,-11.44],fov:30},
  cone:{track:'forest-picnic',eye:[5.96,.86,-12.86],target:[8.24,.77,-11.44],fov:44},
  elytres:{track:'forest-picnic',eye:[8.66,2.56,-12.17],target:[8.24,1.23,-11.44],fov:30},
  feuillage:{track:'forest-picnic',eye:[7.04,2.2,-9.1],target:[8.24,.67,-11.44],fov:44},
  noisettes:{track:'forest-picnic',eye:[19.7,2.35,-10.43],target:[22.24,.71,-11.21],fov:39},
  mesange: {track:'forest-picnic',eye:[17.63,3.41,-13.86],target:[16.04,2.36,-11.91],fov:33},
  cueillette: {track:'forest-picnic',eye:[16.58,2.72,-14.15],target:[16.04,2.35,-12.02],fov:37},
  plumage: {track:'forest-picnic',eye:[17.41,3.73,-11.45],target:[15.87,2.29,-11.7],fov:36},
  panierRetour: {track:'forest-picnic',eye:[16.23,4.83,-17.54],target:[14.58,1.8,-10.82],fov:33},
  sousAnse: {track:'forest-picnic',eye:[13.87,3.74,-13.37],target:[15.91,2.32,-11.9],fov:38},
  auPiedDuPanier: {track:'forest-picnic',eye:[18.4,.67,-14.12],target:[15.67,1.63,-11.88],fov:50},
  pommeRouge: {track:'forest-picnic',eye:[11.72,3.24,-11.83],target:[13.46,1.88,-11.04],fov:34},
  croute: {track:'forest-picnic',eye:[15.93,4.39,-11.74],target:[14.67,1.87,-10.85],fov:37},
  nappeSousBois: {track:'forest-picnic',eye:[17,.49,-8],target:[4,4,-28],fov:54},
  bosquetSquare: {track:'sandbox-square',eye:[7,.44,-4],target:[4.2,5,-25],fov:49},
  cerises: {track:'sandbox-square',eye:[13.5,3,-18.2],target:[19.2,7.5,-26.7],fov:44},
  printemps: {track:'sandbox-square',eye:[6,.51,-13.1],target:[-10,4.8,-13],fov:53},
  moulinDuNord: {track:'sandbox-square',horizon:true,eye:[1.34,3.86,-18.28],target:[-2.13,2.92,-20.97],fov:39},
  moulinDuSud: {track:'sandbox-square',horizon:true,eye:[24.3,3.15,-.86],target:[27.16,2.16,1.46],fov:39},
  ventDuSquare: {track:'sandbox-square',horizon:true,eye:[3.76,.48,-15.32],target:[-2.13,2.54,-20.97],fov:48},
  ventDuSeau: {track:'sandbox-square',horizon:true,eye:[20.91,.54,-3.94],target:[27.16,1.96,1.46],fov:43},
  ailesDePapier: {track:'sandbox-square',horizon:true,eye:[-1.95,3.87,-17.38],target:[-2.13,2.94,-20.97],fov:43},
  clairiere: {track:'forest-picnic',eye:[19,1.1,-7],target:[18,6,-31],fov:46},
  boutonDor: {track:'forest-picnic',eye:[5.95,2.07,-20.85],target:[6.21,1.32,-22.52],fov:43},
  roseDesBois: {track:'forest-picnic',eye:[29.48,3.12,-13.15],target:[31.13,1.72,-13.39],fov:39},
  finDeBal: {track:'forest-picnic',eye:[1.18,2.87,-11.56],target:[-1.23,1.45,-11.21],fov:44},
  pervenches: {track:'forest-picnic',eye:[24.87,2.36,-21.46],target:[24.86,1.38,-23.21],fov:39},
  rondeFleurie: {track:'forest-picnic',eye:[26.4,.54,-16.8],target:[24.95,1.1,-22.98],fov:39},
  parterre: {track:'forest-picnic',eye:[25.79,3.61,-1.74],target:[24.52,1.23,1.23],fov:37},
  ruban: {track:'forest-picnic', eye:[14.3,.43,-5.66], target:[14.4,1.32,-10.8], fov:37},
  eclatDuNoeud: {track:'forest-picnic',eye:[14.62,1.47,-8.31],target:[14.4,1.21,-9.39],fov:30},
  anseFleurie: {track:'forest-picnic',eye:[15.84,4.56,-10.66],target:[14.4,3.46,-10.8],fov:36},
  anseBois: {track:'forest-picnic',eye:[16.64,3.42,-10.24],target:[14.4,3.19,-10.8],fov:30},
  attachePanier: {track:'forest-picnic',eye:[14.18,1.91,-13.56],target:[14.4,1.44,-12.16],fov:39},
  rubansGourmands: {track:'forest-picnic',eye:[14.28,1.02,-7.23],target:[14.4,1.06,-9.4],fov:34},
  surLePanier: {track:'forest-picnic',eye:[17.36,6.24,-9.45],target:[14.4,2.91,-10.62],fov:41},
  broderie: {track:'forest-picnic', eye:[14.38,.54,-15.9], target:[14.4,1.28,-10.8], fov:39},
  monarque: {track:'forest-picnic', eye:[16.63,3.84,-8.51], target:[15.86,3.35,-10.38], fov:32},
  envolDuPanier: {track:'forest-picnic', eye:[17.78,1.38,-7.31], target:[15.68,2.86,-10.37], fov:32},
  reversAiles: {track:'forest-picnic', eye:[14.81,4.05,-11.75], target:[15.86,3.35,-10.38], fov:33},
  nomade: {track:'forest-picnic', eye:[18.43,4.62,-8.4], target:[15.69,2.38,-10.44], fov:29},
  couronne: {track:'forest-picnic', eye:[8.48,.66,-10.55], target:[12.95,1.11,-10.8], fov:32},
  souci: {track:'forest-picnic', eye:[20,.58,-10.26], target:[15.2,1.22,-10.8], fov:38},
  vichy: {track:'forest-picnic', eye:[13,7.3,-9.7], target:[14.4,1.72,-10.8], fov:43},
  renardeau:{track:'christmas-garden',eye:[11.68,.81,-8.2],target:[10.78,.8,-10.12],fov:36},
  bonnet:{track:'christmas-garden',eye:[5.76,.65,-8.02],target:[5.46,.45,-9.2],fov:39},
  lutin:{track:'christmas-garden',eye:[14.37,3.04,-7.5],target:[11.52,1.02,-11.12],fov:33},
  floconBleu:{track:'christmas-garden',eye:[7.72,3.78,-8.38],target:[5.92,.63,-10.08],fov:35},
  houx:{track:'christmas-garden',eye:[13.15,3.5,-9.51],target:[12.06,1.73,-10.68],fov:32},
  frimas:{track:'christmas-garden',eye:[13.24,1.46,-6.65],target:[11.52,1.0,-11.12],fov:30},
  mousse:{track:'sandbox-square',eye:[5.25,.37,-10.37],target:[11.6,1.22,-10.4],fov:31},
  crabe:{track:'sandbox-square',eye:[16.81,.4,-10],target:[11.6,1.18,-10.4],fov:32},
  baleine:{track:'sandbox-square',eye:[6.2,1.02,-10.55],target:[11.6,1.24,-10.4],fov:32},
  amer:{track:'sandbox-square',eye:[11.3,.38,-14.24],target:[11.6,.97,-10.4],fov:42},
  voilier:{track:'sandbox-square',eye:[12.45,.37,-5.64],target:[11.6,1.02,-10.4],fov:39},
  grandVoile: {track:'sandbox-square',eye:[11.63,1.32,-7.04],target:[11.6,1.073,-9.49],fov:32},
  tribord: {track:'sandbox-square',eye:[13.59,.58,-7.61],target:[11.6,1.17,-9.43],fov:39},
  autreBord: {track:'sandbox-square',eye:[10.78,.91,-13.97],target:[11.6,1.085,-11.36],fov:37},
  petitPort: {track:'sandbox-square',eye:[12.98,2.57,-4.1],target:[11.53,1.46,-10.22],fov:34},
  bateauPapier: {track:'sandbox-square',eye:[11.41,3.99,-14.16],target:[11.6,2.14,-10.8],fov:34},
  origami: {track:'sandbox-square',eye:[13.17,4.26,-12.23],target:[11.58,2.17,-10.72],fov:41},
  flamme: {track:'sandbox-square',eye:[12.42,2.66,-12.84],target:[11.43,2.36,-10.8],fov:21},
  plage:{track:'sandbox-square',eye:[17.23,3.11,-4.95],target:[11.6,1.31,-10.4],fov:28},
  chateau:{track:'sandbox-square',eye:[7.48,.52,-9.85],target:[7.04,.54,-11.92],fov:38},
  cour:{track:'sandbox-square',eye:[8.18,1.32,-10.05],target:[7.04,.47,-11.92],fov:38},
  dos:{track:'breakfast',eye:[4.48,.29,-1.7],target:[4.48,.13,4.55],fov:42},
  chaise:{track:'breakfast',eye:[.14,2.15,-7.65],target:[4.48,-1.49,-11.75],fov:47},
  dossier:{track:'breakfast',eye:[4.3,.29,-7.5],target:[4.48,.13,-13.3],fov:44},
  placard:{track:'breakfast',eye:[12.36,.27,-7.25],target:[9.8,3.2,-21],fov:45},
  plan:{track:'breakfast',eye:[9.84,8.47,-6.25],target:[9.8,2.65,-22],fov:59},
  frigo:{track:'breakfast',eye:[1.2,.26,-8.0],target:[-5.95,2.6,-21],fov:56},
  roue:{track:'garage-workshop',eye:[24.0,.29,-21.85],target:[29.52,2.44,-24.8],fov:52},
  pneu:{track:'garage-workshop',eye:[27.2,.28,-21.48],target:[29.52,1.33,-24.8],fov:53},

  fenetre:{track:'breakfast',eye:[4.25,8.68,-13.9],target:[2,8.8,-24.3],fov:42},
  jardin:{track:'breakfast',eye:[.6,2.9,-5.9],target:[1.8,7.38,-23.6],fov:45},
  cuivre:{track:'breakfast',eye:[12.1,5.31,-15.22],target:[13.2,5.05,-24.45],fov:44},
  magnet:{track:'breakfast',eye:[-2,3,-12.4],target:[-6.01,3.41,-20.36],fov:47},
  four:{track:'breakfast',eye:[16.4,1.2,-13.75],target:[12.23,-.83,-20.65],fov:49},
  profil:{track:'garage-workshop',eye:[22,3.67,-29.9],target:[29.52,3.15,-31.86],fov:46},
  lola: {driver:'lola', eye:[.92,.56,-1.15], target:[0,.168,0], fov:23.5},
  papi: {driver:'papi', eye:[1.15,.49,-.95], target:[0,.15,0], fov:22.3},
  virage: {track:garden, eye:[30,19,4.5], target:[18.9,4.7,-12.1], fov:31.7},
  glace: {track:garden, eye:[26,3,-17], target:[22.9,0,-13.6], fov:40},
  verglas: {track:garden, eye:[23.12,1.17,-14.31], target:[23.12,0,-14.32], fov:86},
  auRasDuGivre: {track:garden, eye:[25.56,.78,-13.45], target:[23.56,0,-14.32], fov:32},
  virageDuSapin: {track:garden, eye:[24.98,1.92,-10.93], target:[23.49,.18,-14.47], fov:38},
  sousLesBranches: {track:garden, eye:[21.82,1.05,-16.37], target:[23,.03,-14.5], fov:39},
  licorne: {track:room, eye:[15,4.1,-3.3], target:[10.5,1.16,-6.95], fov:30},
  reveAile: {track:room,eye:[12.64,2.12,-2.47],target:[10.46,1.07,-6.93],fov:33.5},
  coeurDeFeutre: {track:room,eye:[10.13,1.31,-4.31],target:[10.2,1.02,-6.57],fov:33},
  surLaCouette: {track:room,eye:[8.95,6.35,-20.31],target:[6.85,5.02,-24.16],fov:33},
  auGalop: {track:room,eye:[12.32,2.71,-11.21],target:[10.35,1.13,-6.94],fov:32},
  lesDeuxAiles: {track:room,eye:[5.15,9.25,-24.29],target:[6.69,5.27,-24.1],fov:39},
  lit: {track:room, eye:[11.5,7.2,-19.8], target:[6.9,5.1,-24.16], fov:27},
  ensemble: {track:garden, eye:[7,63.4,37.5], target:[14,0,-11.3], span:34.2},
  chambre: {track:room, eye:[23,55,50], target:[13.6,9.6,-15.2], span:62.6},
  malia: {driver:'malia', eye:[1.28,.59,-.76], target:[0,.168,0], fov:24},
  gigi: {driver:'gigi', eye:[1.32,.56,-.63], target:[0,.158,0], fov:22.8},
  rita: {driver:'rita', eye:[.92,.56,-1.15], target:[0,.168,0], fov:23.5},
  bob: {driver:'bob', eye:[1.32,.52,-.72], target:[0,.158,0], fov:22.8},
  baron: {driver:'baron', eye:[1.32,.52,-.72], target:[0,.161,0], fov:22.8},
  prune: {driver:'prune', eye:[1.32,.52,-.72], target:[0,.161,0], fov:22.8},
  cadeaux: {track:garden, eye:[10.4,5.6,-2.3], target:[9,.94,-10.7], fov:37},
  pelucheRenard: {track:garden,eye:[10.6,2.93,-9.01],target:[10.73,1.91,-10.56],fov:34},
  pelucheManchot: {track:garden,eye:[5.47,1.88,-8.45],target:[5.42,1.20,-9.56],fov:33},
  pomme: {track:'forest-picnic', eye:[24.6,2.4,-8.7], target:[22.24,.62,-11.2], fov:33},
  picnic: {track:'forest-picnic', eye:[19,5.6,-4.9], target:[14.4,1.58,-10.8], fov:34},
  sandbox: {track:'sandbox-square', eye:[15.7,7.3,4.5], target:[12.9,1.1,-9.4], fov:35.5},
  lanterne: {track:garden,eye:[30.72,2.18,-8.64],target:[34.856,1.03,-5.384],fov:37},
  etoileAmbre: {track:garden,eye:[32.91,1.22,-6.76],target:[34.856,0.71,-5.384],fov:32},
  neigeLanternon: {track:garden,eye:[32.98,3.85,-5.94],target:[34.856,1.61,-5.384],fov:37},
  lumignon: {track:garden,eye:[31.8,0.48,-3.72],target:[34.856,0.86,-5.384],fov:40},
  bordDeGlace: {track:garden,eye:[29.92,1.18,-13.3],target:[33.78,0.41,-7.84],fov:31},
  miroirGivre: {track:garden,eye:[31.8,15.25,-10.24],target:[32.96,-0.43,-10.24],fov:34},
  carpes: {track:garden,eye:[29.01,6.05,-7.44],target:[32.36,-0.439,-7.04],fov:30},
  ballet: {track:garden,eye:[29.04,7.64,-13.21],target:[33.58,-0.33,-13.65],fov:30},
  feuxDeGlace: {track:garden,eye:[24,4.13,-13.23],target:[32.96,0.37,-9.62],fov:43},
  sousLaGlace: {track:garden,eye:[33.15,8.1,-3.9],target:[32.96,-0.45,-9.85],fov:42},
  valsePolaire: {track:garden,eye:[27.63,2.06,-6.28],target:[33.41,0.66,-8.54],fov:34},
  dernierVirage: {track:garden,eye:[24.4,0.62,-5.67],target:[34.52,0.75,-6.33],fov:20},
  anseGivree: {track:garden,eye:[33.96,3.36,-8.61],target:[34.856,1.84,-5.384],fov:30},
  phareDeNeige: {track:garden,eye:[24.5,0.76,-10.75],target:[33.56,0.69,-8.94],fov:38},
  ronde: {track:garden,eye:[24.5,3.6,-10.14],target:[32.96,.84,-10.24],fov:23},
  pirouette: {track:garden,eye:[28.4,3.42,-6.38],target:[32.96,.47,-10.24],fov:34},
  rive: {track:garden,eye:[22,.55,-13.9],target:[32.96,.52,-10.24],fov:43},
  patinage: {track:garden,eye:[27.75,1.72,-11.62],target:[32.96,.78,-10.24],fov:35},
  patineurs: {track:garden,eye:[29.12,1.16,-10.25],target:[32.96,.79,-10.24],fov:43},
  berges: {track:garden,eye:[26,11.8,-10.3],target:[32.96,0,-10.24],fov:51},
  etang: {track:garden, eye:[49,11,-8.25], target:[32.96,-.45,-11.55], fov:37.8},
  patins: {track:garden, eye:[29.3,4.2,-12.44], target:[31.92,.65,-19.24], fov:36},
  meringueCitron: {track:'breakfast',eye:[5.55,.54,-2.36],target:[4.864,.185,-3.128],fov:24},
  meringueVanille: {track:'breakfast',eye:[16.75,.52,-3.19],target:[16.408,.185,-4.096],fov:24},
  croissant: {track:'breakfast', eye:[7.2,3.35,-.3], target:[5.04,.256,-3.68], fov:29},
  tartine: {track:'breakfast', eye:[18,3.35,-.86], target:[15.84,.216,-4.24], fov:29},
  abeilleSucre: {track:'breakfast',eye:[15.63,.47,-3.24],target:[15.296,.14,-4],fov:27},
  abeilleMiel: {track:'breakfast',walls:true,eye:[25.6,6.23,-1.65],target:[27.95,5.71,-2.39],fov:30},
  cuisineRuche: {track:'breakfast',walls:true,eye:[24.2,6.35,-3.06],target:[27.81,4.94,-2.39],fov:47},
  garage: {track:'garage-workshop', eye:[24.9,12.38,-21.5], target:[21.72,8.90,-32.9], fov:30},
  cafe: {track:'breakfast',eye:[14.95,2.52,-3.65],target:[14.13,.53,-5.11],fov:28},
  the: {track:'breakfast',eye:[8.73,3.54,-1.47],target:[8.11,.26,-4.32],fov:34},
  beurre: {track:'breakfast',eye:[1.71,1.58,-2.14],target:[3.05,.17,-3.6],fov:23},
  alpage: {track:'breakfast',eye:[4.31,1.92,-3.18],target:[3.12,.17,-3.60],fov:26},
  chaletBeurre: {track:'breakfast',eye:[4.03,1.27,-3.51],target:[3.24,.239,-3.621],fov:19},
  pliage: {track:'breakfast',eye:[4.28,.54,-3.22],target:[3.27,.151,-3.64],fov:31},
  paquerettes: {track:'breakfast',eye:[2.75,.77,-2.36],target:[3.04,.17,-3.6],fov:31},
  sourires: {track:'breakfast',eye:[8.92,.38,-4.17],target:[9.12,.087,-4.90],fov:31},
  clinOeil: {track:'breakfast',eye:[9.30,.246,-4.52],target:[9.28,.077,-5.04],fov:27},
  malice: {track:'breakfast',eye:[8.84,.276,-4.38],target:[8.96,.071,-4.8],fov:30},
  outillage: {track:'garage-workshop',eye:[11.4,8,-9.6],target:[15.6,1.14,-22.3],fov:32},
  velo: {track:'garage-workshop',eye:[20.96,5.28,-12.8],target:[29.36,4.6,-27.2],fov:38},
  lacets: {track:'garage-workshop',eye:[23.38,2.4,-9.65],target:[26.5,.38,-12.72],fov:33},
  reliures:{track:room,eye:[12.39,1.68,-7.21],target:[14.82,.53,-9],fov:32},
  locomotiveLivre:{track:room,eye:[15.27,3.09,-8.01],target:[14.98,.944,-9.05],fov:36},
  contesDuSoir:{track:room,eye:[16.27,1.86,-25.46],target:[18.56,.52,-27.74],fov:31},
  pages:{track:room,eye:[20.79,1.93,-26.14],target:[18.7,.54,-27.76],fov:34},
  livres: {track:room, eye:[16.5,2.4,-5.7], target:[15.18,.68,-8.84], fov:28},
  escapade: {track:room,eye:[12.1,6.55,-21.41],target:[13.44,5.68,-26.14],fov:44},
  volDeNuit: {track:room,eye:[9.84,5.66,-24.89],target:[12.17,5.52,-26.04],fov:22},
  duoAuCiel: {track:room,eye:[13.44,5.64,-21.95],target:[13.44,5.68,-26.04],fov:45},
  nacelleRose: {track:room,eye:[11.73,5.78,-24.09],target:[12.17,5.45,-26.04],fov:36},
  nacelleBleue: {track:room,eye:[15.45,5.19,-24.17],target:[14.73,4.97,-26.03],fov:39},
  coussin: {track:room,eye:[6.48,8.2,-23.21],target:[5.25,4.81,-26.85],fov:34},
  nuage: {track:room, eye:[3.8,9.3,-21.7], target:[5.24,4.7,-26.35], fov:36},
  maison: {track:room, eye:[22.3,3.98,-13.9], target:[20,2.25,-21.1], fov:46},
  attaches: {track:room,eye:[8.63,5.39,-11.22],target:[7.58,4.14,-13.24],fov:28},
  rampe: {track:room,eye:[11.68,4.04,-11.96],target:[11.4,3.16,-14.5],fov:33},
  train: {track:room, eye:[15.7,5.61,-16.92], target:[12.96,3.37,-22], fov:29}
};
const shots = positionals.length ? positionals : Object.keys(views);
// Optional material and silhouette checks, independent of the driving cameras.
Object.assign(views, {
  veilleuse: {track:room, eye:[6.4,7.9,-19.4],target:[5.2,6.8,-29.2],fov:32},
  lune: {track:room,eye:[3.42,7.52,-25.62],target:[5.16,7.45,-29.08],fov:31},
  songes: {track:room,eye:[11.38,10.5,-16.93],target:[5.38,5.43,-26.51],fov:34},
  etoiles: {track:room,eye:[6.47,5.85,-25.22],target:[6.83,6.16,-29.16],fov:29},
  traversee: {track:room,eye:[10.36,2.61,-21.94],target:[8.81,2.58,-25.67],fov:42},
  sommier: {track:room,eye:[10.6,2.8,-6.9],target:[5.4,2.13,-13.38],fov:40},
  pieds: {track:room,eye:[11.2,1.26,-11.88],target:[8.52,1.09,-13.41],fov:42},
  piliers: {track:room,eye:[10.5,.81,-9.91],target:[11.8,1.11,-14.5],fov:32},
  viaduc: {track:room,eye:[18.97,2.27,-7.44],target:[14.12,1.8,-14.45],fov:42},
  coffre: {track:room,eye:[16.12,4.2,-13.82],target:[12.96,2.13,-22],fov:35},
  serrure: {track:room,eye:[12.43,1.54,-18.21],target:[12.84,1.64,-20.56],fov:36},
  tresors: {track:room,eye:[9.42,1.86,-17.07],target:[11.82,1.22,-20.3],fov:39},
  sifflet:{track:room,eye:[14.54,4.72,-20.44],target:[14.27,3.75,-22],fov:26},
  lapine:{track:room,eye:[11.98,4.77,-20.85],target:[11.54,4.13,-22.08],fov:40},
  roues:{track:room,eye:[12.11,3.46,-20.38],target:[12.03,3.14,-21.86],fov:31},
  chef:{track:room,eye:[14.05,4.26,-20.4],target:[13.5,3.65,-21.86],fov:25},
  volt: {track:'garage-workshop',walls:true,eye:[6.91,3.39,-8.08],target:[3.28,2.92,-9.04],fov:38},
  robotGarage: {track:'garage-workshop',walls:true,eye:[7.17,2.39,-9.37],target:[3.28,2.86,-9.04],fov:37},
  antenneVolt: {track:'garage-workshop',walls:true,eye:[4.77,4.15,-9.66],target:[3.22,3.59,-9.04],fov:37},
  sourireVolt: {track:'garage-workshop',walls:true,eye:[5.3,3.36,-8.95],target:[3.54,3.12,-9.04],fov:35},
  relaisVolt: {track:'garage-workshop',walls:true,eye:[4.1,3.62,-6.12],target:[3.25,2.75,-9.04],fov:43},
  aimant: {track:'garage-workshop',walls:true,eye:[4.94,3.17,-10.36],target:[3.47,2.91,-9.7],fov:34},
  bobine: {track:'garage-workshop',walls:true,eye:[8.34,1.55,-6.42],target:[3.28,1.94,-9.04],fov:43},
  cableGarage: {track:'garage-workshop',walls:true,eye:[3.18,1.73,-6.62],target:[3.28,1.52,-9.04],fov:40},
  coeurVolt: {track:'garage-workshop',walls:true,eye:[4.7,2.57,-8.97],target:[3.47,2.41,-9.04],fov:25},
  approcheVolt: {track:'garage-workshop',walls:true,eye:[12.5,0.42,-8.12],target:[3.28,1.98,-9.04],fov:36},
  pontVolt: {track:'garage-workshop',walls:true,eye:[9.74,1.02,-4.76],target:[4.82,1.41,-9.7],fov:47},
  acrobaties: {track:'garage-workshop',walls:true,eye:[5.15,6.32,-10.47],target:[3.32,2.43,-9.04],fov:38},
  dynamo: {track:'garage-workshop',walls:true,eye:[6.3,5.22,-7.1],target:[3.25,2.25,-9.04],fov:47},
  brasVolt: {track:'garage-workshop',walls:true,eye:[5.1,3,-10.33],target:[3.34,2.69,-9.54],fov:42},
  accueilGarage: {track:'garage-workshop',walls:true,eye:[9.78,1.53,-10.14],target:[3.38,2.03,-9.04],fov:36},
  mecano: {track:'garage-workshop',eye:[13.07,4.22,-15.22],target:[11.64,2.14,-20],fov:31},
  bandana: {track:'garage-workshop',eye:[8.4,3.71,-17.22],target:[11.57,2.37,-20.19],fov:29},
  petiteCle: {track:'garage-workshop',eye:[14.69,3.7,-16.85],target:[12.14,2.16,-19.76],fov:31},
  piloteGarage: {track:'garage-workshop',eye:[12.4,6.26,-17.6],target:[11.55,2.34,-20.12],fov:30},
  salopette: {track:'garage-workshop',eye:[11.41,4.34,-16.69],target:[11.71,1.92,-19.69],fov:30},
  relais: {track:'garage-workshop',eye:[16,5.6,-11.2],target:[11.52,1.36,-20.48],fov:36},
  derapage: {track:'garage-workshop',eye:[6.96,1.44,-14.47],target:[11.54,1.41,-20.58],fov:39},
  toupie: {track:'garage-workshop',eye:[12,10,-19],target:[11.52,0.8,-20.48],fov:39},
  spirale: {track:'garage-workshop',eye:[14.18,5.15,-24.42],target:[11.4,1.94,-21.59],fov:34},
  service: {track:'garage-workshop',eye:[8.2,4.57,-11.76],target:[12.43,1.51,-21.23],fov:35},
  gouache: {track:'garage-workshop',eye:[19,4.91,-18],target:[14.56,0.82,-22.96],fov:29},
  abricot: {track:'garage-workshop',eye:[17.98,3.31,-20.32],target:[15.06,1.72,-21.97],fov:27},
  cobalt: {track:'garage-workshop',eye:[16.72,3.94,-22.15],target:[13.87,1.13,-23.87],fov:33},
  pinceaux: {track:'garage-workshop',eye:[15.52,6.85,-22.23],target:[14.58,1.42,-23.04],fov:34},
  nuancier: {track:'garage-workshop',eye:[19.37,4.36,-21.24],target:[13.49,1.89,-21.68],fov:36},
  chatRadio: {track:'garage-workshop',eye:[21.6,9.98,-29.85],target:[21.75,9.74,-33.14],fov:27},
  ondes: {track:'garage-workshop',eye:[21.28,8.45,-27.3],target:[22,8.84,-33.14],fov:34},
  casque: {track:'garage-workshop',eye:[19.68,10.14,-31.22],target:[21.75,9.74,-33.14],fov:30},
  transistor: {track:'garage-workshop',eye:[21.41,8.96,-28.05],target:[22,8.18,-33],fov:29},
  email: {track:'garage-workshop',eye:[21.68,11.95,-28.78],target:[23,10.45,-31.31],fov:39},
  embouts: {track:'garage-workshop',eye:[17.76,8.91,-30.2],target:[18.77,8.22,-33.14],fov:40},
  poignees: {track:'garage-workshop',eye:[16.94,10.92,-32.24],target:[16.26,10.6,-36.19],fov:35},
  damier: {track:'garage-workshop',eye:[13.09,8.12,-16.57],target:[11.57,1.3,-20.44],fov:40},
  peinture: {track:'garage-workshop',eye:[17.84,3.31,-20.08],target:[15.12,.74,-22.16],fov:31},
  goutteOrange: {track:'garage-workshop',eye:[15.63,1.21,-19.57],target:[15.12,.82,-21.94],fov:37},
  goutteBleue: {track:'garage-workshop',eye:[13.77,1.26,-22.39],target:[13.76,.75,-23.53],fov:42},
  duoPeinture: {track:'garage-workshop',eye:[14.09,3.48,-18.02],target:[14.69,.78,-22.72],fov:38},
  profilPot: {track:'garage-workshop',eye:[17.48,1.15,-21.54],target:[15.23,.77,-21.76],fov:32},
  couvercleRose: {track:'garage-workshop',eye:[19.01,1.53,-20.87],target:[19.62,2.02,-24.4],fov:28},
  boiteGarage: {track:'garage-workshop',eye:[22.36,2.22,-18.5],target:[19.61,1.38,-24.26],fov:31},
  poigneeCaisse: {track:'garage-workshop',eye:[18.42,4.53,-26.9],target:[19.54,2.19,-24.51],fov:34},
  depuisEtabli: {track:'garage-workshop',eye:[20.4,6.79,-29.02],target:[19.6,1.58,-24.25],fov:34},
  talon: {track:'garage-workshop',eye:[30.12,1.82,-12.74],target:[27.62,.49,-12.35],fov:34},
  languette: {track:'garage-workshop',eye:[25.14,2.62,-11],target:[26.65,.43,-11.91],fov:36},
  semelle: {track:'garage-workshop',eye:[26.34,.56,-10.04],target:[26.88,.48,-12.04],fov:34},
  guidon: {track:'garage-workshop',eye:[25.98,9.19,-24.45],target:[28.78,8.18,-26.72],fov:41},
  sonnette: {track:'garage-workshop',eye:[27.06,9.18,-25.44],target:[28.52,8.73,-26.72],fov:43},
  catadioptre: {track:'garage-workshop',eye:[27.64,4.56,-22.23],target:[29.52,4.03,-23.49],fov:35},
  selle: {track:'garage-workshop',eye:[26.87,9.02,-32.54],target:[29.54,7.28,-30.58],fov:36},
  rayons: {track:'garage-workshop',eye:[22.3,3.56,-23.04],target:[29.52,2.77,-24.8],fov:48},
  fourche: {track:'garage-workshop',eye:[25,4.12,-23.32],target:[29.4,3.84,-25.22],fov:40},
  cyclisme: {track:'garage-workshop',eye:[20.82,5.56,-21.04],target:[29.48,4.51,-27.38],fov:52},
  citron: {track:'breakfast',eye:[8.68,1.72,-3.04],target:[8.32,.57,-3.54],fov:39},
  sachet: {track:'breakfast',eye:[8.53,.57,-2.28],target:[8.34,.37,-3.22],fov:37},
  rosette: {track:'breakfast',eye:[14.54,1.87,-4.54],target:[14.13,.62,-5.11],fov:33},
  amandes: {track:'breakfast',eye:[5.72,1.13,-2.43],target:[5.11,.31,-3.89],fov:32},
  feuilletage: {track:'breakfast',eye:[4.4,1.82,-2.38],target:[5.04,.208,-3.65],fov:44},
  porcelaine: {track:'breakfast',eye:[3.5,.73,-3.32],target:[4.34,.12,-3.53],fov:36},
  fraises: {track:'breakfast',eye:[16.65,1,-3.62],target:[15.84,.33,-4.24],fov:37},
  brioche: {track:'breakfast',eye:[15.07,1.38,-3.42],target:[15.84,.23,-4.25],fov:49},
  gouter: {track:'breakfast',eye:[16.12,2.91,-2.24],target:[15.84,.21,-4.24],fov:38},
  pot: {track:'breakfast',eye:[7.64,1.49,-7.08],target:[5.95,.28,-5.77],fov:28},
  couvercle: {track:'breakfast',eye:[7.13,1.02,-4.25],target:[6.55,.07,-5.22],fov:33},
  confiture: {track:'breakfast',eye:[7.2,2.32,-3.92],target:[6.11,.20,-5.46],fov:34},
  sucre: {track:'breakfast',eye:[10.33,.62,-4.26],target:[8.88,.12,-4.98],fov:24},
  cereales: {track:'breakfast',eye:[7.62,.8,-1.28],target:[6.35,.10,-2.27],fov:23},
  collectionGarage: {track:'garage-workshop',walls:true,eye:[9.6,5.8,-23.4],target:[4.1,4.11,-34.69],fov:41},
  raccord: {track:'garage-workshop',walls:true,eye:[5.25,3.41,-29.13],target:[.58,3.52,-30.9],fov:32},
  virageGarage: {track:'garage-workshop',walls:true,eye:[5.48,.34,-25.38],target:[5.48,.34,-36],fov:72},
  radiateur: {track:'garage-workshop',walls:true,eye:[7.5,2.32,-26.4],target:[5.11,3.9,-36.02],fov:34},
  ecusson: {track:'garage-workshop',walls:true,eye:[1.9,4.96,-31.7],target:[3.55,4.33,-35.72],fov:38},
  lustreurs: {track:'garage-workshop',walls:true,eye:[5.5,4.86,-31.67],target:[.77,3.63,-33.81],fov:38},
  equipeStand: {track:'garage-workshop',walls:true,eye:[4.9,5.41,-32.65],target:[.70,3.69,-33.92],fov:40},
  panneau: {track:'garage-workshop',eye:[18.2,12.1,-16.8],target:[18.2,10.76,-35.98],fov:36},
  ardoise: {track:'garage-workshop',eye:[13.45,12.24,-28],target:[11.84,11.24,-36.28],fov:31},
  cles: {track:'garage-workshop',eye:[22.15,12.1,-29.56],target:[23.63,11.32,-36.2],fov:32},
  pince: {track:'garage-workshop',eye:[18.4,11.9,-28.3],target:[16.26,11,-36.2],fov:32},
  empeigne: {track:'garage-workshop', eye:[25.35,1.46,-8.8],target:[26.94,.64,-12],fov:30},
  cuir: {track:'garage-workshop', eye:[27.89,1.54,-8.8],target:[26.96,.59,-12],fov:36},
  caisse: {track:'garage-workshop', eye:[21.4,2.55,-18.55],target:[19.6,1.3,-24.26],fov:31},
  gilet: {track:room, eye:[8.38,3.88,-6.6], target:[7.3,.1,-9.2], fov:39},
  couture: {track:room, eye:[6.65,1.38,-6.1], target:[7.28,.1,-9.3], fov:34},
  pommier: {track:'sandbox-square', eye:[23.51,5.35,-13.2], target:[34.05,6.69,-13.3], fov:58},
  maille: {track:room, eye:[7.3,6,-9.12], target:[7.3,.1,-9.3], fov:32},
  verger: {track:'sandbox-square', eye:[9.8,5.25,-13.1], target:[14.6,6.63,-26.68], fov:51},
  branche: {track:'sandbox-square', eye:[15.2,4.98,-21.65], target:[18.75,6.32,-26.48], fov:46},
  chenes: {track:'forest-picnic', eye:[21,6,-17], target:[15,10,-38], fov:54},
  perchoir: {track:'forest-picnic', eye:[7,3.2,-19.7], target:[1.75,6.6,-34], fov:40},
  bouleaux: {track:'forest-picnic', eye:[16,6,-10], target:[44,8,-12.5], fov:42},
  taillis: {track:'forest-picnic', eye:[23.6,1.12,-10.3], target:[24,2.3,.2], fov:39},
  ecorce: {track:garden, eye:[24.8,.34,-9.6], target:[21.2,.85,-12.48], fov:36},
  bosquet: {track:garden, eye:[8,4,-17], target:[-5,3,-21], fov:35},
  guirlande: {track:garden,eye:[25.4,4.1,-9.4],target:[22.5,3.32,-11.6],fov:36},
  rameau: {track:garden,eye:[17.33,3.23,-9.15],target:[20.45,3.45,-11.8],fov:34},
  cartable: {track:'sandbox-square',eye:[8.12,4.82,-17.72],target:[9.01,4.3,-22.96],fov:44},
  frimousseRenard: {track:'sandbox-square',eye:[10.38,5.77,-18.49],target:[9.1,4.88,-22.63],fov:33},
  trousse: {track:'sandbox-square',eye:[7.5,3.99,-19.8],target:[9.21,3.63,-22.42],fov:34},
  anse: {track:'sandbox-square',eye:[9.7,7.61,-20.4],target:[9.06,5.04,-23.4],fov:38},
  petitEcolier: {track:'sandbox-square',eye:[5.7,4.68,-17.23],target:[9.13,4.28,-23.3],fov:38},
  aviateur: {track:'sandbox-square',eye:[7.84,4.64,-20.62],target:[6.44,4.08,-23.06],fov:32},
  museau: {track:'sandbox-square',eye:[6.82,4.76,-21.7],target:[6.52,4.415,-23.07],fov:39},
  foulard: {track:'sandbox-square',eye:[7.95,4.89,-22.74],target:[6.52,4.32,-23.17],fov:41},
  bancDuSquare: {track:'sandbox-square',eye:[5.88,5.57,-17.62],target:[7.41,4.25,-23.02],fov:40},
  biplan: {track:'sandbox-square',eye:[6.18,4.58,-19.18],target:[6.18,3.67,-23.1],fov:39},
  helice: {track:'sandbox-square',eye:[4.87,3.63,-19.94],target:[5.61,3.68,-22.31],fov:31},
  ailes: {track:'sandbox-square',eye:[8.7,5.97,-20.5],target:[6.11,3.75,-23.09],fov:38},
  roulette: {track:'sandbox-square',eye:[7.28,3.44,-20.39],target:[6.07,3.49,-22.64],fov:38},
  envol: {track:'sandbox-square',eye:[4.18,5.79,-19.41],target:[6.29,3.47,-23.19],fov:40},
  promenade: {track:'sandbox-square',eye:[8.21,5.78,-12.6],target:[7.68,3.75,-23.4],fov:38},
  volute: {track:'sandbox-square',eye:[13.13,4.68,-20.44],target:[10.85,3.51,-22.98],fov:52},
  piedBanc: {track:'sandbox-square',eye:[15.2,1.17,-20.7],target:[10.8,1.48,-22.8],fov:40},
  balade: {track:'sandbox-square',eye:[1.79,4.21,-13.4],target:[7.3,3.4,-23.1],fov:40},
  aHauteur: {track:'sandbox-square',eye:[13.6,0.63,-12.96],target:[8,3.56,-23.2],fov:46},
  chalet: {track:'christmas-garden',eye:[10.8,8.8,-9],target:[8,7.55,-25.1],fov:47},
  duSiege: {track:'christmas-garden',eye:[14.33,1.8,-11.36],target:[9.66,7.58,-25],fov:55},
  hautJardin: {track:'christmas-garden',eye:[27.2,20.8,3.2],target:[12,5.6,-20.8],fov:43},
  manteau: {track:'christmas-garden',eye:[4.91,18.3,-22],target:[8.89,10.9,-27.68],fov:55},
  faitage: {track:'christmas-garden',eye:[2.56,13.04,-20.8],target:[8.8,11.35,-27.28],fov:46},
  brique: {track:'christmas-garden',eye:[18.8,12.72,-22.1],target:[11.8,11.4,-28.6],fov:42},
  rougeGorge: {track:'christmas-garden',eye:[10.06,13.66,-23.46],target:[11.95,13.03,-28.82],fov:39},
  profilOiseau: {track:'christmas-garden',eye:[16.71,13.53,-25.54],target:[11.92,12.98,-28.96],fov:43},
  houppe: {track:'christmas-garden',eye:[11.12,15.59,-25.29],target:[11.92,13.73,-28.904],fov:37},
  becFin: {track:'christmas-garden',eye:[10.82,12.94,-26],target:[11.68,12.93,-28.36],fov:40},
  queuePlume: {track:'christmas-garden',eye:[14.8,15.4,-31.9],target:[12,13.2,-29.3],fov:46},
  serres: {track:'christmas-garden',eye:[13.44,11.84,-25.6],target:[11.896,11.688,-28.904],fov:32},
  etoileDuSoir: {track:'christmas-garden',eye:[5.67,6.45,-17],target:[9.4,9.46,-25.2],fov:39},
  boisGivre: {track:'christmas-garden',eye:[16.8,12.8,-15.2],target:[8.8,9.03,-26.4],fov:54},
  empreintes: {track:'christmas-garden',eye:[14,12.08,-23.63],target:[10.09,9.51,-26.19],fov:40},
  tournee: {track:'forest-picnic',eye:[24.3,1.36,-7.68],target:[30.96,0.9,-8.3],fov:31},
  routeDuCourrier: {track:'forest-picnic',eye:[22.7,0.51,-9.12],target:[30.6,0.91,-8.4],fov:31},
  promenadePostale: {track:'forest-picnic',eye:[24.75,2.6,-6.14],target:[30.8,1.05,-8.05],fov:34},
  marelle: {track:'forest-picnic',eye:[24.98,0.54,-3.91],target:[31,0.75,-8.19],fov:31},
  panierForet: {track:'forest-picnic',eye:[21.42,0.58,-8.51],target:[31,0.95,-8.42],fov:41},
  bureau: {track:'forest-picnic',eye:[27.35,1.09,-6.62],target:[30.95,0.89,-7.14],fov:42},
  etoileMauve: {track:'forest-picnic',eye:[2.3,1.1,-1.32],target:[2.71,0.86,1.5],fov:43},
  cerise: {track:'forest-picnic',eye:[26.6,1.3,-18.77],target:[26.94,0.81,-23.08],fov:34},
  chapeaux: {track:'forest-picnic',eye:[28.18,3.12,-4.83],target:[31.21,1.3,-6.39],fov:37},
  amanites: {track:'forest-picnic',eye:[3,1,-4],target:[-1.35,0.57,-5.1],fov:38},
  facteur: {track:'forest-picnic',eye:[27.25,1.6,-9.05],target:[30.77,0.95,-9.42],fov:37},
  casquette: {track:'forest-picnic',eye:[28.64,1.75,-7.57],target:[30.62,1.27,-8.72],fov:29},
  lettreDuFacteur: {track:'forest-picnic',eye:[28.92,2.56,-9.98],target:[30.85,1.52,-10.14],fov:35},
  boite: {track:'forest-picnic',eye:[28.95,1.08,-8.01],target:[30.25,0.67,-7.87],fov:45},
  colimacon: {track:'forest-picnic',eye:[27.37,2.43,-11.87],target:[30.88,1.06,-9.91],fov:33},
  etoile: {track:garden,eye:[22.6,14.5,-6.75],target:[21.2,9.88,-12.48],fov:37},
  enBas: {track:garden,eye:[22.7,.28,-7.1],target:[21.8,2.06,-11.31],fov:44},
  sapin: {track:garden, eye:[32,15,8.2], target:[21.2,6.28,-12.48], fov:39},
  branches: {track:garden, eye:[27.6,7.5,-8.5], target:[21.2,6.5,-12.48], fov:35},
  lisiere: {track:garden, eye:[34,12.4,-18], target:[29.4,7.05,-34.2], fov:52},
  poudreuse: {track:garden, eye:[16,4,-2], target:[19,.7,-8.9], fov:43},
  chaussonsMenthe: {track:room,eye:[8.3,.51,-3.52],target:[7.7,.22,-4.84],fov:34},
  chaussonsLilas: {track:room,eye:[15.91,.65,-16.74],target:[16.2,.21,-17.92],fov:34},
  express: {track:room,eye:[15.58,4.35,-18.83],target:[13.43,3.72,-21.97],fov:36},
  caboteur: {track:room,eye:[13.85,4.71,-19.64],target:[13,3.73,-21.96],fov:45},
  jupon: {track:room,eye:[7.46,.78,-2.89],target:[7.7,.72,-4.8],fov:33},
  marguerite: {track:room,eye:[6.15,2.39,-2.74],target:[7.7,1.63,-4.9],fov:31},
  couettes: {track:room,eye:[16.03,1.94,-16.38],target:[16.2,1.64,-18],fov:42},
  tutu: {track:room,eye:[17.82,.54,-16.36],target:[16.2,.71,-18],fov:31},
  rubans: {track:room,eye:[13.21,.57,-6.39],target:[10.96,.65,-6.84],fov:26},
  criniere: {track:room,eye:[10.85,3.59,-4.12],target:[10.56,1.62,-6.95],fov:32},
  boucles: {track:room,eye:[7.14,2.18,-6.35],target:[9.87,1,-6.92],fov:30},
  sabots: {track:room,eye:[11.2,.46,-4.53],target:[10.35,.33,-6.86],fov:25},
  wagons: {track:room,eye:[12.04,4.73,-19.5],target:[12.22,3.53,-22],fov:31},
  bielles: {track:room,eye:[13.87,3.23,-19.67],target:[13.69,3.26,-22],fov:30},
  autorail: {track:room,eye:[15.8,3.76,-20.68],target:[13.84,3.64,-22],fov:31},
  ourson: {track:room,eye:[12.49,3.91,-19.69],target:[12.55,3.91,-21.92],fov:32},
  poupee: {track:room, eye:[9.19,1.12,-1.28], target:[7.7,1.02,-4.9], fov:37},
  soeur: {track:room, eye:[18.09,3.12,-15.32], target:[16.2,1.02,-18], fov:39},
  vapeur: {track:room,eye:[14.71,4.71,-20.86],target:[14.16,4.14,-21.93],fov:39},
  panache: {track:room,eye:[13.83,4.93,-23.05],target:[14.16,4.14,-21.93],fov:41},
  locomotive: {track:room, eye:[15,4.06,-18.82], target:[13.67,3.42,-21.95], fov:30}
});
// Use the same lighting and model installer for inspecting the far side and
// the roof. Add named views without changing the historical default set.
// A three-quarter portrait shot at eye level, looking past the A-pillar.
const helmets = {
  lola:[-.08,.311,0], papi:[.148,.267,-.038], baron:[-.064,.274,-.024],
  bob:[-.05,.282,-.024], gigi:[-.04,.284,0], malia:[-.054,.266,.067],
  prune:[-.067,.272,-.024], rita:[-.108,.303,0]
};
for (const {driver} of Object.values(views)) {
  if (!driver) continue;
  const [x,y,z] = helmets[driver];
  const closed=['papi','baron','bob','prune'].includes(driver);
  const eye=closed ? [x+.12,y+.046,z-.92] : driver==='gigi' ?
    [x+.82,y+.24,z-.42] : [x+.51,y+.123,z+(driver==='malia'?.79:-.79)];
  views[driver+'-helmet'] = {driver,eye,target:[x,y,z],fov:closed?9.5:11};
  const side=driver==='malia'?1:-1;
  const van = driver === 'papi';
  const flank = ['malia','gigi','baron'].includes(driver) ? 1 : -1;
  views[driver+'-grid'] = {driver,eye:[1.1,van ? 1.39 : 1.12,flank*.75],
                           target:[.015,van ? .19 : .166,0],fov:25.2};
  views[driver+'-paint'] = van
    ? {driver,eye:[.75,1.31,-.25],target:[-.002,.31,0],fov:22}
    : {driver,eye:[.793,.702,-.247],target:[.168,driver === 'prune' ? .147 : .177,0],fov:18};
  views[driver+'-raid'] = {driver,kit:'raid',eye:[.938,.478,side*.942],target:[.025,.161,0],fov:24};
  views[driver+'-sprint'] = {driver,kit:'sprint',eye:[-.902,.454,-side*.998],target:[-.034,.167,0],fov:24};
  views[driver+'-projecteurs'] = {driver,kit:'raid',eye:[.90,.253,-.178],target:[.295,.156,0],fov:26};
  views[driver+'-sabot'] = {driver,kit:'raid',eye:[.68,.102,.401],target:[.16,.117,.058],fov:27};
  views[driver+'-galerie'] = {driver,kit:'raid',eye:[-.72,.505,.332],target:[-.222,.208,0],fov:32};
  views[driver+'-bavette'] = {driver,kit:'raid',eye:[-.563,.175,-.591],target:[-.19,.135,-.088],fov:29};
  views[driver+'-aileron'] = {driver,kit:'sprint',eye:[-.686,.56,.365],target:[-.26,.259,0],fov:32};
  views[driver+'-diffuseur'] = {driver,kit:'sprint',eye:[-.944,.134,-.10],target:[-.296,.122,0],fov:26};
  views[driver+'-prise'] = {driver,kit:'sprint',eye:[.937,.176,-.354],target:[.266,.115,0],fov:25};
  views[driver+'-jupe'] = {driver,kit:'sprint',eye:[.232,.167,-.79],target:[.043,.118,-.134],fov:24};
  views[driver+'-rim'] = {driver, eye:[.329,.134,-.614], target:[.155,.083,-.163], fov:24};
  views[driver+'-tread'] = {driver, eye:[.593,.112,-.466], target:[.155,.088,-.148], fov:22};
  views[driver+'-wheels'] = {driver, eye:[.485,.248,driver==='malia'?.849:-.849], target:[0,.203,0], fov:30.5};
  views[driver+'-alloy'] = {driver, eye:[-.751,.337,.889], target:[-.004,.171,0], fov:26};
  views[driver+'-volant'] = {driver,eye:[x+.68,y+(closed ? .075 : driver === 'rita' ? .54 : .17),z-.065],
                            target:[x+.09,y-.032,z],fov:closed ? 13 : 15};
  views[driver+'-face'] = {driver, eye:[.94,.34,-.158], target:[0,.273,-.008], fov:17};
  views[driver+'-profile'] = {driver, eye:[.364,.328,-.912], target:[0,.26,0], fov:17};
  views[driver+'-rear'] = {driver, eye:[-1.08,.71,.88], target:[0,.168,0], fov:22.8};
  views[driver+'-tail'] = {driver, eye:[-1.1,.246,.001], target:[-.2,.164,0], fov:17};
  views[driver+'-wing'] = {driver, eye:[-.685,.826,.001], target:[-.210,.23,0], fov:20};
  views[driver+'-top'] = {driver, eye:[0,1.56,.19], target:[0,.15,0], span:.91};
}
views.duo={driver:'malia',eye:[.87,.389,-.192],target:[-.034,.243,0],fov:14.5};
// Keep the existing forest, garage and rake views available by name.
const beachViews = {
  pontMarin: {track:'sandbox-square',eye:[8.41,3.39,-9.55],target:[12.41,.08,-15.92],fov:40},
  traverseeDuBac: {track:'sandbox-square',eye:[16.85,1.14,-15.87],target:[12.61,.08,-15.92],fov:37},
  planches: {track:'sandbox-square',eye:[12.4,7.56,-15.87],target:[12.4,.08,-15.92],fov:37},
  coque: {track:'sandbox-square',eye:[13.54,.48,-12.81],target:[12.41,.15,-14.83],fov:32},
  mouette: {track:'sandbox-square',eye:[14.55,2.94,-14.2],target:[14.1,.31,-15.92],fov:36},
  oursin: {track:'sandbox-square',eye:[10.17,2.98,-14.8],target:[10.7,.23,-15.92],fov:41},
  duSiegeMarin: {track:'sandbox-square',eye:[16.37,.35,-15.82],target:[12.4,.19,-15.93],fov:47},
  enSortie: {track:'sandbox-square',eye:[7.32,1.4,-16.86],target:[13.25,.18,-15.38],fov:38},
  pontLarge: {track:'sandbox-square',eye:[20.93,7.35,-8.18],target:[12.1,.08,-14.57],fov:39},
  vagues: {track:'sandbox-square',eye:[16.72,1.95,-13.14],target:[14.37,.14,-15.54],fov:36},
  echelle: {track:'sandbox-square',eye:[6.83,3.3,-11.67],target:[9.65,.25,-15.14],fov:33},
  passerelleDuBac: {track:'sandbox-square',eye:[9.91,2.52,-20.83],target:[12.41,.08,-16],fov:46},
  hublot: {track:'sandbox-square',eye:[11.52,.32,-13.24],target:[11.97,.16,-14.53],fov:34},
  grandBord: {track:'sandbox-square',eye:[14.62,1.53,-21.2],target:[13.8,.31,-16.92],fov:42},
  duSeau: {track:'sandbox-square',eye:[9.44,4.13,-6.83],target:[12.71,1.26,-12.72],fov:44},
  poisson:{track:'sandbox-square',eye:[18.9,.96,-6.7],target:[17.98,.25,-6.72],fov:32},
  ratissage:{track:'sandbox-square',eye:[20.7,1.69,-4.53],target:[17.52,.16,-6.72],fov:31},
  peche:{track:'sandbox-square',eye:[18.71,.55,-6.17],target:[17.98,.23,-6.71],fov:35},
  roi:{track:'sandbox-square',eye:[7.04,1.1,-10.14],target:[7.04,.83,-12.02],fov:32},
  donjon:{track:'sandbox-square',eye:[8.4,1.34,-10.1],target:[7.04,.69,-11.92],fov:38},
  souffleMarin:{track:'sandbox-square',eye:[7.16,.46,-13.44],target:[7.04,.35,-12.53],fov:39},
  feuxDeMer:{track:'sandbox-square',eye:[8.38,.73,-10.72],target:[7.5,.54,-11.44],fov:29},
  faceDuRoi:{track:'sandbox-square',eye:[7.14,.93,-9.09],target:[7.04,.71,-11.92],fov:38},
  tourCoquille:{track:'sandbox-square',eye:[8.37,.53,-12.21],target:[7.56,.35,-11.94],fov:38},
  baieDuNord:{track:'sandbox-square',eye:[6.17,1.35,-14.77],target:[7.04,.69,-12.16],fov:39},
  vigie:{track:'sandbox-square',eye:[5.51,.67,-12.21],target:[6.41,.42,-11.98],fov:38},
  fanionSable:{track:'sandbox-square',eye:[6.23,1.96,-10.34],target:[6.79,1.16,-12.15],fov:34},
  portePerle:{track:'sandbox-square',eye:[7.24,.46,-10.41],target:[7.05,.33,-11.36],fov:38},
  flancDuRoi:{track:'sandbox-square',eye:[4.35,1.32,-12.16],target:[7.04,.68,-11.92],fov:39},
  remparts:{track:'sandbox-square',eye:[5.02,1.16,-10.22],target:[7.04,.7,-11.92],fov:34},
  pincesRoyales:{track:'sandbox-square',eye:[7.24,1.46,-10.52],target:[7.04,.91,-11.78],fov:32},
  diademe:{track:'sandbox-square',eye:[6.78,2.77,-11.05],target:[7.04,.75,-11.92],fov:42},
  trone:{track:'sandbox-square',eye:[5.47,2.23,-13.87],target:[7.04,.71,-11.92],fov:35},
  corail:{track:'sandbox-square',eye:[10.83,2.46,-7.96],target:[11.57,2.12,-10.04],fov:39},
  ecume:{track:'sandbox-square',eye:[12.27,2.52,-7.82],target:[11.59,2.18,-9.9],fov:38},
  baleineau:{track:'sandbox-square',eye:[11.04,2.5,-8.03],target:[11.5,2.24,-9.89],fov:34},
  regate:{track:'sandbox-square',eye:[9.06,3.66,-7.83],target:[11.6,1.94,-10.4],fov:39},
  flots:{track:'sandbox-square',eye:[14.24,4.8,-9.52],target:[11.6,1.87,-10.4],fov:43},
  capitaine:{track:'sandbox-square',eye:[13.54,2.01,-6.55],target:[11.6,1.48,-10.4],fov:42},
};
const firViews = {
  hulotteDesNeiges: {track:garden,eye:[21.98,1.04,-14.55],target:[21.5,.98,-13.26],fov:36},
  cachette: {track:garden,eye:[22.51,.66,-14.14],target:[21.5,.94,-13.29],fov:32},
  hiverAuCreux: {track:garden,eye:[22.74,.48,-15.78],target:[21.5,.93,-13.3],fov:39},
  portillon: {track:garden,eye:[23.13,.59,-10.37],target:[21.82,.72,-11.91],fov:37},
  croisillon: {track:garden,eye:[18.15,.57,-12.76],target:[20.39,.68,-12.37],fov:32},
  bouleRouge: {track:garden,eye:[24.72,1.95,-10.17],target:[23.51,1.84,-10.918],fov:35},
  bouleAzur: {track:garden,eye:[20.38,2.76,-16.5],target:[20.891,2.66,-15.114],fov:35},
  bouleOr: {track:garden,eye:[18.51,3.84,-9.45],target:[19.513,3.63,-10.642],fov:34},
  troisGrelots: {track:garden,eye:[17.83,3.45,-7.1],target:[20.28,3.1,-10.52],fov:32},
  frimousse: {track:garden,eye:[21.648,12.64,-9.514],target:[21.2,10.66,-12.48],fov:38},
  rouge: {track:garden,eye:[22.961,2.902,-17.913],target:[22.014,2.351,-15.405],fov:37},
  menthe: {track:garden,eye:[25.806,3.998,-10.384],target:[23.667,3.833,-11.358],fov:37},
  canne: {track:garden,eye:[16.613,5.217,-11.158],target:[18.919,5.121,-11.822],fov:38},
  givre: {track:garden,eye:[20.78,7.548,-8.703],target:[21.028,7.458,-10.93],fov:38},
  nordique: {track:garden,eye:[21.119,9.418,-15.179],target:[21.2,10.66,-12.48],fov:43},
  biscuitMenthe: {track:garden,eye:[23.464,4.198,-7.459],target:[22.312,3.561,-9.945],fov:37},
  orge: {track:garden,eye:[20.932,7.067,-16.969],target:[20.977,6.521,-14.37],fov:38},
  papillon: {track:garden,eye:[22.35,3.571,-8.356],target:[22.312,3.797,-9.945],fov:36},
  doubleSucre: {track:garden,eye:[25.68,3.96,-7.108],target:[22.99,3.388,-10.399],fov:34},
  polaris: {track:garden,eye:[23.4,11.77,-8.98],target:[21.2,10.24,-12.48],fov:33},
};
const clockViews = {
  cuisineDepart: {track:'breakfast',walls:true,eye:[4.72,.39,-1.78],target:[28.8,3.6,-1.78],fov:39},
  boulangerie: {track:'breakfast',walls:true,eye:[16.84,3,-4.28],target:[28.56,6.37,-10.76],fov:47},
  petitBoulanger: {track:'breakfast',walls:true,eye:[19.14,7.56,-11.42],target:[28.5,7.18,-11.42],fov:48},
  toqueBlanche: {track:'breakfast',walls:true,eye:[23.92,8.91,-10.56],target:[28.15,8.61,-11.42],fov:45},
  croissantChaud: {track:'breakfast',walls:true,eye:[23.68,6.38,-12.39],target:[28.09,5.76,-11.42],fov:35},
  cuisineBuffet: {track:'breakfast',walls:true,eye:[9.9,0.45,-4.9],target:[28.6,3.7,0],fov:56},
  cuisineReveilBois: {track:'breakfast',walls:true,eye:[20,7,5.14],target:[28.7,7.2,5.8],fov:62},
  cuisinePommeRouge: {track:'breakfast',walls:true,eye:[21.48,8.8,4.92],target:[28.18,8.27,6.08],fov:49},
  cuisineBalancier: {track:'breakfast',walls:true,eye:[24.63,4.5,6.95],target:[28.18,5.4,6.08],fov:40},
  cuisineTrognon: {track:'breakfast',walls:true,eye:[25,9.24,4.57],target:[28.16,9.96,6.16],fov:40},
  cuisineVaisselle: {track:'breakfast',walls:true,eye:[19.91,6.8,-4.2],target:[27.85,6.85,-2.23],fov:52},
  cuisineCerisesDuo: {track:'breakfast',walls:true,eye:[24.6,8.8,-5.8],target:[28.01,8.23,-4.96],fov:43},
  cuisineCitronne: {track:'breakfast',walls:true,eye:[24.31,7.86,1.37],target:[27.99,8.14,0.08],fov:42},
  cuisineCouverts: {track:'breakfast',walls:true,eye:[24,4.5,-2.7],target:[27.5,4.4,-2.37],fov:47},
  cuisineMatinee: {track:'breakfast',walls:true,eye:[17.4,4.72,1.75],target:[28,6.21,1.66],fov:53},
  cuisineServiceBleu: {track:'breakfast',walls:true,eye:[24.45,4.63,-6.66],target:[27.6,4.08,-5.2],fov:43},
  cuisineRideauRose: {track:'breakfast',walls:true,eye:[24.95,3.7,-2.27],target:[27.66,1.06,0.18],fov:53},
  cuisineMielFleur: {track:'breakfast',walls:true,eye:[24.3,4.29,-1.51],target:[27.67,4.56,-2.39],fov:40},
  cuisineGourmands: {track:'breakfast',walls:true,eye:[24.52,7.2,-3.1],target:[27.95,4.25,-2.59],fov:39},
  cuisineChocolat: {track:'breakfast',walls:true,eye:[25.34,6.77,-5.83],target:[27.96,4.82,-5.21],fov:38},
  cuisineEtal: {track:'breakfast',walls:true,eye:[8.6,1,-6.5],target:[8.6,5.6,9.2],fov:62},
};
const kitchenViews = {
  mielBrun: {track:'breakfast',eye:[15.09,1.14,-6.72],target:[14.26,0.74,-5.35],fov:32},
  parfums: {track:'breakfast',eye:[15.84,2.68,-7.36],target:[14.16,0.53,-5.15],fov:32},
  passerelle: {track:'breakfast',eye:[16.5,0.39,-7.04],target:[14.16,0.69,-5.46],fov:31},
  petitNoir: {track:'breakfast',eye:[14.47,1.94,-4.24],target:[14.17,0.64,-5.25],fov:37},
  anseMiel: {track:'breakfast',eye:[15.07,0.85,-5.38],target:[14.32,0.84,-5.34],fov:33},
  longuesOreilles: {track:'breakfast',eye:[6.73,1.03,-2.45],target:[8.11,0.75,-3.38],fov:33},
  theVert: {track:'breakfast',eye:[7.33,1.65,-1.78],target:[8.29,0.59,-3.42],fov:38},
  versLeThe: {track:'breakfast',eye:[6.33,0.37,-1.73],target:[8.12,0.54,-3.32],fov:32},
  goutteOr: {track:'breakfast',eye:[7.72,1.79,-3.7],target:[8.24,0.65,-3.47],fov:46},
  duoSucre: {track:'breakfast',eye:[9.46,0.78,-4.39],target:[9.12,0.14,-4.92],fov:34},
  biscuit: {track:'breakfast',eye:[14.86,0.92,-5.84],target:[14.26,0.86,-5.35],fov:33},
  pourPampy: {track:'breakfast',eye:[13.83,0.98,-4.62],target:[14.24,0.809,-5.29],fov:32},
  chamallow: {track:'breakfast',eye:[7.3,1.09,-3.04],target:[8.07,0.9,-3.34],fov:38},
  pourMalia: {track:'breakfast',eye:[8.75,1.017,-3.99],target:[8.13,0.842,-3.35],fov:35},
  cristaux: {track:'breakfast',eye:[9.15,0.59,-4.59],target:[8.977,0.14,-4.81],fov:31},
  retrouvailles: {track:'breakfast',eye:[-6.87,2.73,-16.8],target:[-6.87,2.73,-20],fov:37},
  aimants: {track:'breakfast',eye:[-5.13,3.76,-15.27],target:[-6.25,2.76,-20.32],fov:40},
  complices: {track:'breakfast',eye:[-6.08,2.21,-17.78],target:[-6.86,2.78,-20],fov:41},
  biscuitin: {track:'breakfast',eye:[15.3,3.75,-16.87],target:[16.68,2.24,-21.36],fov:37},
  mie: {track:'breakfast',eye:[16.69,3.11,-17.74],target:[16.62,2.25,-21.32],fov:39},
  levier: {track:'breakfast',eye:[19.74,3.85,-18.23],target:[16.88,2.13,-21.37],fov:34},
  tartinette: {track:'breakfast',eye:[18.41,0.29,-8.06],target:[16.8,2.52,-21.46],fov:36},
  grille: {track:'breakfast',eye:[16,6.84,-20.5],target:[16.57,2.01,-21.51],fov:33},
  merle: {track:'breakfast',eye:[0.44,6.48,-21.08],target:[0,6.3,-23.96],fov:36},
  reveil: {track:'breakfast',eye:[-1.6,6.82,-22.13],target:[0.07,6.33,-23.98],fov:41},
  compagnon: {track:'breakfast',eye:[1.69,5.79,-21.74],target:[0,6.33,-23.99],fov:38},
  baie: {track:'breakfast',eye:[3.4,7.73,-17.32],target:[2,6.85,-24.24],fov:35},
  aube: {track:'breakfast',eye:[-1.76,7.21,-15.99],target:[2,8.02,-24.24],fov:43},
};
const dollhouseViews = {
  villa: {track:room,eye:[23.27,4.86,-11.3],target:[20,2.28,-21.57],fov:35},
  tuile: {track:room,eye:[25.17,6.8,-21.17],target:[20,4.22,-21.56],fov:32},
  dedans: {track:room,eye:[20,0.29,-19.21],target:[20,0.53,-21.67],fov:53},
  retour: {track:room,eye:[17.28,2.94,-29.57],target:[20,2.54,-21.65],fov:45},
  lapereau: {track:room,eye:[15.38,1.86,-21.6],target:[17.61,1.7,-21.6],fov:76},
  nuit: {track:room,eye:[24.26,1.08,-19.51],target:[22.4,1.4,-21.6],fov:45},
  conte: {track:room,eye:[15.73,1.71,-23.81],target:[17.6,1.43,-21.62],fov:43},
  toiture: {track:room,eye:[22.77,8.51,-17],target:[20,3.53,-21.6],fov:38},
  chatonToit: {track:room,eye:[19.23,2.56,-18.37],target:[18.51,2.46,-20.08],fov:37},
  goupil: {track:room,eye:[26.1,1.92,-21.6],target:[22.4,1.68,-21.6],fov:49},
  livreTrain: {track:room,eye:[15.73,3.32,-7.38],target:[14.96,0.83,-9.04],fov:35},
  arcenciel: {track:room,eye:[18.86,3.76,-26.62],target:[18.56,0.94,-27.76],fov:37},
  horloge: {track:room,eye:[20.09,4.19,-18.46],target:[20,4.06,-20.11],fov:38},
  portique: {track:room,eye:[20.57,1.75,-16.36],target:[20,2.16,-20.31],fov:37},
  poupette: {track:room,eye:[7.47,1.48,-2.64],target:[7.7,1.31,-4.9],fov:43},
  medaillonLilas: {track:room,eye:[16.56,1.36,-15.97],target:[16.2,1.27,-18],fov:47},
  pavillon: {track:room,eye:[26.35,5.18,-17.35],target:[20.5,2.32,-21.47],fov:46},
  minuit: {track:room,eye:[16.78,5.76,-16.03],target:[20.01,4.02,-20.25],fov:23},
};
const snowFamilyViews = {
  fanfare: {track:'christmas-garden',eye:[3.8,2.23,-8.69],target:[-2.86,1.79,-10.21],fov:41},
  carotte: {track:'christmas-garden',eye:[-0.896,3.296,-9.808],target:[-3.36,3.112,-11.488],fov:47},
  poudre: {track:'christmas-garden',eye:[2.57,1.19,-9.8],target:[-2.79,1.67,-9.68],fov:44},
  pisteBlanche: {track:'christmas-garden',eye:[3.776,1.496,-4.16],target:[-3.128,1.504,-10.936],fov:34},
  rassemblement: {track:'christmas-garden',eye:[2.536,5.04,-6.088],target:[-3.56,1.192,-9.88],fov:43},
  jacquard: {track:'christmas-garden',eye:[-1.49,2.96,-10.11],target:[-2.84,2.49,-11.34],fov:34},
  refrain: {track:'christmas-garden',eye:[0.81,2.08,-7.63],target:[-3.64,1.55,-8.17],fov:46},
  baguettes: {track:'christmas-garden',eye:[-1.09,2.07,-7.72],target:[-2.87,0.97,-8.29],fov:37},
  petiteNote: {track:'christmas-garden',eye:[0.44,1.19,-8.21],target:[-3.27,1.35,-8.13],fov:48},
  concert: {track:'christmas-garden',eye:[2.49,1.52,-10.31],target:[-2.98,1.77,-9.78],fov:48},
  tambourin: {track:'christmas-garden',eye:[-1.54,1.57,-7.75],target:[-3.86,1.67,-8.14],fov:39},
  contrechamp: {track:'christmas-garden',eye:[0.94,3.52,-12.82],target:[-3.52,1.86,-9.68],fov:49},
  caisseClaire: {track:'christmas-garden',eye:[-0.82,0.82,-9.15],target:[-2.89,0.85,-8.27],fov:36},
};
const lagoonViews = {
  lagune: {track:'sandbox-square',eye:[13.7,5.83,-2.64],target:[13.22,0.19,6.69],fov:43},
  flottille: {track:'sandbox-square',eye:[12.49,3.09,-1.84],target:[13.29,0.78,6.58],fov:38},
  amiral: {track:'sandbox-square',eye:[8.42,2.03,1.74],target:[11.14,0.92,6.2],fov:35},
  poussin: {track:'sandbox-square',eye:[12.3,1.78,3.92],target:[13.84,0.47,7.24],fov:35},
  moussaillon: {track:'sandbox-square',eye:[15.55,1.34,3.34],target:[16.25,0.46,6.23],fov:37},
  chenal: {track:'sandbox-square',eye:[8.12,2.48,2.56],target:[13.27,0.65,6.84],fov:39},
  nenuphar: {track:'sandbox-square',eye:[11.51,1.05,2.83],target:[10.28,-0.08,4.75],fov:30},
  joncs: {track:'sandbox-square',eye:[7.03,1.97,6.13],target:[9.68,0.45,8.43],fov:38},
  baignade: {track:'sandbox-square',eye:[9.13,5.62,0.76],target:[13.16,-0.18,6.51],fov:39},
  passageSud: {track:'sandbox-square',eye:[9.28,0.51,-5.67],target:[13.19,0.35,6.59],fov:38},
  escale: {track:'sandbox-square',eye:[11.59,9.37,3.59],target:[13.2,0.24,6.33],fov:42},
  bastingage: {track:'sandbox-square',eye:[17,3.85,-6.18],target:[13.64,0.52,6.15],fov:40},
  vaguelette: {track:'sandbox-square',eye:[8.92,1.51,4.39],target:[11.12,0.63,6.38],fov:36},
  becs: {track:'sandbox-square',eye:[11.16,1.96,2.52],target:[10.92,1.25,6.01],fov:34},
  couvee: {track:'sandbox-square',eye:[9.86,2.1,1.64],target:[15.27,0.52,6.94],fov:34},
};
const woodlandViews = {
  sieste: {track:'forest-picnic',eye:[19.89,4.16,-23.5],target:[19.14,3.7,-27.51],fov:46},
  loir: {track:'forest-picnic',eye:[19.48,4.66,-24.44],target:[19.17,4.31,-27.41],fov:37},
  reve: {track:'forest-picnic',eye:[19.38,4.19,-24.87],target:[18.98,4.22,-27.18],fov:40},
  panacheDuLoir: {track:'forest-picnic',eye:[21.62,5.05,-25.75],target:[19.45,4.23,-27.41],fov:37},
  depuisLaPiste: {track:'forest-picnic',eye:[25.22,.64,-15.42],target:[19.14,4.21,-27.5],fov:24},
  motsDoux: {track:'forest-picnic',eye:[14.33,3.54,-21.29],target:[13.3,3.07,-25.33],fov:38},
  herisson: {track:'forest-picnic',eye:[13.16,3.42,-21.92],target:[13.3,3.04,-25.4],fov:42},
  piquants: {track:'forest-picnic',eye:[16.17,3.46,-23.54],target:[13.3,3.03,-25.46],fov:38},
  factrice: {track:'forest-picnic',eye:[11.17,3.17,-23.61],target:[13.29,2.94,-25.4],fov:43},
  billetDoux: {track:'forest-picnic',eye:[13.43,2.67,-23.39],target:[13.28,2.38,-24.94],fov:39},
  frimousseBois: {track:'forest-picnic',eye:[14.26,3.46,-23.18],target:[13.32,3.22,-25.04],fov:42},
  herbier: {track:'forest-picnic',eye:[14.06,5.83,-24.22],target:[13.04,3.81,-25.45],fov:35},
  petitCourrier: {track:'forest-picnic',eye:[16.11,2.97,-21.2],target:[12.19,2.45,-25.98],fov:37},
  posteRestante: {track:'forest-picnic',eye:[13.8,0.54,-18.28],target:[12.8,2.72,-25.44],fov:28},
  auPiedDuChene: {track:'forest-picnic',eye:[10.66,0.86,-17.76],target:[12.1,3.03,-26.08],fov:34},
  lectureEnsemble: {track:'forest-picnic',eye:[15.72,3.07,-16.2],target:[10.28,3.1,-26.76],fov:39},
  enLisiere: {track:'forest-picnic',eye:[19.4,2.12,-17.33],target:[13.53,3.14,-25.77],fov:31},
  gouterSurHerbe: {track:'forest-picnic',eye:[14.34,7.53,-17.47],target:[13.3,2.1,-25.55],fov:32},
  hulotte: {track:"forest-picnic",eye:[4.77,5.22,-22.96],target:[4.53,4.95,-27.6],fov:39},
  spectacles: {track:"forest-picnic",eye:[3.93,5.9,-24.94],target:[4.6,5.23,-27.46],fov:41},
  lecture: {track:"forest-picnic",eye:[5.17,4.46,-24.19],target:[4.6,4.27,-26.92],fov:32},
  lectrice: {track:"forest-picnic",eye:[6.61,6.42,-24.26],target:[4.63,4.81,-27.56],fov:44},
  veillee: {track:"forest-picnic",eye:[8.47,3.47,-20],target:[3.3,4.66,-28.34],fov:40},
  foyer: {track:"forest-picnic",eye:[11.43,2.56,-21.56],target:[10.95,3.04,-27.27],fov:51},
  enluminure: {track:"forest-picnic",eye:[10.99,1.61,-24.41],target:[10.58,2.45,-26.96],fov:39},
  grimoires: {track:"forest-picnic",eye:[14.33,1.72,-22.56],target:[13.15,1.32,-25.17],fov:38},
  mycologie: {track:"forest-picnic",eye:[12.53,6.4,-22.06],target:[10.54,4.01,-27.72],fov:39},
  fable: {track:"forest-picnic",eye:[7.01,2.95,-15.34],target:[9.37,3.53,-27.21],fov:36},
  somnolence: {track:"forest-picnic",eye:[18.44,2.7,-24.89],target:[18.91,2.55,-27.54],fov:35},
  clochette: {track:"forest-picnic",eye:[20.22,2.74,-25.98],target:[18.9,2.5,-27.56],fov:34},
  glands: {track:"forest-picnic",eye:[18.33,3.21,-22.34],target:[19.22,3.38,-27.73],fov:37},
  legende: {track:"forest-picnic",eye:[5.91,2.12,-17.12],target:[8.57,3.24,-27.26],fov:37},
  bois: {track:"forest-picnic",eye:[13.07,2.21,-13.83],target:[13.52,5.44,-30.92],fov:55},
};
for (const [name,view] of [...Object.entries(beachViews), ...Object.entries(firViews), ...Object.entries(clockViews), ...Object.entries(kitchenViews),
                            ...Object.entries(dollhouseViews), ...Object.entries(woodlandViews), ...Object.entries(lagoonViews), ...Object.entries(snowFamilyViews)]) {
  if (Object.hasOwn(views,name)) throw new Error('Duplicate inspection view '+name);
  views[name]=view;
}

for (const name of shots) if (!Object.hasOwn(views,name)) throw new Error('Unknown view '+name);
await mkdir(folder,{recursive:true});
const work = await mkdtemp(folder+'/.inspect-');

// Keep the normal loader, renderer, materials and race setup. Request the full quality
// path on SwiftShader. Intercept only the final draw to position the inspection camera.
function instrument(code,id) {
  if (!id.endsWith('/src/scene.js')) return;
  // --before uses the older inline camera choice from 485273b.
  const draw = /renderer\.render\(scene,\s*(?:camera|driverView \? perspective : overview)\);/g;
  if (code.match(draw)?.length!==1 || !code.includes('const software =')) throw new Error('Update the scene.js capture hook');
  return code.replace(/const software =[^;]*;/,'const software = false;')
    .replace(draw,'return { T, renderer, ...current };');
}

async function capture({driver,kit,track='breakfast',eye,target,fov,span,width,height,before,walls,horizon}) {
  const {createEngine} = await import('/src/engine.js');
  const {makeRaceRenderer} = await import('/src/scene.js');
  const engine = await createEngine(await fetch('/runtime/race.wasm'));
  engine.start({track, driver, bodyKit:kit, mode:'timeTrial', seed:27});
  const state = engine.step(0,{},width/height,true);
  if (kit && state.racers[0].bodyKit!==kit) throw Error('Missing body kit '+kit);
  const view = await makeRaceRenderer(document.querySelector('canvas'));
  await view.load(state,engine.catalog);
  const {T,renderer,scene,enclosures,keyLight,keyDirection=keyLight.position.clone().sub(keyLight.target.position),cars} = view.draw(state,0,true);
  if (!before) {
    const required = driver ? ['Crew-'+driver] : {
      'christmas-garden':['christmas-fir','ribbon-parcel','square-parcel','Skating pond','Snow bank','Skates'],
      'unicorn-bedroom':['bed-unicorn','floor-unicorn','Toy train','rails','bedroom-details'],
      'garage-workshop':['Workshop tools','garage-details','bicycle'],
      breakfast:['big-plate-pastry','second-plate-pastry','breakfast-details','kitchen-furniture'],
      'sandbox-square':['sand-bucket','park-edge','park-grove'],
      'forest-picnic':['picnic-basket','pinecone-east','pinecone-west','forest-edge','forest-grove']
    }[track] ?? [];
    for (const name of required) if (!scene.getObjectByName(name)) throw new Error('Missing model '+name);
  }
  // Show wall details or the outdoor panorama normally hidden from above.
  if ((walls || horizon) && !before) {
    const enclosureName = {breakfast:'kitchen-walls', 'garage-workshop':'workshop-walls',
      'unicorn-bedroom':'bedroom-walls'}[track];
    if (walls && !scene.getObjectByName('CockpitEnclosure-'+enclosureName)) throw new Error('Missing '+enclosureName);
    if (horizon && !enclosures.length) throw new Error('Missing panorama for '+track);
    for (const enclosure of enclosures) enclosure.visible=true;
  }
  // The overhead HUD is independent of the car groups. Its depth-free
  // ring otherwise cuts through the subject in side and rear close-ups.
  const heading = scene.getObjectByName('Solo heading');
  if (heading) heading.visible=false;
  const ratio = width/height;
  const camera = span ? new T.OrthographicCamera(-span/2,span/2,span/ratio/2,-span/ratio/2,.01,160)
    : new T.PerspectiveCamera(fov,ratio,.01,160);
  camera.position.fromArray(eye);
  camera.lookAt(...target);
  renderer.setPixelRatio(1);
  renderer.setSize(width,height,false);
  const focus = keyLight.target.position.fromArray(target);
  const radius = driver ? .75 : span ? span*.68 : Math.max(5,camera.position.distanceTo(focus)*.75);
  Object.assign(keyLight.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.mapSize.set(2048,2048);
  keyLight.shadow.bias = -.00012;
  keyLight.shadow.normalBias = driver ? .0012 : .008;
  keyLight.shadow.radius = 3;
  keyLight.position.copy(focus).add(keyDirection);
  renderer.toneMappingExposure = .83;
  scene.environmentIntensity = .57;
  scene.background = new T.Color('#0d1d49');
  if (driver) {
    const {pose,contact} = cars.get(state.racers[0].id);
    for (const n of scene.children) n.visible = !!n.isLight || n===pose || n===contact || n===keyLight.target;
    pose.position.set(0,0,0); pose.rotation.set(0,0,0);
    contact.position.set(0,.001,0); contact.rotation.set(-Math.PI/2,0,0);
    const floor = new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.43}));
    floor.rotation.x = -Math.PI/2; floor.receiveShadow = true;
    const rim = new T.DirectionalLight('#b9edff',1.8);
    rim.position.set(-1,1,1);
    keyLight.position.set(1.6,2,-.55);
    keyLight.shadow.radius = 6;
    scene.add(floor,rim);
    const sky = document.createElement('canvas');
    sky.width=960; sky.height=600;
    const ctx = sky.getContext('2d');
    const light=ctx.createRadialGradient(440,332,20,440,332,600);
    light.addColorStop(0,'#588cbd');light.addColorStop(.6,'#274c83');light.addColorStop(1,'#111a45');
    ctx.fillStyle=light;ctx.fillRect(0,0,960,600);
    scene.background=new T.CanvasTexture(sky);scene.background.colorSpace=T.SRGBColorSpace;
  } else {
    if (track==='unicorn-bedroom') keyLight.position.copy(focus).add(new T.Vector3(12,21,6));
    for (const {pose,contact} of cars.values()) pose.visible = contact.visible = false;
  }
  renderer.render(scene,camera);
  const data = renderer.domElement.toDataURL();
  const {drawCalls,triangles} = renderer.info.render;
  return {data,drawCalls,triangles};
}

let browser,server;
try {
  let root = web;
  if (before) {
    // Restore only the comparison resources in a disposable directory. Never switch branches.
    const input = execFileSync('git',['archive','485273b','web/src','web/public/models'],
      {cwd:web+'..',maxBuffer:32*1024*1024});
    execFileSync('tar',['xf','-'],{cwd:work,input});
    root = work+'/web/';
    await symlink(web+'node_modules',root+'node_modules');
    await symlink(web+'public/runtime',root+'public/runtime');
  }
  server = await createServer({root,configFile:false,cacheDir:work+'/cache',
    plugins:[{name:'inspection',enforce:'pre',transform:instrument,configureServer(s) {
      s.middlewares.use('/inspect.html',(_,res) => {
        res.setHeader('Content-Type','text/html');
        res.end('<!doctype html><link rel="icon" href="data:,"><canvas></canvas>');
      });
    }}],
    optimizeDeps:{entries:['src/scene.js','src/engine.js']},
    server:{host:'127.0.0.1',port:0,watch:null,forwardConsole:false}});
  await server.listen();
  browser = await chromium.launch({
    executablePath:process.env.CHROME_BIN || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  for (const name of shots) {
    const page = await browser.newPage({viewport:{width,height}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
    page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url());});
    await page.goto(server.resolvedUrls.local[0]+'inspect.html?renderer=webgl2');
    const {data,drawCalls,triangles} = await page.evaluate(capture,{...views[name],width,height,before});
    await page.close();
    if (errors.length) throw new Error(errors.join('\n'));
    if (!drawCalls || !triangles || data==='data:,') throw new Error('Empty frame '+name);
    const output = folder+'/'+name+'.png';
    await writeFile(output,Buffer.from(data.split(',')[1],'base64'));
    console.log(output,{drawCalls,triangles});
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(work,{recursive:true,force:true});
}
