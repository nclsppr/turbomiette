import './mode-menu.css';
import {chapterScore, showChapterScore} from './chapter-stars.js';
import {crewPortrait, racePhoto, showCourseImage} from './studio.js';
import {ghostIcon} from './ghost-marker.js';
import {lapTime} from './race-finish.js';
import {routeOutline} from './route-preview.js';
import {cupCourses} from './cup-route.js';
import {tr} from './i18n.js';
import {toolbarTarget} from './pad-menu.js';

export const trackLabels = { breakfast: 'Cuisine', 'unicorn-bedroom': 'Chambre', 'garage-workshop': 'Garage', 'sandbox-square': 'Square', 'forest-picnic': 'Forêt', 'christmas-garden': 'Jardin de Noël' };
const courseModes = new Set(['championship','freeLaps','timeTrial','grandPrix','special']);

// Stamp the route on the course posters unless the
// fallback already shows the full map.
export function coursePoster(course,stampRoute) {
  const img = new Image();
  img.alt = '';
  showCourseImage(img,course);
  const poster=document.createElement('span');
  poster.className='cup-stop-photo';
  poster.setAttribute('aria-hidden','true');
  poster.append(img);
  const path=stampRoute && routeOutline(course);
  if (path) {
    const stamp=document.createElementNS('http://www.w3.org/2000/svg','svg');
    stamp.setAttribute('viewBox','0 0 320 200');
    stamp.setAttribute('focusable','false');
    const line=document.createElementNS(stamp.namespaceURI,'path');
    line.setAttribute('d',path);
    // Each closed lap begins at the chequered gate. A single shared
    // marker follows the actual line, including the three special routes.
    line.setAttribute('marker-start','url(#lap-line)');
    stamp.append(line);
    poster.append(stamp);
  }
  return poster;
}

// Keep the garage usable during the Wasm download. Posters, the stage
// picker and valid saves arrive without replacing the focused button.
const modes = {
  championship:['Championnat','Gagne trois manches sur le circuit de ton choix.'],
  grandPrix:['Grand Prix','Relève trois défis par circuit et gagne des étoiles.'],
  cups:['Coupes','Choisis une coupe et enchaîne trois courses.'],
  special:['Épreuve spéciale','Deux tours sur un tracé inédit.'],
  timeTrial:['Contre-la-montre','Défie ton fantôme et bats ton record.'],
  freeLaps:['Tours libres','Trace ton chemin entre les portes.'],
  sprint:['Duel express','Deux départs en cuisine, à armes égales.']
};
const cups = {
  houseCup:['Coupe de la maison','Cuisine, chambre et garage'],
  promenadeCup:['Coupe en promenade','Square, forêt et jardin de Noël'],
  season:['Coupe des flocons','Les trois spéciales à la suite']
};
const isCup = id => Object.hasOwn(cups,id);

function text(tag,label) {
  const node = document.createElement(tag);
  node.textContent = label;
  return node;
}

function emblem(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use = document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#event-'+id);
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox','0 0 64 64');
  svg.append(use);
  return svg;
}

// Keep the series winner in the fixed title. The blue lane below it
// belongs to the winner of the individual race, often a different driver.
export function cupTitle(mode,round,winner,catalog,duel) {
  const card = document.createElement('span');
  card.className = 'cup-title';
  card.dataset.mode = mode;
  const championship = mode==='championship';
  const name = text('strong',championship ? tr('Championnat')+' · '+tr('Victoire !') : cups[mode][0]);
  card.append(emblem(mode),name);
  if (round.champion) {
    card.classList.add('cup-victory');
    name.append(text('span',championship ? winner : winner+' '+tr('remporte la coupe !').replace(' !','\u00a0!')));
    card.append(racePhoto(catalog,round.champion,duel));
  } else {
    const label=text('small',round.label);
    const stages=document.createElement('span');
    stages.className='cup-stages';
    stages.setAttribute('aria-hidden','true');
    for (let i=1;i<=round.total;i++) {
      const mark=document.createElement('i');
      mark.classList.toggle('done',i<=round.number);
      stages.append(mark);
    }
    label.append(stages);
    card.append(label);
  }
  return card;
}

export function nextCourse(course,mode) {
  const ticket = document.createElement('span');
  ticket.className = 'next-course';
  ticket.dataset.mode = mode;
  const copy = document.createElement('span');
  copy.append(text('small','Manche suivante'),text('strong',course.title ?? course.name));
  ticket.append(coursePoster(course,true),copy);
  return ticket;
}

// scrollIntoView reserves space for the focus ring at both ends.
// Use that same height to decide when an itinerary needs another step.
function tallChoice(button) {
  const body = button.closest('#panel-body');
  if (!body) return;
  const style = getComputedStyle(body);
  const inset = parseFloat(style.scrollPaddingTop);
  const height = body.clientHeight - inset - parseFloat(style.scrollPaddingBottom);
  if (button.offsetHeight > height) return {body,inset,height};
}

function revealChoice(button) {
  button.scrollIntoView({block:tallChoice(button) ? 'start' : 'nearest'});
}

// Leave a line of overlap between views of a tall card. Once the reader
// has reached the edge, the same arrow moves to the neighbouring choice.
function readChoice(button,down) {
  const view = tallChoice(button);
  if (!view) return false;
  const {body,inset,height} = view;
  const card = button.getBoundingClientRect();
  const top = body.getBoundingClientRect().top + body.clientTop + inset;
  const remaining = down ? card.bottom-(top+height) : top-card.top;
  if (remaining<=1) return false;
  const before = body.scrollTop;
  body.scrollTop += (down ? 1 : -1)*Math.min(remaining, height*2/3);
  return body.scrollTop!==before;
}

export function modeMenu(trigger,showPanel,closePanel,choose,supportsDuel) {
  let catalog, lastChoice, menuEvents, preferredTrack, trialInfo;
  const icon = trigger.querySelector('svg use');
  const current = trigger.querySelector('strong');
  // After rotation, a two-column grid can become a much taller list.
  // Follow keyboard and pad focus, even if only the text size changes.
  let reading;
  function rememberChoice(button) {
    reading = {top:button.offsetTop,height:button.offsetHeight,viewport:button.closest('#panel-body').clientHeight};
  }
  function followChoice() {
    const active = document.activeElement;
    if (!active.matches('#panel[open] .event-list button')) return;
    // focusin re-observes the grid. Its initial notification can arrive
    // after another key press has already scrolled inside the card.
    if (reading && active.offsetTop===reading.top && active.offsetHeight===reading.height &&
        active.closest('#panel-body').clientHeight===reading.viewport) return;
    reading = null;
    revealChoice(active);
  }
  const resize = new ResizeObserver(followChoice);
  document.getElementById('panel').addEventListener('close',event=>{
    if (!event.currentTarget.open) resize.disconnect();
  });

  function update() {
    const id = trigger.value;
    current.textContent = (isCup(id) ? cups : modes)[id][0];
    icon.setAttribute('href','#event-'+id);
  }

  function illustrations(row,courses) {
    const id = row.dataset.mode;
    const laps=courses.map(course=>course.laps);
    const distance=laps.every(n=>n===laps[0]) ? laps.length+' × '+laps[0] : laps.reduce((a,b)=>a+b,0);
    const format=text('span',distance+' tours');
    format.className='event-distance';
    row.querySelector('.event-meta').append(format);
    const strip = document.createElement('span');
    strip.className = 'cup-itinerary';
    strip.setAttribute('aria-hidden','true');
    const itinerary = courses.map((course,index) => {
      const stop = document.createElement('span');
      stop.dataset.order = index+1;
      stop.title = course.title ?? course.name;
      const poster=coursePoster(course,true);
      // Keep captions clear of the route stamp, even when a poster
      // falls back to the full map. The button already describes all stops.
      const caption=text('span',stop.title);
      caption.className='cup-stop-name';
      stop.append(poster,caption);
      strip.append(stop);
      return (index+1)+'. '+stop.title;
    });
    row.setAttribute('aria-description',itinerary.join(', '));
    row.append(strip);
  }

  function showScore(row,event) {
    const meta=row.querySelector('.event-meta');
    meta.querySelector('.event-score')?.remove();
    if (!event) {
      row.removeAttribute('aria-description');
      return;
    }
    const {score,total}=event;
    const stars=row.dataset.mode==='grandPrix';
    const count=score+'/'+total;
    const badge=text('span',count);
    badge.className='event-score';
    badge.setAttribute('aria-hidden','true');
    badge.prepend(text('b',stars?'★':'✓'));
    meta.append(badge);
    row.setAttribute('aria-description',stars
      ? score+(score===1?' étoile':' étoiles')+' sur '+total
      : 'Terminé · '+score+' sur '+total);
  }

  // Show the validated seats only on the event that owns this save.
  // A missing portrait leaves the driver's initials in the same place.
  function savedCrew(drivers) {
    const crew=document.createElement('span');
    crew.className='event-crew';
    for (const driver of drivers) {
      const seat=document.createElement('span');
      seat.setAttribute('role','img');
      seat.setAttribute('aria-label',driver.name);
      seat.title=driver.name;
      seat.dataset.initials=driver.name.split(' ').map(word=>word[0]).join('');
      const portrait=crewPortrait(driver.id);
      if (portrait) seat.append(portrait);
      crew.append(seat);
    }
    return crew;
  }

  function decorate(list) {
    if (!catalog) return;
    const saved=menuEvents();
    for (const row of list.children) {
      if (row.dataset.trial || row.dataset.circuit) continue;
      if (row.dataset.chapter) {
        const chapter=catalog.grandPrix.find(c=>c.trackID===row.dataset.chapter);
        const score=chapterScore(chapter,saved.grandPrix?.medals ?? []);
        const rival=catalog.drivers.find(d=>d.id===chapter.rivalID);
        showChapterScore(row.querySelector('.event-meta'),score);
        row.setAttribute('aria-description',[score.label,rival.name,catalog.artworkDescriptions[chapter.trackID]].join(' · '));
        continue;
      }
      if (row.dataset.stage) {
        const done=saved.special?.completed.includes(row.dataset.stage);
        row.querySelector('.event-award').hidden=!done;
        continue;
      }
      const id=row.dataset.mode;
      if (courseModes.has(id)) row.dataset.submenu=id;
      const event=saved[id];
      const label=id==='cups' && (saved.houseCup || saved.promenadeCup)
        ? 'Reprendre une épreuve' : event?.label;
      if (id==='grandPrix' || id==='special') {
        showScore(row,event);
        continue;
      }
      row.querySelector('.event-resume, .event-award')?.remove();
      if (label || event?.award) {
        const badge=text('small',label || event.award);
        badge.className=label ? 'event-resume' : 'event-award';
        if (event?.next && event.drivers.every(Boolean)) {
          badge.replaceChildren(savedCrew(event.drivers),text('span',label),text('b',event.next.name));
        }
        row.querySelector('span').append(badge);
      }
      if (!isCup(id)) continue;
      const courses=cupCourses(catalog,id);
      if (!row.querySelector('.cup-itinerary')) illustrations(row,courses);
      const stops=row.querySelectorAll('.cup-itinerary > span');
      const next=courses.indexOf(event?.next);
      stops.forEach((stop,i)=>{
        stop.classList.toggle('completed',i<next);
        stop.classList.toggle('upcoming',i===next);
      });
    }
  }

  function refresh() {
    const list=document.querySelector('#panel[open] .event-list');
    if (!list) return;
    // A save in another tab often leaves this card unchanged. Preserve
    // touch scrolling too, even when no arrow key has recorded a position.
    const active=document.activeElement;
    const body=list.parentElement;
    const top=body.getBoundingClientRect().top+body.clientTop;
    const bottom=top+body.clientHeight;
    const focused=list.contains(active);
    const rect=focused && active.getBoundingClientRect();
    // A touch scroll can leave focus several cards above the reader.
    // In that case anchor the visible row, not the last button pressed.
    const anchor=focused && rect.top>=top && rect.bottom<=bottom ? active :
      [...list.children].find(row=>row.getBoundingClientRect().bottom>(top+bottom)/2);
    const offset=anchor && anchor.offsetTop-body.scrollTop;
    if (focused) rememberChoice(active);
    decorate(list);
    if (anchor===active && (active.offsetHeight!==reading.height || body.clientHeight!==reading.viewport)) {
      followChoice();
    } else if (anchor) {
      body.scrollTop=anchor.offsetTop-offset;
      // Ignore the resize caused by the new badge, even off screen.
      if (focused) rememberChoice(active);
    }
  }

  function select(id,row,course) {
    closePanel();
    if (course || id!==trigger.value) choose(id,course);
    // Only an explicit second press can restore a grid and start a race.
    const resume=row.querySelector('.event-resume') && document.querySelector('#grand-prix .resume-cup');
    const target=resume || trigger;
    target.focus({preventScroll:true});
    queueMicrotask(()=>{
      if (document.activeElement===target) target.scrollIntoView({block:'nearest'});
    });
  }

  async function showRecords(group,read) {
    const stillOpen=()=>!!group.closest('#panel[open]');
    group.setAttribute('aria-busy','true');
    try {
      for (const [i,course] of catalog.tracks.entries()) {
        if (!stillOpen()) break;
        const seconds=await read(course,stillOpen);
        if (!seconds || !stillOpen()) continue;
        const {time,spoken}=lapTime(Math.round(seconds*1000),document.documentElement.lang);
        const badge=group.children[i].querySelector('.trial-clock');
        badge.classList.add('trial-record');
        badge.setAttribute('role','img');
        badge.setAttribute('aria-label',tr('Fantôme du record')+' · '+spoken);
        badge.append(ghostIcon(),time);
        // Let the menu paint and handle input between replay validations.
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
    } finally {
      group.removeAttribute('aria-busy');
    }
  }

  // Browsing must leave the previous cup, saved track and seats intact.
  // Only a confirmed choice prepares the race in the garage.
  function openCourses(mode) {
    const special=mode==='special';
    const chapter=mode==='grandPrix';
    const trial=mode==='timeTrial';
    const group=document.createElement('div');
    group.className=special ? 'event-list' : 'event-list circuit-grid';
    const preferred=preferredTrack(mode);
    let target;
    const choices=special ? catalog.season.stages : chapter ? catalog.grandPrix : catalog.tracks;
    for (const [index,item] of choices.entries()) {
      const course=chapter ? catalog.tracks.find(c=>c.id===item.trackID) : item;
      const row=document.createElement('button');
      row.type='button';
      if ((special ? item.trackID : course.id)===preferred) target=row;
      row.setAttribute('aria-pressed',String(trigger.value===mode && row===target));
      const copy=document.createElement('span');
      const meta=document.createElement('small');
      meta.className='event-meta';
      const poster=coursePoster(course,!chapter);
      copy.append(text('strong',special || chapter ? item.title : course.name));
      if (chapter) {
        row.dataset.chapter=course.id;
        const rival=crewPortrait(item.rivalID);
        if (rival) poster.append(rival);
        copy.append(text('b',course.name));
        meta.append(text('span','Chapitre '+(index+1)));
      } else {
        row.dataset[trial ? 'trial' : special ? 'stage' : 'circuit']=course.id;
        row.setAttribute('aria-description',catalog.artworkDescriptions[course.id]);
        const distance=text('span',course.laps+' tours');
        distance.className='event-distance';
        meta.append(distance);
        if (trial) {
          const clock=document.createElement('span');
          clock.className='trial-clock';
          meta.append(clock);
        } else if (special) {
          const done=text('span','Terminé');
          done.className='event-award';
          meta.append(done);
          copy.append(text('span',item.brief));
        } else if (trackLabels[course.id]) {
          const place=text('span',trackLabels[course.id]);
          place.className='event-place';
          place.prepend(emblem('place-'+course.id));
          meta.append(place);
        }
      }
      copy.append(meta);
      row.append(copy,poster);
      row.onclick=()=>select(mode,row,course);
      group.append(row);
    }
    if (trial) {
      const {driver,difficulty,read}=trialInfo();
      const heading=text('span','Chrono');
      heading.append(text('small',driver+' · '+difficulty));
      showChoices(mode,heading,group,target);
      showRecords(group,read);
    } else if (special || chapter) {
      showChoices(mode,special ? 'Épreuves spéciales' : 'Grand Prix',group,target);
    } else {
      const [title,rule]=modes[mode];
      const heading=text('span',title);
      heading.className='circuit-heading';
      heading.prepend(emblem(mode));
      heading.append(text('small',rule));
      showChoices(mode,heading,group,target);
    }
  }

  function open(level='modes',returning) {
    const choosingCup = level==='cups';
    const group = document.createElement('div');
    group.className = 'event-list';
    const selected = !choosingCup && isCup(trigger.value) ? 'cups' : trigger.value;
    for (const [id,[name,description]] of Object.entries(choosingCup ? cups : modes)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.mode = id;
      if (id==='cups') row.dataset.submenu=id;
      row.setAttribute('aria-pressed', String(id===selected));
      const copy = document.createElement('span');
      copy.append(text('strong',name),text('span',description));
      const pair = id==='cups' ? Object.keys(cups).some(supportsDuel) : supportsDuel(id);
      const seats = text('span',id==='sprint' ? '2 joueurs' : pair ? '1 ou 2 joueurs' : 'Solo');
      seats.className = 'event-seats';
      seats.prepend(emblem('helmet'));
      if (pair) seats.prepend(emblem('helmet'));
      const meta=document.createElement('small');
      meta.className='event-meta';
      meta.append(seats);
      copy.append(meta);
      row.append(emblem(id),copy);
      row.onclick = () => {
        if (id==='cups') return open('cups');
        if (row.dataset.submenu) return openCourses(id);
        select(id,row);
      };
      group.append(row);
    }
    const title = choosingCup ? 'Choisis ta coupe' : 'Choisis ton mode';
    const target = returning ? group.querySelector('[data-mode="'+returning+'"]') :
      group.querySelector('[aria-pressed=true]');
    showChoices(level,title,group,target);
  }

  function back(level) {
    if (level!=='cups' && !courseModes.has(level)) return false;
    open('modes',level);
    return true;
  }

  function showChoices(level,title,group,target) {
    decorate(group);
    const backAction = level==='modes' ? ['Fermer',closePanel] : ['Modes de jeu',()=>back(level)];
    showPanel(level,title,[group],[backAction]);
    resize.disconnect();
    resize.observe(group.parentElement);
    // A quick rotation can return to the previous size between two paints.
    // Recheck the new choice even if the list ends up the same height.
    group.addEventListener('focusin', ({target}) => {
      // Quick Duel spans both columns. Remember which one led to it.
      if (target.dataset.mode!=='sprint') lastChoice=target;
      reading = null;
      resize.unobserve(group);
      resize.observe(group);
    });
    target ??= group.firstElementChild;
    lastChoice = group.firstElementChild;
    target.focus({preventScroll:true});
    revealChoice(target);
  }

  trigger.onclick = () => {
    // Safari does not necessarily focus a tapped button before the dialog opens.
    trigger.focus({preventScroll:true});
    open();
  };
  return {
    update,
    refresh,
    ready(data,readEvents,preferred,readTrialInfo) {
      trialInfo = readTrialInfo;
      preferredTrack = preferred;
      catalog = data;
      menuEvents = readEvents;
      refresh();
    },
    back,
    move(key) {
      const active = document.activeElement;
      const panel = active.closest('#panel[open]');
      const list = panel?.querySelector('.event-list');
      if (!list) return false;
      const vertical = key==='ArrowUp' || key==='ArrowDown';
      let next;
      if (vertical) {
        if (active.parentElement===list && readChoice(active,key==='ArrowDown')) {
          rememberChoice(active);
          return true;
        }
        // Read the column again after rotation or a change of text size.
        const x = lastChoice.offsetLeft;
        const column = [...list.children].filter(row=>row.offsetLeft<=x && row.offsetLeft+row.offsetWidth>x);
        column.push(panel.querySelector('#panel-actions button'));
        const i = column.indexOf(active);
        if (i<0) return false;
        next = column[(i+(key==='ArrowUp' ? -1 : 1)+column.length)%column.length];
      } else if (active.parentElement===list) next = toolbarTarget(active,key);
      if (!next) return false;
      // A lone card wraps to itself. Keep its current reading position.
      if (next===active && (key==='ArrowLeft' || key==='ArrowRight')) return true;
      next.focus({preventScroll:true});
      // Read every course poster from the bottom when moving up. Modes
      // and cup itineraries still open at their heading.
      if (key==='ArrowUp' && next.parentElement===list && !next.dataset.mode && tallChoice(next)) {
        next.scrollIntoView({block:'end'});
        rememberChoice(next);
      } else revealChoice(next);
      return true;
    }
  };
}
