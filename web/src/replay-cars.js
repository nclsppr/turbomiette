// Top views of the die-cast cars in WorldArt and MaliaCarArt. +X is forward.
// The outline identifies the seat. Paint, crew and accessories belong to the car.
const ink='#081639', paper='#f5fbff', glass='#80e4ff', cream='#fff2c9';

function lampPosition(id) {
  return id==='gigi'?7:id==='bob'?8:9;
}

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

  // Simplify the transfers in bonnet_art.py for the 32 × 24 silhouette.
  // Keep them on the body, between the cockpit, lamps and optional kit.
  function transfer(fill,points,side=1) {
    ctx.beginPath();
    ctx.moveTo(points[0],side*points[1]);
    for (let i=2;i<points.length;i+=2) ctx.lineTo(points[i],side*points[i+1]);
    ctx.closePath();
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
  // A narrow enamel lip on the cast body. Clip it to the actual bonnet,
  // including the tapered noses, without touching either seat outline.
  // Papi's roof reaches both sills. Glaze the roof itself below and
  // leave the thin band of team paint around it intact.
  if (id!=='papi') {
    const edge=id==='gigi'?5:id==='baron'?6:6.5;
    ctx.save();
    ctx.clip();
    box('#ffffff70',-11,-edge,22,.7);
    box('#08163955',-11,edge-.8,22,.8);
    ctx.restore();
  }

  for (const side of [-1,1]) {
    for (const axle of [-6.5,6.5]) {
      const wide=id==='gigi' || (id==='rita' && axle<0);
      const w=wide?6:5, h=wide?4:2.6;
      box(ink,axle-w/2,side*6-h/2,w,h,.8);
      box('#657294',axle-w/2+.7,side*6-h/2+.4,w-1.4,.7);
      for (const x of [-1,1]) box('#35415f',axle+x-.22,side*6-h/2+.25,.44,h-.5);
    }
    const light=lampPosition(id);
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
      // Mint paw pads on Pampy's studs, hearts on Malia's.
      for (const x of [4.6,7.4]) {
        dot('#42f6b8',x-.25,-3,.65);
        for (const y of [-3.55,-3,-2.45]) dot(cream,x+.48,y,.25);
        transfer(cream,[x-.9,2.6, x-.5,2.15, x,2.15, x+.9,3, x,3.85, x-.5,3.85, x-.9,3.4, x-.5,3]);
      }
      break;
    case 'lola':
      box('#ffe43b',2,-2,8,3);
      box('#ff2fa8',-10,-1.1,20,2.5);
      box(ink,-7,-4.6,11,9.2,[4,2,2,4]);
      box(glass,1,-3.7,2,7.4,1);
      dot('#ffe43b',-3,0,3);
      box('#19d9f4',-6,-.6,6,1.2);
      dot('#de0e6e',6.5,0,2.45);
      dot(cream,6.5,0,2.05);
      transfer('#de0e6e',[8.6,0, 7.3,.6, 7.1,2, 6.2,1, 4.8,1.25, 5.45,0, 4.8,-1.25, 6.2,-1, 7.1,-2, 7.3,-.6]);
      transfer('#ffcc29',[8,0, 7,.4, 6.95,1.4, 6.3,.62, 5.3,.85, 5.85,0, 5.3,-.85, 6.3,-.62, 6.95,-1.4, 7,-.4]);
      break;
    case 'rita':
      box(ink,-8,-4.5,8.5,9,[4,1,1,4]);
      box(glass,-1.8,-3.6,1.4,7.2);
      box('#263558',2,-2.2,4.5,4.4,.8);
      box('#d7e9f4',2,-1.8,3.5,3.6,.6);
      // The outer pair sits further back on Rita’s tapered nose.
      for (const side of [-1,1]) {
        transfer('#910c1a',[1,3.9, 3,2.25, 3.2,2.8, 4.6,2.25, 5.4,3.15, 4.4,4],side);
        transfer('#ffc012',[1.7,3.65, 2.9,2.7, 3.1,3.15, 4.5,2.65, 5,3.15, 4.3,3.65],side);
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
      dot('#142985',7.5,0,1.55);
      dot('#82fff8',7.6,0,1.12);
      dot(paper,7.1,-.44,.46);
      for (const side of [-1,1]) {
        dot('#142985',6.35,side*1.7,.7);
        dot('#82fff8',6.35,side*1.7,.4);
      }
      break;
    case 'papi':
      box(ink,-9,-5.3,18,10.6,2);
      box(cream,-8.5,-4.7,13,9.4,1.7);
      box(paper,-7.3,-4.6,10.6,.7,.35);
      box('#d89952',-7.3,3.9,10.6,.7,.35);
      // Winged pilot roundel and biscuit chevrons on the roof.
      for (const side of [-1,1]) {
        for (let i=0;i<3;i++) box(i===1?'#1e4265':'#ffc455',-7.5+i,side*(2.6-i)-.4,5-i,.8);
        transfer('#682611',[1,3, 2.3,3, 3.8,0, 2.5,0],side);
      }
      dot('#1e4265',-1.5,0,2.85);
      dot('#ffc455',-1.5,0,2.15);
      dot(cream,-1.5,0,1.45);
      for (const y of [-4,.5]) box(glass,5.4,y,2.6,3.5,.5);
      break;
    case 'gigi':
      box(ink,-6,-3.6,9,7.2,1.8);
      for (const x of [-5,1]) box('#f4f7fa',x,-4,1.3,8,.5);
      box('#ff9b2a',-3.3,-1.8,3.6,3.6,1.8);
      // Gigi’s four lenses share a straight bar above the bonnet.
      box(ink,4.3,-4.3,2.4,8.6,.9);
      for (const y of [-3,-1,1,3]) dot('#f2ffcf',5.5,y,.78);
      transfer('#1b2c53',[6.65,0, 7.2,-1.15, 8.45,-1.15, 9,0, 8.45,1.15, 7.2,1.15]);
      dot('#ff8320',7.85,0,.89);
      dot(ink,7.85,0,.41);
      break;
    case 'prune':
      box(ink,-7,-4.6,11,9.2,[1,4,4,1]);
      box('#b8ed27',-6,-3.6,3.5,7.2);
      box(glass,.7,-3,2.1,6,[0,2,2,0]);
      box('#6ceaff',-11,-7.4,2.4,14.8,.6);
      for (const side of [-1,1]) {
        transfer('#2e0c4d',[4,2.2, 6.9,.4, 6.6,1.6, 9,.65, 5.35,3.95, 5.6,2.85, 4,3.9],side);
        transfer('#47f4ff',[4.25,2.4, 6.5,.98, 6.25,2.05, 7.8,1.53, 5.8,3.3, 6,2.22, 4.25,3.35],side);
      }
      break;
    default: // Baron
      box(cream,-10,-.9,20,1.8);
      box(ink,-7,-4.5,12,9,4.5);
      box(glass,1,-3,2.4,6,1.2);
      box(cream,-5,-3.5,4.5,7,2);
      transfer('#902338',[5.2,-2, 7.1,-2, 8.9,0, 7.1,2, 5.2,2]);
      transfer('#ffda62',[5.85,-1.5, 6.5,-.6, 5.6,0, 6.5,.6, 5.85,1.5, 7.5,1.1, 7.5,-1.1]);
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

// Keep the spray tied to the ground. The exhaust is fixed to the car,
// so it can still be lit over a jump. No oscillation when paused or seeking.
function exhaust(ctx) {
  for (const side of [-1,1]) {
    const y=side*3;
    ctx.beginPath();
    ctx.moveTo(-9,y-2.2);
    ctx.lineTo(-16,y-1.8);
    ctx.lineTo(-22,y);
    ctx.lineTo(-16,y+1.8);
    ctx.lineTo(-9,y+2.2);
    ctx.closePath();
    ctx.strokeStyle=ink;
    ctx.lineWidth=1.8;
    ctx.stroke();
    ctx.fillStyle='#71f8ff';
    ctx.fill();
    ctx.fillStyle='#ffffd6';
    ctx.fillRect(-17,y-.75,7,1.5);
  }
}

function stopLights(ctx,car) {
  // One long repeater over the luggage or wing, two separate stock lamps.
  const strip=car.bodyKit==='raid' || car.bodyKit==='sprint';
  const x=strip ? -11 : -lampPosition(car.driverID);
  const height=strip ? 7 : 3.6;
  for (let y=strip ? 0 : -3;y<=3;y+=6) {
    ctx.fillStyle='#951036';
    ctx.fillRect(x-2,y-height/2-.6,4,height+1.2);
    ctx.fillStyle='#ff315c';
    ctx.fillRect(x-1.65,y-height/2,3.3,height);
    ctx.fillStyle=cream;
    ctx.fillRect(x-.7,y-height/2+.5,1.4,height-1);
  }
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
  return (ctx,i,position,heading,pose,lift=0)=>{
    ctx.save();
    ctx.translate(...position);
    if (cars[i].seat==null) ctx.scale(.78,.78);
    if (lift>0) {
      // Displace only the shadow. The centre stays on the recorded path.
      const height=Math.min(1,lift);
      ctx.save();
      ctx.translate(3*height,2+9*height);
      ctx.rotate(-heading);
      ctx.fillStyle='#070e35a8';
      ctx.beginPath();
      ctx.roundRect(-11,-6,22,12,5);
      ctx.fill();
      ctx.restore();
    }
    ctx.rotate(-heading);
    if (pose?.boosting) exhaust(ctx);
    if (bg) ctx.drawImage(sheet,i*w*scale,0,w*scale,h*scale,-w/2,-h/2,w,h);
    else paintCar(ctx,cars[i]);
    if (pose?.braking) stopLights(ctx,cars[i]);
    ctx.restore();
  };
}
