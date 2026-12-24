import {souvenirBounds} from './route-souvenirs.js';
import {projectRoute,routeArrows,surfaceGap} from './route-preview.js';
import {surfaceSigns} from './route-surfaces.js';
import {tr} from './i18n.js';

// Freeze a leg only on request. Measure clearance on the 320 × 200
// illustration, including the larger rim around the current target.
function parkCar(length,pose,{plan,arrows,signs,gapToGround,motif},index,distance) {
  function room(x,y) {
    let gap=Math.min(x,320-x,y,200-y)-6;
    for (const [a,b] of arrows) gap=Math.min(gap,Math.hypot(x-a,y-b)-14);
    for (const [a,b] of signs) gap=Math.min(gap,Math.hypot(x-a,y-b)-22);
    for (const [i,[a,b]] of plan.pins.entries()) {
      const dx=Math.abs(x-a), dy=Math.abs(y-b);
      if (i===3) {
        // Distance to the rounded flag, including the outline of the halo.
        const corner=Math.hypot(Math.max(0,dx-16),Math.max(0,dy-12.5));
        gap=Math.min(gap,corner-(i===index?9:4));
      } else if (plan.sprint && i===1) {
        gap=Math.min(gap,Math.hypot(Math.max(0,dx-19),Math.max(0,dy-21)));
      } else {
        // On the sprint, the finish flag sits above the first gate.
        if (plan.sprint) gap=Math.min(gap,Math.hypot(Math.max(0,dx-18),Math.max(0,Math.abs(y-b+35)-16)));
        const radius=i===index ? 25 : i<index ? 18 : 22;
        gap=Math.min(gap,Math.hypot(dx,dy)-radius);
      }
    }
    if (motif) gap=Math.min(gap,Math.hypot(x-motif.x,y-motif.y)-motif.radius);
    return Math.min(gap,gapToGround(x,y,true));
  }

  // In step mode prefer a clear spot near the middle. A paused tour
  // must keep the exact distance, even at the centre of a gate.
  if (distance==null) {
    distance=length/2;
    let best=-Infinity;
    for (let d=18;d<=length-18;d+=2) {
      const {x,y}=pose(d);
      const score=Math.min(22,room(x,y))-.025*Math.abs(d-length/2);
      if (score>best) { best=score; distance=d; }
    }
  }
  const {x,y,angle}=pose(distance);
  const scaleAt=(u,v)=>Math.min(1,(room(u,v)-.5)/21);
  const scale=scaleAt(x,y);
  if (scale>=.64) return {x,y,angle,distance,scale};

  // Call out the position from a nearby free spot. Walk back from
  // the car and end the four-unit line just outside the printed sign.
  let nearest;
  // The gap beside a surface can be narrower than a 15° step.
  // Refine only when all coarse positions would hide a marking.
  for (const [step,count] of [[4,24],[1,144]]) {
    for (let r=24;r<=52;r+=step) for (let i=0;i<count;i++) {
      const dx=Math.cos(2*i*Math.PI/count), dy=Math.sin(2*i*Math.PI/count);
      const u=x+r*dx, v=y+r*dy, size=scaleAt(u,v);
      if (size<.64) continue;
      let trim=r;
      while (trim>0 && room(x+(trim-1)*dx,y+(trim-1)*dy)>=2) trim--;
      // Favour a line that reaches the actual stop. When a badge covers
      // it, use the nearest edge, breaking ties in favour of a short line.
      if (!nearest || trim<nearest.trim) {
        nearest={trim,x:u,y:v,angle,distance,scale:size,anchor:[x+trim*dx,y+trim*dy]};
        if (!trim) return nearest;
      }
    }
    if (nearest) return nearest;
  }
  return {x,y,angle,distance,scale:.64};
}

// Use the same scale and actual crossing points as the printed map.
// Each leg is measured in paper units, not in simulation time.
export function mapLegs(course,legs) {
  const plan=projectRoute(course);
  if (!plan || (!plan.sprint && (!Array.isArray(legs) || legs.length!==4))) return [];
  const sections=plan.sprint ? [course.sprintLeg] : legs;
  const gapToGround=surfaceGap(plan), motif=souvenirBounds(course);
  const arrows=routeArrows(plan,gapToGround);
  let obstacles;
  const result=[];
  for (const segment of sections) {
    if (!Array.isArray(segment) || segment.length<2 || !segment.every(p=>Number.isFinite(p?.x) && Number.isFinite(p?.y))) return [];
    const points=segment.map(plan.project);
    if (points.some(([x,y])=>!(x>=0 && x<=320 && y>=0 && y<=200))) return [];
    let length=0;
    const steps=[];
    for (let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], dx=points[i][0]-x, dy=points[i][1]-y;
      const span=Math.hypot(dx,dy);
      if (!span) continue;
      steps.push({x,y,dx,dy,span,start:length});
      length+=span;
    }
    if (!length) return [];
    function sample(distance) {
      const step=steps.find(s=>distance<=s.start+s.span) ?? steps.at(-1);
      const t=Math.min(1,Math.max(0,(distance-step.start)/step.span));
      return [step.x+t*step.dx,step.y+t*step.dy];
    }
    function pose(distance) {
      const [x,y]=sample(distance);
      // Look a little to either side of a bend for the wheel heading,
      // keeping the centre on the original polyline.
      const [a,b]=sample(distance-5), [u,v]=sample(distance+5);
      return {x,y,angle:Math.atan2(v-b,u-a)};
    }
    const index=result.length, crumbs=[];
    function addDot(x,y) {
      if (gapToGround(x,y,true)<=4 || arrows.some(([a,b])=>Math.hypot(a-x,b-y)<=11)) return;
      // Crossings can be off-centre. Keep two units for the dot beyond
      // the actual ink, including the current rim and the pin shadows.
      for (const [j,[a,b]] of plan.pins.entries()) {
        const dx=Math.abs(x-a), dy=y-b;
        if (j===3) {
          if (index===3) {
            // 44 × 37, centred half a unit below the flag, rx 6, stroke 6.
            if (Math.hypot(Math.max(0,dx-16),Math.max(0,Math.abs(dy-.5)-12.5))<11) return;
          } else if (dx<20 && dy>-14 && dy<18) return;
        } else if (plan.sprint && j===1) {
          if (dx<21 && Math.abs(dy)<23) return;
        } else {
          if (Math.hypot(dx,dy)<(j===index?27:21.5) || Math.hypot(dx,dy-3)<21) return;
          if (plan.sprint && dx<20 && Math.abs(dy+35)<18) return;
        }
      }
      crumbs.push([x,y]);
    }
    for (let d=26;d<length-26;d+=8) addDot(...sample(d));
    // Between close pins try the centre line first. In a tight bend
    // a two-unit shift keeps the whole dot inside the ten-unit road.
    if (!crumbs.length) {
      for (const offset of [0,2,-2]) {
        for (let d=22;!crumbs.length && d<length-22;d++) {
          const {x,y,angle}=pose(d);
          addDot(x-offset*Math.sin(angle),y+offset*Math.cos(angle));
        }
      }
    }
    function park(distance) {
      obstacles??={plan,arrows,signs:surfaceSigns(course,plan.project),gapToGround,motif};
      return parkCar(length,pose,obstacles,index,distance);
    }
    result.push({length,pose,points,crumbs,target:plan.pins[index],park});
  }
  return result;
}

const symbols={
  play:'M6 3L21 12L6 21Z', pause:'M5 4H10V20H5ZM14 4H19V20H14Z',
  step:'M3 4L16 12L3 20ZM17 4H21V20H17Z',
  end:'M3 4H21V20H3Z', replay:'M4 4V9H9L7 7A7 7 0 1 1 5 14H2A10 10 0 1 0 5 5Z'
};

// Only an explicit request starts a single pass. The illustration, car
// texture and leg highlight stay still while the compositor moves the car.
export function mapTour(panel,zoom,button,toy,calm) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const guide=document.createElementNS('http://www.w3.org/2000/svg','svg');
  guide.setAttribute('viewBox','0 0 320 200');
  guide.setAttribute('aria-hidden','true');
  guide.classList.add('map-guide');
  const layer=document.createElement('span');
  layer.className='map-scale';
  layer.append(toy);
  const reading=document.createElement('span');
  reading.className='map-reading';
  reading.setAttribute('role','status');
  button.after(reading);
  let legs=[],sprint,index=-1,frame,last,distance=0;
  const manual=()=>calm || reduced.matches;
  function target(i) {
    if (sprint) return tr('Arrivée à la porte 1');
    return i===3 ? tr('Arrivée') : tr('Porte')+' '+(i+1);
  }
  function label() {
    const done=index===legs.length;
    const [icon,title]=frame!=null ? ['pause','Pause'] : done ? ['replay','Revoir'] :
      manual() && index===legs.length-1 ? ['end','Retour'] :
      manual() ? ['step',target(index+1)] : ['play',index<0?'Aperçu':'Reprendre'];
    button.title=icon==='step' ? title : tr(title);
    button.setAttribute('aria-label',button.title+' · '+tr(icon==='end'?'Aperçu':'Mini-carte'));
    button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="'+symbols[icon]+'"/></svg><span></span>';
    button.lastElementChild.textContent=button.title;
  }
  function stop() {
    if (frame!=null) cancelAnimationFrame(frame);
    frame=last=undefined;
  }
  function reset() {
    stop();
    index=-1;
    distance=0;
    reading.textContent='';
    layer.remove();
    guide.remove();
  }
  function place({x,y,angle,scale=1}=legs[index].pose(distance)) {
    // Both axes use the 320-unit map width. WebKit rounds the small canvas
    // before percentage translations, magnifying the error near the edges.
    toy.style.transform='translate(calc('+x/3.2+'cqw - 50%),calc('+y/3.2+'cqw - 50%)) '+
      'rotate('+angle+'rad)'+(scale<1 ? ' scale('+scale+')' : '');
  }
  function park(at) {
    const parked=legs[index].park(at);
    // A manual stop can become the starting point of a later animation.
    distance=parked.distance;
    if (parked.anchor) {
      const line='<path d="M'+parked.anchor+'L'+parked.x+' '+parked.y+'"/>';
      guide.insertAdjacentHTML('afterbegin','<g class="map-tether">'+line+line+'</g>');
    }
    place(parked);
  }
  function pause() {
    if (frame==null) return;
    stop();
    park(distance);
    label();
  }
  function advance() {
    if (++index===legs.length) {
      stop();
      reading.textContent='';
      layer.remove();
      guide.remove();
      label();
      return;
    }
    const {crumbs,target:[x,y]}=legs[index];
    const ring=index===3 ? '<rect x="'+(x-22)+'" y="'+(y-18)+'" width="44" height="37" rx="6"/>' :
      '<circle cx="'+x+'" cy="'+y+'" r="22"/>';
    const dots=crumbs.map(([a,b])=>'<circle cx="'+a+'" cy="'+b+'" r="1.5"/>');
    // The printed pin is centred on the arch. A car may cross off-centre.
    // Change the enamel only when a new leg starts, never on each frame.
    const passed=legs.slice(0,index).map(({target:[a,b]})=>
      '<g class="map-passed" transform="translate('+a+' '+b+')">'+
      '<circle r="18"/><path d="M-8 0L-3 6L9 -7"/></g>');
    guide.innerHTML='<g class="map-crumbs">'+dots.join('')+'</g>'+passed.join('')+
      '<g class="map-rim">'+ring+'</g>'+ring;
    reading.textContent=target(index);
    if (!layer.isConnected) zoom.append(guide,layer);
    if (manual()) park();
  }
  function animate(now) {
    if (!panel.open || !zoom.isConnected) return reset();
    distance+=last==null ? 0 : .073*Math.min(80,now-last);
    last=now;
    if (distance>=legs[index].length) {
      distance-=legs[index].length;
      advance();
      if (index===legs.length) return;
    }
    place();
    frame=requestAnimationFrame(animate);
  }
  button.onclick=()=>{
    if (frame!=null) return pause();
    zoom.setAttribute('aria-pressed','false');
    if (index===legs.length) reset();
    if (manual()) {
      if (index===legs.length-1) reset();
      else advance();
    } else {
      if (index<0) advance();
      guide.querySelector('.map-tether')?.remove();
      place();
      frame=requestAnimationFrame(animate);
    }
    label();
  };
  // Park before the zoom button measures the car for keyboard centring.
  zoom.addEventListener('click',pause,{capture:true});
  function changeMotion() {
    // Keep the current leg and any zoom. Only a press can restart motion.
    if (frame!=null) pause();
    else if (legs.length) label();
  }
  reduced.addEventListener('change',changeMotion);
  function closeTour() {
    // A previous use of this dialog can still have a queued close event.
    // Only the tour that still owns the open panel should keep listening.
    if (panel.open && panel.contains(zoom)) return;
    panel.removeEventListener('close',closeTour);
    reduced.removeEventListener('change',changeMotion);
    reset();
  }
  panel.addEventListener('close',closeTour);
  return (course,segments)=>{
    reset();
    legs=course && toy ? mapLegs(course,segments) : [];
    sprint=!!course?.sprintLeg;
    button.hidden=!legs.length;
    if (!button.hidden) label();
  };
}
