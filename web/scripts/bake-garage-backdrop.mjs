// The Apple and Web galleries draw these stencils on the same 512 × 384
// ground. One paint operation per layer, with even-odd holes. Keep the
// original radial lighting, the shadow and the plate itself in the renderers.
import {ShapeUtils,Vector2} from 'three';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const file = new URL('../../Sources/TurboMiette/GarageBackdrop.json',import.meta.url);
const roundPaths=paths=>paths.map(path=>path.map(v=>Math.round(v*10)/10));
function polar(cx,cy,n,radius,ry=1,offset=0) {
  return Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n+offset;
    const r=typeof radius==='function' ? radius(i) : radius;
    return [cx+Math.sin(a)*r,cy-Math.cos(a)*r*ry];
  }).flat();
}
const ellipse=(x,y,rx,ry)=>polar(x,y,8,rx,ry/rx);
const star=(x,y,r)=>polar(x,y,10,i=>i%2?r*.46:r);
const sparkle=(x,y,r)=>polar(x,y,8,i=>i%2?r*.28:r,1.28);
const heart=[0,15,-15,1,-17,-5,-16,-11,-12,-15,-7,-16,-3,-15,0,-11,3,-15,7,-16,12,-15,16,-11,17,-5,15,1];
const paw=[[-9,6,-7,2,-3,-3,3,-3,7,2,9,6,8,9,4,10,0,9,-4,10,-8,9],
  ...[-1,1].flatMap(d=>[ellipse(d*4,-9,3,4),ellipse(d*10,-4,2.4,3.3)])];

// A toy-size enamel pin on the team's pennant. Silhouettes echo the
// bonnet, helmet or passenger, independently of the selected paint.
const drivers={};
function pin(id,halo,accent,foil,...paths) {
  const mark=paths.map(path=>path.map((v,i)=>v+(i%2?36:46)));
  drivers[id]={halo,accent,foil,mark:roundPaths(mark)};
}
pin('rita',['FFA277','9D314E','241240'],'FF5360','FFDF81',
  [-16,13,-8,10,-3,5,-1,-2,1,-6,5,-9,11,-7,14,-4,14,1,11,7,5,12,-3,15,-11,15],
  [4,-12,8,-14,7,-18,11,-17,12,-12,17,-10,17,-6,11,-9],
  [5,-5,7,-5,6,0,1,5,3,0]);
pin('bob',['70F5EE','12669E','0B173F'],'42D8EC','C0FFEE',
  [-18,0,-15,-6,-10,-9,-3,-9,3,-5,6,1,9,3,13,1,12,-4,8,-8,14,-8,16,-5,20,-9,20,-3,17,0,16,5,12,9,5,12,-6,12,-14,9,-18,5],
  ellipse(-10,1,2.2,2.2),[-8,-12,-13,-16,-10,-18,-6,-16,-5,-13,-3,-17,2,-17,3,-15,-3,-12]);
pin('papi',['FFD48D','A65334','2C1736'],'F99E42','FFF1B9',
  [-19,0,-14,2,-10,-1,-6,-5,-2,-5,0,-2,2,-5,6,-5,10,-1,14,2,19,0,16,6,10,9,4,8,0,5,-4,8,-10,9,-16,6],
  [-14,-8,-10,-16,9,-16,14,-8,8,-10,-8,-10]);
pin('gigi',['CFFF83','248476','0B2246'],'B7E95C','F2FFC3',
  polar(0,0,32,i=>[18,18,13,13][i%4],1,-Math.PI/32),polar(0,0,6,7));
pin('prune',['FC9BEE','863A9F','201341'],'F27BE5','FFF2A1',
  [-18,-1,18,-16,-2,4],[-1,7,19,-13,10,16],[-5,6,0,10,-5,14]);
pin('baron',['FFDA8E','855082','24163E'],'F6BB4F','FFF0B0',
  [-18,-10,-8,-3,0,-15,8,-3,18,-10,14,8,-14,8],[-12,11,12,11,11,15,-11,15],polar(0,1,4,4));
pin('lola',['FFA6DF','564CB2','181443'],'FF74BC','9DFFF7',star(0,1,19),star(0,1,9));
pin('malia',['F3B7FF','5946AA','1D1244'],'C392FF','FFD076',
  heart.map(v=>v*1.13),...paw.map(path=>path.map(v=>v*.77)));

// Cast the printed pins into the two steering wheels. Each group starts
// with its outline and lists its cutouts. Use the rounded print coordinates
// so the Swift and Blender models share the exact same indexed cap.
function cast(id,...groups) {
  const team=drivers[id], rings=team.mark.map(path=>{
    const ring=[];
    for(let i=0;i<path.length;i+=2) ring.push(new Vector2(path[i]-46,36-path[i+1]));
    return ring;
  });
  const order=groups.flat();
  if(order.length!==rings.length || rings.some((_,i)=>!order.includes(i)))throw Error(id);
  const mark=[],faces=[];
  let start=0;
  for(const group of groups) {
    const [outer,...holes]=group.map((index,i)=>{
      const ring=rings[index];
      if(ShapeUtils.isClockWise(ring)!==(i>0)) ring.reverse();
      mark.push(ring.flatMap(p=>[p.x+46,36-p.y]));
      return ring;
    });
    const triangles=ShapeUtils.triangulateShape(outer,holes);
    const count=group.reduce((sum,i)=>sum+rings[i].length,0);
    if(triangles.length!==count-2+2*holes.length)throw Error(id+' incomplete cap');
    faces.push(...triangles.map(t=>t.map(i=>i+start)));
    start+=count;
  }
  team.mark=roundPaths(mark);
  // Fit inside a 13.5 mm radius. Store millimetres per stencil unit.
  team.horn={scale:Math.floor(1350/Math.max(...rings.flat().map(p=>p.length())))/100,faces};
}
cast('rita',[0,2],[1]);
cast('bob',[0,1],[2]);
cast('papi',[0],[1]);
cast('gigi',[0,1]);
cast('prune',[0],[1],[2]);
cast('baron',[0,2],[1]);
cast('lola',[0,1]);
cast('malia',[0,1,2,3,4,5]);

const layers=[];
const layer=(ink,alpha,...paths)=>layers.push(paths.length?{ink,alpha,paths:roundPaths(paths)}:{ink,alpha});
// A sweep of light on the cyclorama. Extend the artwork out of frame
// at the sides for the wide cards in the Apple collection.
layer('accent',.095,[-400,238,840,-158,840,-24,-400,296]);
layer('FFFFFF',.047,[-400,304,840,-10,840,8,-400,313]);
layer('111632',.29,[-400,248,912,248,912,400,-400,400]);
layer('accent',.24,[-400,246,912,246,912,248,-400,248]);
layer('FFFFFF',.15,[-400,248,912,248,912,249,-400,249]);
// A curved two-row chequered ribbon, receding behind the model.
const ribbon=(x,row)=>[x+row*5,183-.22*(x-256)-.00049*(x-256)**2+row*21];
const checks=[];
for(let x=-206,n=0;x<735;x+=21,n++){
  const y=n%2;
  checks.push([...ribbon(x,y),...ribbon(x+21,y),...ribbon(x+21,y+1),...ribbon(x,y+1)]);
}
layer('accent',.24,...checks);
layer('foil',.57,...[[99,81,4],[130,43,2],[29,143,6],[408,96,4],[468,167,5],[380,49,2],[483,144,2],[62,126,2]].map(p=>sparkle(...p)));
// Double piping, velvet inside and a single diagonal reflection.
const pennant=(d,b)=>[17+d,-1,75-d,-1,75-d,54-b,46,72-b,17+d,54-b];
layer('060C31',.43,pennant(-2,-5));
layer('foil',.84,pennant(0,0));
layer('20143A',.87,pennant(2,3));
layer('accent',.57,pennant(4,6));
layer('FFFFFF',.16,[21,0,71,0,71,9,21,37]);
layer('foil',1);

export const artwork={drivers,layers};

if(process.argv[1]===fileURLToPath(import.meta.url)){
  await writeFile(file,JSON.stringify(artwork)+'\n');
  console.log('GarageBackdrop.json',Object.keys(drivers).length,'drivers',layers.length,'layers');
}
