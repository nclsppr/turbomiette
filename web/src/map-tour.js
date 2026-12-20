import {projectRoute,routeArrows} from './route-preview.js';
import {tr} from './i18n.js';

// Use the same scale and actual crossing points as the printed map.
// Each leg is measured in paper units, not in simulation time.
export function mapLegs(course,legs) {
  const plan=projectRoute(course);
  if (!plan || (!plan.sprint && (!Array.isArray(legs) || legs.length!==4))) return [];
  const sections=plan.sprint ? [course.sprintLeg] : legs;
  const arrows=routeArrows(plan);
  const gap=(marks,x,y)=>Math.min(...marks.map(([a,b])=>Math.hypot(a-x,b-y)));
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
    // Park near the middle in step mode, clear of the printed signs.
    let park=length/2, best=-Infinity;
    const crumbs=[];
    for (let d=26;d<length-26;d+=4) {
      const [x,y]=sample(d), space=gap(arrows,x,y);
      if ((d-26)%8===0 && space>11) crumbs.push([x,y]);
      const score=Math.min(17,space-10,gap(plan.pins,x,y)-21)-.05*Math.abs(d-length/2);
      if (score>best) { best=score; park=d; }
    }
    result.push({length,pose,points,park,crumbs,target:plan.pins[result.length]});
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
  const reading=document.createElement('span');
  reading.className='map-reading';
  reading.setAttribute('role','status');
  button.after(reading);
  let legs=[],sprint,index=-1,frame,last,distance=0;
  // The map gives the canvas 10% of its width and preserves its aspect ratio.
  const toyHeight=32*toy.height/toy.width;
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
    toy.remove();
    guide.remove();
  }
  function place() {
    const {x,y,angle}=legs[index].pose(distance);
    toy.style.transform='translate('+(x*100/32-50)+'%,'+(y*100/toyHeight-50)+'%) rotate('+angle+'rad)'+(manual() && legs[index].length<85 ? ' scale(.64)' : '');
  }
  function advance() {
    if (++index===legs.length) {
      stop();
      toy.remove();
      guide.remove();
      label();
      return;
    }
    const {crumbs,target:[x,y]}=legs[index];
    const ring=index===3 ? '<rect x="'+(x-22)+'" y="'+(y-18)+'" width="44" height="37" rx="6"/>' :
      '<circle cx="'+x+'" cy="'+y+'" r="22"/>';
    const dots=crumbs.map(([a,b])=>'<circle cx="'+a+'" cy="'+b+'" r="1.8"/>');
    // The printed pin is centred on the arch. A car may cross off-centre.
    // Change the enamel only when a new leg starts, never on each frame.
    const passed=legs.slice(0,index).map(({target:[a,b]})=>
      '<g class="map-passed" transform="translate('+a+' '+b+')">'+
      '<circle r="18"/><path d="M-8 0L-3 6L9 -7"/></g>');
    guide.innerHTML='<g class="map-crumbs">'+dots.join('')+'</g>'+passed.join('')+
      '<g class="map-rim">'+ring+'</g>'+ring;
    reading.textContent=target(index);
    if (!toy.isConnected) zoom.append(guide,toy);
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
    if (frame!=null) {
      stop();
    } else {
      zoom.setAttribute('aria-pressed','false');
      if (index===legs.length) reset();
      if (manual()) {
        if (index===legs.length-1) reset();
        else {
          advance();
          distance=legs[index].park;
          place();
        }
      } else {
        if (index<0) { advance(); place(); }
        frame=requestAnimationFrame(animate);
      }
    }
    label();
  };
  zoom.addEventListener('click',()=>{
    if (frame!=null) {
      stop();
      label();
    }
  });
  function changeMotion() {
    reset();
    if (legs.length) label();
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
