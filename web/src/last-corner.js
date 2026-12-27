import {surfaceHint} from './gate-cue.js';
import {shedsGrains} from './tire-materials.js';
import {finishView, drawFinish} from './finish-art.js';
import {driverFinish,secondsText} from './race-finish.js';
import {tr} from './i18n.js';
import {podiumSeat,raceCrew} from './studio.js';
import {markPadFocus} from './pad-menu.js';

const hidden=car=>car.eliminated || car.falling || car.recovery>0;
const inAir=car=>car.jumpHeight>=.02 && !car.rescueLift && !hidden(car);

// Keep just one rolling window. A finish freezes its references for that
// seat, so close finishes share poses and long gaps never extend the clip.
export function finishRecorder() {
  let frames=[], clips=[];
  function reset() { frames=[]; clips=[]; }
  function record(s) {
    if (s.phase==='countdown') { if (frames.length || clips.length) reset(); return; }
    if (s.mode==='sprint' || !['racing','finishing','roundOver','finished'].includes(s.phase)) return;
    const seats=s.duel ? 2 : 1;
    if (clips[0] && (seats===1 || clips[1])) return;
    const previous=frames.at(-1);
    let sample=!previous || s.roundTime-previous.time>=.045;
    // A fall, a landing or either finish can occur between two samples.
    for (let i=0;!sample && i<seats;i++) {
      const p=s.racers[i];
      const before=previous.cars[i];
      if (!clips[i] && (p.finished || p.eliminated || before.hidden!==hidden(p) ||
          !!before.jump!==inAir(p))) sample=true;
    }
    if (!sample) return;
    frames.push({time:s.roundTime,cars:s.racers.map((r,i)=>{
      const pose={x:r.x,y:r.y,heading:r.heading,hidden:hidden(r)};
      if (pose.hidden || r.rescueLift>0 || r.finished || s.phase!=='racing') return pose;
      pose.braking=!!(s.brakeLights & (1<<i));
      pose.boosting=!!r.boosting;
      if (inAir(r)) pose.jump=r.jumpHeight;
      else if (i<seats) {
        pose.left=r.rearLeftSurface;
        pose.right=r.rearRightSurface;
        pose.landed=!!previous?.cars[i].jump;
        pose.spray=pose.landed || shedsGrains(r);
      }
      return pose;
    })});
    while (frames.length>95 || frames[0].time<s.roundTime-4.5) frames.shift();
    for (let i=0;i<seats;i++) {
      const p=s.racers[i];
      if (!clips[i] && (p.finished || p.eliminated)) clips[i]=frames.slice();
    }
  }
  return {reset,record,clip:i=>clips[i] ?? frames};
}

function finishCard(state,seat,language,catalog) {
  const car=state.racers[seat], finish=driverFinish(state,car,language);
  const crew=raceCrew(catalog,car,state.duel);
  const card=document.createElement(state.duel?'button':'div');
  if (state.duel) card.type='button';
  else {
    card.className='gp-solo';
    card.setAttribute('role','group');
  }
  const seatName=state.duel ? tr('Joueur '+(seat+1),language) : tr('Arrivée',language);
  const name=document.createElement('span'), time=document.createElement('strong');
  name.className='gp-driver';
  name.textContent=car.name;
  const retired=car.eliminated || state.results.find(item=>item.id===car.id)?.isDNF;
  time.textContent=retired ? tr('Abandon',language) : finish?.time ?? '—';
  card.setAttribute('aria-label',[seatName,car.name,finish?.spoken].filter(Boolean).join(', '));
  card.setAttribute('aria-description',[crew.vehicle,crew.paint].filter(Boolean).join(' · '));
  card.append(crew.badge);
  if (state.duel) card.append(podiumSeat(seat+1,true));
  card.append(name,time);
  return card;
}

// The replay reads poses only and never calls the simulation or writes a score.
export function lastCorner() {
  const {record,reset,clip}=finishRecorder();
  function panel(calm,state,catalog) {
    const seats=(state.duel?[0,1]:[0]).filter(i=>clip(i).length>=3 && clip(i).some(f=>!f.cars[i].hidden));
    if (!seats.length) return null;
    const box=document.createElement('details'),title=document.createElement('summary'),canvas=document.createElement('canvas');
    box.className='gp-clip gp-replay';
    const language=document.documentElement?.lang;
    title.textContent=state.duel ? (language==='en'?'Replay the duel':'Revoir le duel') : tr('Revoir mon arrivée',language);
    canvas.width=700;canvas.height=352;
    canvas.setAttribute('role','img');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const reduced=()=>calm || motion.matches;
    const controls=document.createElement('div'), playback=document.createElement('button');
    const seek=document.createElement('input'), clock=document.createElement('span');
    controls.className='gp-transport';
    playback.type='button';
    playback.className='gp-button';
    playback.hidden=true;
    seek.type='range';
    seek.min='0';
    seek.value='0';
    clock.setAttribute('aria-hidden','true');
    controls.append(seek,playback,clock);
    const buttons=[];
    let frame, playhead, timer, history, last, duration, view, observer, resize;
    const viewer=document.createElement('div');
    viewer.className='gp-viewer';
    const choices=document.createElement('div');
    choices.className=state.duel?'gp-seats':'gp-driver-card';
    viewer.append(choices,canvas,controls);
    box.append(title,viewer);
    // Paint the crew only on first opening. The solo time belongs to
    // the recorded finish, even if the player scrubs back to the start.
    function prepareSeats() {
      if (!state.duel) {
        if (state.results?.length) choices.append(finishCard(state,0,language,catalog));
        return;
      }
      for (const seat of seats) {
        const button=finishCard(state,seat,language,catalog);
        button.onclick=()=>{
          if (seat===view.focus) return;
          const playing=timer!==undefined && !reduced();
          pause();
          select(seat);
          if (playing) { draw(0); play(); }
          else { draw(last); pause(); }
        };
        choices.append(button);
        buttons[seat]=button;
      }
    }
    const ctx=canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(2,2);
    function select(seat) {
      history=clip(seat);
      last=history.length-1;
      frame=undefined;
      duration=elapsed(last);
      const toys=view?.toys;
      view=finishView(history,state,catalog,seat);
      view.toys=toys;
      seek.max=String(last);
      // Describe grip once per viewpoint, including slow crossings that
      // leave no spray. Do not announce every sample during playback.
      const hints=new Set();
      for (const frame of history) {
        const car=frame.cars[seat];
        for (const kind of [car.left,car.right]) {
          const hint=surfaceHint(kind);
          if (hint) hints.add(tr(hint.detail,language));
        }
      }
      if (hints.size) canvas.setAttribute('aria-description',[...hints].join(' · '));
      else canvas.removeAttribute('aria-description');
      const label=tr('Position dans l’extrait',language), course=tr(view.courseName,language);
      if (state.duel) {
        for (const i of seats) buttons[i].setAttribute('aria-pressed',String(i===seat));
        const player=tr('Joueur '+(seat+1),language)+', '+state.racers[seat].name;
        canvas.setAttribute('aria-label',tr('Trajectoires des voitures sur',language)+' '+course+', '+player);
        seek.setAttribute('aria-label',label+', '+player);
      } else {
        const description=tr('Reconstitution des dernières secondes de course. Ta voiture suit le tracé jaune.',language);
        canvas.setAttribute('aria-label',[course,description].filter(Boolean).join(' · '));
        seek.setAttribute('aria-label',label);
      }
    }
    if (!state.duel) select(seats[0]);
    function elapsed(i) {
      return secondsText(Math.round((history[i].time-history[0].time)*100),language);
    }
    function draw(i,time=history[i].time) {
      // Keep the slider on recorded samples. Intermediate poses only
      // update the canvas, never the accessible text or the shared clip.
      if (frame!==i) {
        frame=i;
        seek.value=String(i);
        const at=elapsed(i);
        clock.textContent=at.number+' / '+duration.number+' s';
        const car=history[i].cars[view.focus];
        let spoken=at.spoken+' '+tr('sur',language)+' '+duration.spoken;
        if (car.braking) spoken+=' · '+tr('Frein',language);
        if (car.boosting) spoken+=' · '+tr('Turbo',language);
        if (car.jump) spoken+=language==='en'?' · Jump':' · Saut';
        if (car.landed) spoken+=language==='en'?' · Landing':' · Atterrissage';
        seek.setAttribute('aria-valuetext',spoken);
      }
      playhead=time;
      const span=i<last ? history[i+1].time-history[i].time : 0;
      drawFinish(ctx,view,i,span>0 ? (time-history[i].time)/span : 0);
    }
    function pause() {
      cancelAnimationFrame(timer);
      timer=undefined;
      // Hiding the focused button via CSS would send focus back to the page.
      const hide=reduced();
      if (hide && document.activeElement===playback) {
        const pad=playback.classList.contains('pad-focus');
        seek.focus({preventScroll:true});
        if (pad) markPadFocus(seek);
        seek.scrollIntoView({block:'nearest'});
      }
      playback.hidden=hide;
      playback.classList.remove('is-playing');
      playback.textContent=frame===last?'Relire l’extrait':'Reprendre';
    }
    function stop() {
      resize?.disconnect();
      resize=undefined;
      if (observer) {
        observer.disconnect();
        observer=undefined;
        if (!calm) motion.removeEventListener('change',pause);
      }
      pause();
    }
    function play() {
      if (reduced()) { pause(); return; }
      if (frame===last) draw(0);
      const start=performance.now(), origin=playhead;
      let tick=0;
      playback.classList.add('is-playing');
      playback.textContent='Pause';
      function advance(now) {
        if (!box.isConnected || !box.open || !box.closest('dialog[open]') || reduced()) {
          pause();
          return;
        }
        // Up to 30 draws/s, even on a 120 Hz screen. Skip missed ticks
        // after a stall, but always draw the exact finish before stopping.
        const t=Math.min(history[last].time,origin+(now-start)/1000);
        const due=Math.floor((now-start)*30/1000);
        if (due>tick || t===history[last].time) {
          tick=due;
          let next=frame;
          while (next<last && history[next+1].time<=t) next++;
          draw(next,t);
        }
        if (frame<last) timer=requestAnimationFrame(advance);
        else pause();
      }
      timer=requestAnimationFrame(advance);
    }
    // At 200% text a driver card can fill the whole drawer. Follow the
    // focused control on entry and reflow, never on playback ticks or scroll.
    function revealTransport(control) {
      const room=box.parentElement.clientHeight;
      // After rotation, include the driver and the focus ring whenever
      // the whole solo replay fits between the heading and the actions.
      if (!state.duel && viewer.offsetHeight<=room) {
        viewer.scrollIntoView({block:'nearest'});
        return;
      }
      const map=canvas.getBoundingClientRect(), panel=controls.getBoundingClientRect();
      const together=Math.max(panel.bottom,map.bottom)-Math.min(panel.top,map.top)<=room;
      if (together || (map.right<=panel.left && panel.height<=room)) {
        controls.scrollIntoView({block:'nearest'});
        if (together) canvas.scrollIntoView({block:'nearest'});
      } else control.scrollIntoView({block:'end'});
    }
    seek.onfocus=()=>revealTransport(seek);
    seek.oninput=()=>{ draw(seek.valueAsNumber); pause(); };
    playback.onclick=()=>timer===undefined?play():pause();
    box.ontoggle=()=>{
      stop();
      if (!box.open || !box.isConnected) return;
      const dialog=box.closest('dialog[open]');
      if (!dialog) return;
      if (typeof ResizeObserver!=='undefined') {
        resize=new ResizeObserver(()=>{
          const active=document.activeElement;
          if (active===seek || active===playback) revealTransport(active);
          else if (buttons.includes(active)) active.scrollIntoView({block:'nearest'});
        });
        resize.observe(box.parentElement);
        resize.observe(viewer);
      }
      if (!calm || resize) {
        // A paused replay has no animation loop. The dialog can close or
        // replace its podium without ever toggling the details element.
        observer=new MutationObserver(()=>{
          if (!dialog.open || !box.isConnected) stop();
        });
        observer.observe(dialog,{attributeFilter:['open']});
        observer.observe(box.parentElement,{childList:true});
        if (!calm) motion.addEventListener('change',pause);
      }
      if (!choices.childElementCount) prepareSeats();
      if (!view) select(seats[0]);
      if (reduced()) draw(last);
      else { draw(0); play(); }
      // A short podium can scroll the summary out of sight. Follow the
      // selected seat (or the solo slider) without stealing a later Tab.
      const control=buttons[view.focus] ?? seek;
      const enter=document.activeElement===title;
      if (enter) {
        const pad=title.classList.contains('pad-focus');
        control.focus({preventScroll:true});
        if (pad) markPadFocus(control);
      }
      if (enter || state.duel) {
        const target=viewer.offsetHeight<=box.parentElement.clientHeight ? viewer : enter ? control : canvas;
        target.scrollIntoView({block:'nearest'});
      }
    };
    return box;
  }
  return {reset,record,panel};
}
