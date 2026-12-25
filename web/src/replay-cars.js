// Top views of the die-cast cars in WorldArt and MaliaCarArt. +X is forward.
// The outline identifies the seat. Paint, crew and accessories belong to the car.
const ink='#081639', paper='#f5fbff', glass='#80e4ff', cream='#fff2c9';

export function paintCar(ctx,{driverID:id,colour,seat,rim,bodyKit}) {
  function box(fill,x,y,w,h,r=0) {
    ctx.fillStyle=fill;
    if (!r) { ctx.fillRect(x,y,w,h); return; }
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function dot(fill,x,y,r) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=fill;
    ctx.fill();
  }

  ctx.beginPath();
  if (id==='rita' || id==='prune') {
    const nose=id==='rita'?3.5:5;
    ctx.moveTo(-11,-6.5);
    ctx.lineTo(-3,-6.5);
    ctx.lineTo(11,-nose);
    ctx.lineTo(11,nose);
    ctx.lineTo(-3,6.5);
    ctx.lineTo(-11,6.5);
    ctx.closePath();
  } else if (id==='bob') ctx.roundRect(-10,-6.5,20,13,6.5);
  else if (id==='papi') ctx.roundRect(-11,-6.5,22,13,2);
  else if (id==='gigi') ctx.roundRect(-9,-5,18,10,4);
  else if (id==='malia') ctx.roundRect(-10,-6.5,20,13,1);
  else if (id==='baron') ctx.roundRect(-11,-6,22,12,[6,4,4,6]);
  else ctx.roundRect(-11,-6.5,22,13,[3,5,5,3]);
  // Carry the seat outline around the kit, including the narrow buggy.
  if (bodyKit==='raid' || bodyKit==='sprint') {
    const rear=bodyKit==='raid' ? 5 : 7.5;
    ctx.roundRect(-12,-rear,3,2*rear,.6);
    ctx.roundRect(-3.5,-7,7,14,.5);
    ctx.roundRect(9,-5,3,10,.6);
  }
  ctx.lineJoin='round';
  ctx.strokeStyle=ink;
  ctx.lineWidth=seat==null?4:7;
  ctx.stroke();
  ctx.strokeStyle=rim;
  ctx.lineWidth=seat==null?2:4;
  ctx.stroke();
  ctx.fillStyle=colour;
  ctx.fill();

  for (const side of [-1,1]) {
    for (const axle of [-6.5,6.5]) {
      const wide=id==='gigi' || (id==='rita' && axle<0);
      const w=wide?6:5, h=wide?4:2.6;
      box(ink,axle-w/2,side*6-h/2,w,h,.8);
      box('#495577',axle-w/2+.7,side*6-h/2+.4,w-1.4,.7);
    }
    const light=id==='gigi'?7:id==='bob'?8:9;
    if (id!=='gigi' && id!=='rita') dot(cream,light,side*3,1);
    dot('#ff544c',-light,side*3,.95);
  }

  switch (id) {
    case 'malia':
      // Pampy sits to Malia's left. Leave the six studs visible on the hood.
      box(ink,-6,-5.5,9,11,2);
      for (const side of [-1,1]) box('#3fe5a8',-6,side*5.5-.7,9,1.4,.5);
      dot('#ff791a',-1.5,-2.5,2.2);
      for (const y of [-4,-1]) dot('#ae451b',-2.7,y,.9);
      dot('#fff2c9',.1,-2.5,.85);
      dot('#ffd765',-1.5,2.5,2.35);
      box('#fff7b4',-2.8,1.2,2.2,.9,.4);
      for (const x of [4.6,7.4]) for (const y of [-3,0,3]) {
        dot('#09144380',x,y+.4,1.15);
        dot('#ffffff9c',x,y-.25,1);
      }
      break;
    case 'lola':
      box('#ffe43b',2,-2,8,3);
      box('#ff2fa8',-10,-1.1,20,2.5);
      box(ink,-7,-4.6,11,9.2,[4,2,2,4]);
      box(glass,1,-3.7,2,7.4,1);
      dot('#ffe43b',-3,0,3);
      box('#19d9f4',-6,-.6,6,1.2);
      break;
    case 'rita':
      box(ink,-8,-4.5,8.5,9,[4,1,1,4]);
      box(glass,-1.8,-3.6,1.4,7.2);
      box('#263558',2,-2.2,4.5,4.4,.8);
      box('#d7e9f4',2,-1.8,3.5,3.6,.6);
      // The outer pair sits further back on Rita’s tapered nose.
      for (const side of [-1,1]) {
        dot(ink,7.9,side*1.15,1.18);
        dot('#fff6ba',7.9,side*1.15,.82);
        dot(ink,6.5,side*3.3,1.18);
        dot('#fff5b9',6.5,side*3.3,.82);
      }
      break;
    case 'bob':
      box(ink,-8,-5,14,10,5);
      box('#2465a1',-6,-4,10,8,4);
      box(glass,-4,-3.7,6,1.7,.8);
      dot(paper,2.8,-1.3,.9);
      break;
    case 'papi':
      box(ink,-9,-5.3,18,10.6,2);
      box(cream,-8.5,-4.7,13,9.4,1.7);
      for (const x of [-6,-3,0]) box('#e6b974',x,-3,1,6);
      for (const y of [-4,.5]) box(glass,5.4,y,2.6,3.5,.5);
      break;
    case 'gigi':
      box(ink,-6,-3.6,9,7.2,1.8);
      for (const x of [-5,1]) box('#f4f7fa',x,-4,1.3,8,.5);
      box('#ff9b2a',-3.3,-1.8,3.6,3.6,1.8);
      // Gigi’s four lenses share a straight bar above the bonnet.
      box(ink,4.3,-4.3,2.4,8.6,.9);
      for (const y of [-3,-1,1,3]) dot('#f2ffcf',5.5,y,.78);
      break;
    case 'prune':
      box(ink,-7,-4.6,11,9.2,[1,4,4,1]);
      box('#b8ed27',-6,-3.6,3.5,7.2);
      box(glass,.7,-3,2.1,6,[0,2,2,0]);
      box('#6ceaff',-11,-7.4,2.4,14.8,.6);
      break;
    default: // Baron
      box(cream,-10,-.9,20,1.8);
      box(ink,-7,-4.5,12,9,4.5);
      box(glass,1,-3,2.4,6,1.2);
      box(cream,-5,-3.5,4.5,7,2);
  }
  // Condense the silhouettes from KitProfiles into the 32 × 24 sprite.
  // Keep the team's paint and the seat outline visible between the axles.
  if (bodyKit==='raid') {
    const orange='#ff6533', ivory='#fff0cf';
    // Strapped luggage behind the cockpit and steps between the wheels.
    box(ink,-12.5,-5.1,3,10.2,.8);
    box(orange,-12.3,-4.8,2.5,9.6,.6);
    for (const side of [-1,1]) {
      box(ivory,-12.3,side*3-.4,2.5,.8);
      box(orange,-3.4,side*6.9-.5,6.8,1,.4);
      box(ivory,-2.4,side*7.2-.2,4.8,.4);
    }
    // Four recessed rally lights, in two pairs either side of the grille.
    box(orange,9,-5.5,3.5,11,.8);
    box(ink,9.7,-4.9,2.1,9.8,.7);
    for (const y of [-3.6,-1.2,1.2,3.6]) dot(ivory,10.75,y,.9);
  } else if (bodyKit==='sprint') {
    const cobalt='#235aca', aqua='#48eedc';
    box(cobalt,-12.5,-7.5,3.8,15,.7);
    box(aqua,-12,-7,.8,14);
    box(cobalt,10,-6,1.9,12,.6);
    box(aqua,11.3,-5.5,.6,11);
    for (const side of [-1,1]) {
      box(aqua,-12.5,side*7.4-.5,5,1,.4);
      box(aqua,-11.4,side*4.5-.5,2.7,1);
      box(cobalt,-3.5,side*6.9-.5,7,1,.4);
    }
  } else return;
  // The rear strip sits on the luggage lid or wing, as in car-lights.js.
  box(ink,-12,-2.4,2,4.8,.6);
  box('#e92246',-11.6,-2,1.2,4,.35);
}

// Rasterise the whole grid once, only for an opened replay. A threefold
// sampling leaves room for rotations on the double-resolution canvas.
const w=32,h=24,scale=3;
export function replayCars(cars) {
  const sheet=document.createElement('canvas');
  sheet.width=cars.length*w*scale;
  sheet.height=h*scale;
  const bg=sheet.getContext('2d');
  if (bg) {
    bg.scale(scale,scale);
    bg.translate(w/2,h/2);
    for (const car of cars) {
      paintCar(bg,car);
      bg.translate(w,0);
    }
  }
  return (ctx,i,position,heading)=>{
    ctx.save();
    ctx.translate(...position);
    ctx.rotate(-heading);
    if (cars[i].seat==null) ctx.scale(.78,.78);
    if (bg) ctx.drawImage(sheet,i*w*scale,0,w*scale,h*scale,-w/2,-h/2,w,h);
    else paintCar(ctx,cars[i]);
    ctx.restore();
  };
}
