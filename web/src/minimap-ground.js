// Tiny, stationary landmarks under the route. Work in map pixels, with
// the same projection as the gates, even on the three alternate layouts.
const paints={
  jam:['#ed2867','#ffb4cd'],coffee:['#a95325','#ffc480'],oil:['#7953cc','#c8b3ff'],
  ice:['#238fcd','#72f5ff'],toast:['#ed862e','#ffd683'],ruler:['#d9891a','#ffcf64'],
  wood:['#ae602b','#ffbe68'],cloth:['#9d4074','#f99bc5']
};

// Some hazards lie almost entirely under the highlighted segment or
// its gate. Give each a silhouette beside the line, joined to the real
// patch. The offsets are in fixed 256 × 176 map units, like the numbers.
const signs={
  jam:[8,30,'M0-6C18-10 8 10 0 11C-8 10-18-10 0-6Z','M-7-11L-2-10L0-13L2-10L7-11L3-6H-3Z'],
  coffee:[-33,18,'M-10-8H7V-6H12V2H6Q3 7-1 7Q-10 7-10-4ZM7-3V-1H9V-3ZM-12 8H11V11H-12Z','M-7-5H4V-2H-7Z'],
  oil:[-35,4,'M0-13Q9-2 9 2A9 9 0 1 1-9 2Q-9-2 0-13Z','M-6 1H-3Q-3 5 1 5V8Q-6 8-6 1Z'],
  ice:[23,-34,'M-2-12H2V-4L9-8L11-5L4 0L11 5L9 8L2 4V12H-2V4L-9 8L-11 5L-4 0L-11-5L-9-8L-2-4Z']
};

const signRadius=14;

function sign(ctx,kind,rim,x,y,occupied,mask) {
  const [dx,dy,icon,glint]=signs[kind];
  const stem=new Path2D();
  stem.moveTo(x,y);
  stem.lineTo(x+dx,y+dy);
  ctx.strokeStyle=rim;
  ctx.lineWidth=3;
  ctx.stroke(stem);
  occupied?.push([x+dx,y+dy,signRadius]);
  if (mask) {
    mask.moveTo(x+dx+signRadius,y+dy);
    mask.arc(x+dx,y+dy,signRadius,0,2*Math.PI);
  }
  ctx.translate(x+dx,y+dy);
  ctx.fillStyle='#091443';
  const disc=new Path2D();
  disc.arc(0,0,signRadius,0,Math.PI*2);
  ctx.fill(disc);
  ctx.fillStyle=rim;
  ctx.fill(new Path2D(icon));
  if (glint) {
    ctx.fillStyle=kind==='jam'?'#a6ed62':paints[kind][0];
    ctx.fill(new Path2D(glint));
  }
}

// The close-up replay uses the same ground without the map’s fixed-size signs.
export function drawGround(ctx,course,point,scale,{occupied,mask,markers=true}={}) {
  const room=course.trackID ?? course.id;
  for (const {kind,center,size,rotation} of course.mapSurfaces ?? []) {
    if (!Object.hasOwn(paints,kind)) continue;
    const [x,y]=point(center), w=size.x*scale, h=size.y*scale;
    if (![x,y,w,h,rotation].every(Number.isFinite) || w<=0 || h<=0) continue;
    const [base,rim]=paints[kind];
    const rug=kind==='cloth' && room==='unicorn-bedroom';
    const root=kind==='wood' && room==='forest-picnic';
    const shape=new Path2D();
    if (rug || ['jam','coffee','oil'].includes(kind)) shape.ellipse(0,0,w/2,h/2,0,0,2*Math.PI);
    else shape.roundRect(-w/2,-h/2,w,h,root ? 8 : kind==='ice' ? 5 : 2);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(-rotation);
    ctx.fillStyle=base;
    ctx.fill(shape);
    ctx.lineWidth=3;
    ctx.strokeStyle=rim;
    ctx.stroke(shape);
    if (rug) {
      const detail=new Path2D();
      // The star on the bedroom rug.
      for (let i=0;i<10;i++) {
        const angle=i*Math.PI/5, r=Math.min(w,h)*(i%2 ? .16 : .35);
        detail.lineTo(Math.sin(angle)*r,-Math.cos(angle)*r);
      }
      ctx.fillStyle='#ffe397';
      ctx.fill(detail);
    } else if (kind==='cloth') {
      const detail=new Path2D();
      // Five by three checks on the picnic blanket.
      ctx.fillStyle='#df8697';
      for (let i=0;i<5;i++) for (let j=i%2;j<3;j+=2) {
        detail.rect((i/5-.5)*w,(j/3-.5)*h,w/5,h/3);
      }
      ctx.fill(detail);
    } else if (kind==='wood' || kind==='ice') {
      const detail=new Path2D();
      // End bands on the bridge, two grain lines on the root and
      // diagonal skate marks on the ice.
      for (const side of [-1,1]) {
        const u=side*w*.32, v=side*h*.26;
        if (root) {
          detail.moveTo(-w*.25,v);
          detail.lineTo(w*.25,v);
        } else {
          const tilt=kind==='ice' ? w*.12 : 0;
          detail.moveTo(u+tilt,-h*.30);
          detail.lineTo(u-tilt,h*.30);
        }
      }
      ctx.stroke(detail);
    }
    ctx.restore();
    if (markers && Object.hasOwn(signs,kind)) {
      ctx.save();
      sign(ctx,kind,rim,x,y,occupied,mask);
      ctx.restore();
    }
  }
}
