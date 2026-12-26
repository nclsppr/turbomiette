import {tr} from './i18n.js';
import {coursePoster} from './mode-menu.js';
import {achievements, awardNotices, crewPortrait, honours, showCourseImage, vehicleKits} from './studio.js';
import './studio.css';
import {progressBook, titleOf, titles, profileNames, cupNames, decodeGrid} from './progress-book.js';
import {raceSettings, preferences} from './race-settings.js';
import {lastCorner} from './last-corner.js';
import {localChallenges} from './time-challenge.js';
import {markPadFocus} from './pad-menu.js';
import './grand-prix.css';

const byId = id => document.getElementById(id);
function tag(name, text, className) {
  const node = document.createElement(name);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, fn, className='gp-button') {
  const b = tag('button',text,className);
  b.type = 'button';
  b.addEventListener('click',fn);
  return b;
}
function text(value) { return tag('p',value); }
function starCount(total) {
  return total+(total===1?' étoile':' étoiles')+' sur 3';
}

export function previewStars(button) {
  const stars=button.querySelector('.gp-stars')?.cloneNode(true);
  if (!stars) return;
  stars.removeAttribute('aria-hidden');
  stars.setAttribute('role','img');
  stars.setAttribute('aria-label',starCount(Number(button.dataset.stars)));
  return stars;
}

function chapterScore(chapter, medals) {
  const total=chapter.objectives.filter(goal=>medals.includes(goal.id)).length;
  return {total,label:starCount(total)};
}

function showChapterScore(button, score, description) {
  // Changing drivers or moving between tracks does not change saved medals.
  if (button.dataset.stars===String(score.total)) return;
  button.dataset.stars=score.total;
  if (description) button.setAttribute('aria-description',score.label+' · '+description);
  let stars=button.querySelector('.gp-stars');
  if (!stars) {
    const ns='http://www.w3.org/2000/svg';
    stars=document.createElementNS(ns,'svg');
    stars.setAttribute('viewBox','0 0 54 18');
    stars.setAttribute('aria-hidden','true');
    stars.classList.add('gp-stars');
    for (let i=0;i<3;i++) {
      const path=document.createElementNS(ns,'path');
      path.setAttribute('transform','translate('+18*i+' 0)');
      path.setAttribute('d','M9 1.6 11.3 6.3 16.6 7 12.8 10.7 13.7 16 9 13.5 4.3 16 5.2 10.7 1.4 7 6.7 6.3Z');
      stars.append(path);
    }
    button.append(stars);
  }
  for (let i=0;i<3;i++) stars.children[i].classList.toggle('earned',i<score.total);
}

function objectives(chapter, medals, hint) {
  const ul = tag('ul',null,'gp-objectives');
  ul.setAttribute('role','list');
  for (const goal of chapter.objectives) {
    const earned = medals.includes(goal.id);
    const li = tag('li',null,earned?'earned':'');
    const mark = tag('span',earned?'★':'☆');
    if (hint===goal.title) {
      li.id='pause-goal-hint';
      li.setAttribute('aria-current','true');
    }
    mark.setAttribute('role','img');
    mark.setAttribute('aria-label',earned?'Obtenu':'À gagner');
    li.append(mark,goal.title);
    ul.append(li);
  }
  return ul;
}

export function setupGrandPrix({catalog, showroom, startResume, chooseTrack, chooseSpecial, say, leave, validResume, onProgressChange}) {
  const chapters = catalog.grandPrix ?? [];
  const driver = id=>catalog.drivers.find(d=>d.id===id);
  const track = id=>catalog.tracks.find(c=>c.id===id);
  const isDemo = new URLSearchParams(location.search).get('demo') === '1';
  let storage, owner=0;
  try {
    storage = localStorage;
    if (storage.getItem('turbo-ui-profile') === '1') owner=1;
  } catch { /* The in-memory book remains available. */ }
  const book=progressBook(chapters,storage);
  const replay=lastCorner();
  const kits=vehicleKits(catalog,showroom);
  const panel=byId('grand-prix'), hud=byId('grand-prix-hud');
  const profileButton=byId('profile-button');
  const mode=byId('mode');
  const challenges=localChallenges(catalog);
  const drawer=tag('dialog',null,'gp-drawer');
  drawer.setAttribute('aria-labelledby','profile-title');
  drawer.setAttribute('closedby','any');
  document.body.append(drawer);
  const settings = raceSettings();
  let current={}, session, pendingGrid, garageGrid;
  function warning() {
    if (isDemo) return 'Démonstration · aucun résultat enregistré.';
    if (owner===2) return 'Invité · cette partie ne modifie aucun profil.';
    if (book.memoryOnly) return 'Stockage indisponible. Les progrès restent dans cet onglet.';
    if (book.restored) return 'Le jeu a restauré la dernière sauvegarde lisible.';
    return '';
  }
  function selectChapter(circuit) {
    if (byId('duel').checked) byId('duel').click();
    mode.value='grandPrix';
    mode.dispatchEvent(new Event('change'));
    chooseTrack(circuit);
    focusStart();
  }
  function focusStart() {
    // Wait for the translation observer: a goal may wrap onto another
    // line in English. Scroll just enough to reveal Start on a phone.
    const start=byId('go');
    start.focus({preventScroll:true});
    queueMicrotask(()=>{
      if (document.activeElement===start) start.scrollIntoView({block:'nearest'});
    });
  }
  function describeStage(button,stage,player,prefix='brief-') {
    const done=player.stages.includes(stage.id);
    let details=button.querySelector('.stage-brief');
    if (details && button.classList.contains('completed')===done) return;
    button.classList.toggle('completed',done);
    // The drawer and the garage can both show this stage. Give each
    // button its own description, including the gate directions.
    if (!details) {
      details=tag('small',null,'stage-brief');
      details.id=prefix+stage.id;
      details.hidden=true;
      button.append(details);
      button.setAttribute('aria-describedby',details.id);
    }
    details.replaceChildren(...(done ? ['Terminé',' · '] : []),stage.laps+' tours. ',
      stage.brief,' ',catalog.artworkDescriptions[stage.id]);
    const badge=button.querySelector('.stage-mark');
    if (badge) badge.textContent=done?'Terminé':stage.laps+' tours';
  }
  function garage(config) {
    current=config;
    const {mode,track:course,duel}=config;
    byId('ghost-option').hidden = mode!=='timeTrial' || owner===2;
    const p=book.player(owner);
    const chapter=chapters.find(c=>c.trackID===course);
    const racer=driver(config.driver);
    if(racer)kits.update(owner,p,racer,duel ? driver(config.secondDriver) : null);
    panel.replaceChildren();
    if (mode==='grandPrix' && chapter) {
      let stars;
      for (const button of byId('tracks').children) {
        const id=button.dataset.course;
        const item=chapters.find(c=>c.trackID===id);
        if (item) showChapterScore(button,chapterScore(item,p.medals),catalog.artworkDescriptions[id]);
        if (item===chapter) stars=previewStars(button);
      }
      const group=tag('section');
      group.id='garage-grand-prix';
      group.tabIndex=0;
      const title=tag('strong',chapter.title);
      title.id='garage-chapter';
      group.setAttribute('aria-labelledby',title.id);
      const row=tag('div',null,'gp-chapter');
      const rival=driver(chapter.rivalID);
      const thumb=tag('img');
      thumb.src='./art/'+chapter.rivalID+'.webp'; thumb.alt=rival?.name??'';
      const info=tag('div');
      info.append(tag('small','Chapitre '+(chapters.indexOf(chapter)+1)+' / 6 · '+(rival?.name??'')),title);
      row.append(thumb,info);
      if (stars) row.append(stars);
      group.append(row,text(chapter.brief),objectives(chapter,p.medals));
      panel.append(group);
      if (!isDemo && owner!==2 && chapter.rivalID===config.driver && !p.rivals.includes(config.driver)) {
        group.append(text('Choisis un autre pilote pour gagner cet autocollant.'));
      }
    }
    if (mode==='season' || mode==='special') {
      if (mode==='season') panel.append(text(catalog.season.brief),
        tag('small','Trois manches en une session. Les succès sont enregistrés à chaque arrivée.'));
      for (const button of byId('tracks').children) {
        const stage=catalog.season.stages.find(s=>s.id===button.dataset.course);
        describeStage(button,stage,p);
      }
    }
    garageGrid=p.series[mode];
    if (garageGrid && !isDemo) panel.append(resumeButton(garageGrid));
    if (duel && mode!=='sprint') panel.append(text(owner===2?'Duel invité · aucun résultat enregistré.':
      'Volant 1 · profil '+profileNames[owner]+'   /   Volant 2 · profil '+profileNames[1-owner]));
    if (warning() && !duel) panel.append(text(warning()));
    challenges.garage(config,panel);
  }
  function matchesGrid(saved,existing) {
    return saved?.raw===existing?.raw && saved?.id===existing?.id;
  }
  function sameGrid(saved,existing) {
    if (matchesGrid(saved,existing)) return true;
    say('Cette coupe a avancé dans un autre onglet. Ouvre à nouveau ton profil.');
    return false;
  }
  function resumeRound(grid) {
    return ' · manche '+(grid.roundNumber+1)+(grid.humanCount===2?' · duel':'');
  }
  function savedDrivers(grid) {
    return grid.driverIDs.slice(0,grid.humanCount).map(driver);
  }
  function resumeLabel(grid) {
    return 'Reprendre · '+(track(grid.nextTrackID)?.name??cupNames[grid.mode])+resumeRound(grid);
  }
  function completedStages(player) {
    return catalog.season.stages.filter(stage=>player.stages.includes(stage.id)).length;
  }
  function menuEvents() {
    const events={};
    if (isDemo || owner===2) return events;
    book.refresh();
    const player=book.player(owner);
    const stars=player.medals.length, stages=completedStages(player);
    if (stars) events.grandPrix={score:stars,total:chapters.reduce((n,c)=>n+c.objectives.length,0)};
    if (stages) events.special={score:stages,total:catalog.season.stages.length,completed:player.stages};
    // A set of single finishes is neither a completed cup nor a saved grid.
    if (player.champions.includes(catalog.season.id)) events.season={award:'Champion de saison'};
    else if (player.seasons.includes(catalog.season.id)) events.season={award:'Saison terminée'};
    for (const {raw} of Object.values(player.series)) {
      // The book checks the shape. Ask Swift to check points, drivers and
      // itinerary before advertising a resume, preserving the original seed.
      const grid=decodeGrid(raw);
      if (grid && validResume(raw)) events[grid.mode]={
        label:'Reprendre'+resumeRound(grid), next:track(grid.nextTrackID), drivers:savedDrivers(grid)
      };
    }
    return events;
  }
  function resumeButton(saved) {
    const grid=decodeGrid(saved.raw);
    const action=button('',async event=>{
      if (pendingGrid) return;
      drawer.close();
      event.currentTarget.disabled=true;
      pendingGrid=saved;
      try {
        // A profile drawer can outlive a save in another tab. Check the
        // exact Swift payload before startResume changes the garage driver.
        book.refresh();
        if (!sameGrid(saved,book.player(owner).series[grid.mode])) return;
        if (!validResume(saved.raw)) {
          say('Cette sauvegarde de coupe est invalide ou incompatible.');
          return;
        }
        // A voluntary return to the garage during loading resolves to null.
        if (await startResume(saved.raw) === false) say('Reprise indisponible. Tu peux toujours lancer une nouvelle partie.');
      } catch { say('Cette sauvegarde est illisible. Tes médailles restent disponibles.'); }
      finally { pendingGrid=null; garage(current); }
    },'gp-button resume-cup');
    // Show the saved seats, not the current garage choices. Keep the
    // original error path for an incompatible grid from another release.
    const course=track(grid.nextTrackID);
    const seats=savedDrivers(grid);
    if (!course || seats.some(d=>!d)) {
      action.textContent=resumeLabel(grid);
      return action;
    }
    const poster=tag('img',null,'gp-poster');
    poster.alt='';
    showCourseImage(poster,course);
    const crew=tag('span',null,'resume-drivers');
    for (const seat of seats) {
      const name=tag('span',seat.name);
      const portrait=crewPortrait(seat.id);
      if (portrait) name.prepend(portrait);
      crew.append(name);
    }
    action.append(poster,tag('small','Reprendre'+resumeRound(grid)),tag('strong',course.name),crew);
    return action;
  }
  let updateProfile;
  function openProfiles() {
    book.refresh();
    const p=book.player(owner);
    const top=tag('div',null,'gp-heading');
    const heading=tag('h2','Profils et options');
    heading.id='profile-title';
    top.append(heading,button('Fermer',()=>drawer.close()));
    const options=tag('div',null,'gp-tabs');
    for (const [i,name] of profileNames.entries()) {
      const tab=button(name,()=>{
        owner=i;
        if (owner!==2) try { storage.setItem('turbo-ui-profile',String(i)); } catch {}
        garage(current); openProfiles();
        drawer.querySelector('[aria-pressed=true]')?.focus();
      });
      tab.setAttribute('aria-pressed',String(i===owner));
      options.append(tab);
    }
    const notice=text(''), score=tag('div',null,'gp-score'), awards=honours();
    drawer.replaceChildren(top,options,notice,score,awards.group,settings);
    // Keep each mode in place when a different series is saved.
    const slots=[];
    if (!isDemo && owner!==2) for (const [id,title] of Object.entries(cupNames)) {
      const slot=tag('div');
      drawer.append(slot);
      let saved;
      slots.push(player=>{
        const entry=player.series[id];
        if (matchesGrid(saved,entry)) return;
        const active=document.activeElement;
        if (slot.contains(active)) {
          // Never arm the new grid under a pending Enter or pad press.
          const tab=options.querySelector('[aria-pressed=true]');
          const pad=active.classList.contains('pad-focus');
          tab.focus();
          if (pad) markPadFocus(tab);
        }
        saved=entry;
        if (entry) slot.replaceChildren(tag('h3',title),resumeButton(entry));
        else slot.replaceChildren();
      });
    }
    const list=tag('div',null,'gp-courses');
    const tip=text('Bats chaque pilote dans son chapitre pour gagner son autocollant.');
    drawer.append(tag('h3','Grand Prix des Miettes'),tip);
    const cards=chapters.map((c,index)=>{
      const btn=button('',()=>{drawer.close();selectChapter(c.trackID);});
      const course=track(c.trackID);
      const label=String(index+1).padStart(2,'0')+' '+course.name;
      const poster=tag('img',null,'gp-poster');
      poster.alt='';
      showCourseImage(poster,course);
      btn.append(poster,tag('span',label));
      list.append(btn);
      return {btn,label};
    });
    const specials=tag('div',null,'gp-specials');
    for (const stage of catalog.season.stages) {
      const card=button('',()=>{
        drawer.close();
        chooseSpecial(stage);
        focusStart();
      });
      const mark=tag('small',null,'stage-mark');
      mark.setAttribute('aria-hidden','true');
      card.append(coursePoster(stage,true),tag('strong',stage.title),mark);
      specials.append(card);
    }
    updateProfile=player=>{
      for (const update of slots) update(player);
      notice.textContent=warning();
      notice.hidden=!notice.textContent;
      const total=player.medals.length;
      score.replaceChildren(tag('strong',titleOf(total)),
        text('★ '+total+'/18   ·   '+player.podiums+(player.podiums===1?' podium':' podiums')+
          '   ·   '+player.cups+(player.cups===1?' coupe':' coupes')));
      const next=titles.find(([n])=>n>total);
      if (next) score.append(tag('small','À '+next[0]+' étoiles · '+next[1]));
      score.append(text('Coupe des flocons · '+completedStages(player)+' / '+catalog.season.stages.length));
      awards.update(player);
      catalog.season.stages.forEach((stage,i)=>describeStage(specials.children[i],stage,player,'profile-brief-'));
      tip.hidden=owner===2 || isDemo || player.rivals.length>=chapters.length;
      for (const [index,c] of chapters.entries()) {
        const {btn,label}=cards[index];
        const stars=chapterScore(c,player.medals);
        showChapterScore(btn,stars);
        btn.setAttribute('aria-label',label+' · '+c.title+' · '+stars.label);
        const sticker=btn.querySelector('.gp-sticker');
        if (player.rivals.includes(c.rivalID)) {
          if (sticker) continue;
          const portrait=tag('img',null,'gp-sticker');
          portrait.src='./art/'+c.rivalID+'.webp';
          portrait.alt='';
          btn.append(portrait);
          btn.setAttribute('aria-description',tr('Autocollant')+' · '+driver(c.rivalID).name);
        } else if (sticker) {
          sticker.remove();
          btn.removeAttribute('aria-description');
        }
      }
    };
    updateProfile(p);
    drawer.append(list,tag('h3','Épreuves spéciales'),specials,challenges.menu(()=>drawer.close()));
    if(!isDemo && owner!==2) drawer.append(challenges.transfer(book,()=>{garage(current);openProfiles();},validResume));
    if(!drawer.open) drawer.showModal();
  }
  profileButton.onclick=openProfiles;
  window.addEventListener('storage',e=>{
    if (e.key?.startsWith('turbo-miette.progress.v1') && byId('race').hidden) {
      const active=document.activeElement;
      const chapter=active.id==='garage-grand-prix';
      const resume=active.matches('#grand-prix .resume-cup');
      const pad=active.classList.contains('pad-focus');
      const previous=garageGrid;
      book.refresh();garage(current);onProgressChange();
      if (drawer.open && owner!==2) {
        // A new grid can push an unchanged control off screen. Follow only
        // a visible selection, never one the player has scrolled away from.
        const offset=()=>active.getBoundingClientRect().top-drawer.getBoundingClientRect().top-drawer.clientTop;
        const before=drawer.contains(active) && active.matches('button') ? offset() : null;
        const visible=before!==null && before<drawer.clientHeight && before+active.offsetHeight>0;
        updateProfile(book.player(owner));
        // Let translated rows wrap first. A replaced grid has already
        // transferred focus to the profile tab.
        if (visible) queueMicrotask(()=>{
          if (drawer.open && document.activeElement===active) drawer.scrollTop+=offset()-before;
        });
      }
      if (!chapter && !resume) return;
      // The panel was rebuilt. Keep the reading position, but never put a
      // different starting grid under a pending press of Enter or A.
      const next=chapter ? byId('garage-grand-prix') :
        sameGrid(previous,garageGrid) ? panel.querySelector('.resume-cup') : mode;
      next.focus({preventScroll:next!==mode});
      if (pad) markPadFocus(next);
    }
  });
  function starting({mode,duel,resuming,confirmReplacement}) {
    book.refresh();
    const existing = book.player(owner).series[mode];
    const restore = pendingGrid ?? (resuming ? existing : null);
    if (restore && !sameGrid(restore,existing)) return false;
    if (!isDemo && existing && !restore && !confirmReplacement()) return false;
    session={owner,duel,id:restore?.id ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),previous:existing?.id??null,previousRaw:existing?.raw};
    replay.reset();
    return true;
  }
  function onState(state) {
    replay.record(state);
    const status=state.grandPrixStatus;
    hud.hidden=!status || state.phase!=='racing' || !!state.duel;
    if (!hud.hidden) {
      const message='★ '+status.earned.length+'/3   ·   '+tr(status.hint);
      if (hud.textContent!==message) hud.textContent=message;
    }
  }
  function pauseGoals(state) {
    const status=state.grandPrixStatus;
    if (state.mode!=='grandPrix' || state.duel || status?.trackID!==state.track) return null;
    const chapter=chapters.find(c=>c.trackID===state.track);
    if (!chapter) return null;

    // Only this attempt counts here. The profile may already own all three stars.
    const group=tag('section');
    group.id='pause-grand-prix';
    group.tabIndex=0;
    const title=tag('h3',chapter.title);
    title.id='pause-chapter';
    group.setAttribute('aria-labelledby',title.id);
    const score=tag('span','★ '+status.earned.length+'/'+chapter.objectives.length);
    title.append(score);
    group.append(title);
    const list=objectives(chapter,status.earned,status.hint);
    if (status.hint && !list.querySelector('[aria-current]')) {
      const hint=text(status.hint);
      hint.id='pause-goal-hint';
      group.append(hint);
    }
    group.append(list);
    return group;
  }
  function results(state,content,actions) {
    const chapter=chapters.find(c=>c.trackID===state.track);
    const before=book.player(owner).medals.length;
    const prior=achievements(book.player(owner));
    const previousRivals=book.player(owner).rivals.length;
    const saved=!isDemo && book.podium(session,state);
    const p=book.player(owner);
    if (state.grandPrixStatus && chapter) {
      const summary=tag('div',null,'gp-summary');
      summary.append(tag('strong',chapter.title),objectives(chapter,state.grandPrixStatus.earned));
      if (p.medals.length>before) summary.append(text('Palmarès · '+p.medals.length+' étoiles sur 18'));
      if (titleOf(before)!==titleOf(p.medals.length)) summary.append(text('Nouveau titre · '+titleOf(p.medals.length)));
      const duel=state.rivalFinish;
      if (duel) {
        const portrait=tag('img');
        portrait.src='./art/'+duel.driverID+'.webp';
        portrait.alt='';
        const result=tag('div',null,'gp-chapter gp-rival');
        const response=tag('div');
        const gap=duel.margin==null ? tr('Abandon') : duel.margin>0 && duel.margin<.001 ? '< 1 ms' :
          duel.margin.toFixed(3).replace('.',document.documentElement.lang==='fr'?',':'.')+' s';
        if (p.rivals.length>previousRivals) response.append(tag('small','Nouvel autocollant'));
        response.append(tag('strong',tr(duel.won?'Devant':'Derrière')+' '+driver(duel.driverID).name+' · '+gap),
          text('« '+tr(duel.quote)+' »'));
        result.append(portrait,response);
        summary.prepend(result);
      }
      content.splice(1,0,summary);
      const next=chapters[chapters.indexOf(chapter)+1];
      if(next) actions.unshift(['Chapitre suivant',()=>{leave();selectChapter(next.trackID);byId('go').click();}]);
    }
    if (state.mode==='timeTrial' && !state.demo) challenges.finish(state,content);
    if(saved) awardNotices(prior,p,content);
    if (warning()) content.push(text(warning()));
    else if (!saved && Object.hasOwn(cupNames,state.mode)) content.push(text('La sauvegarde a changé. La dernière version disponible a été conservée.'));
    else if (state.cupResume && state.phase==='roundOver') content.push(text('Manche enregistrée · reprends depuis le profil '+profileNames[owner]+'.'));
    const clip=replay.panel(preferences.calm,state,catalog);
    if (clip) content.push(clip);
    garage(current);
  }
  return {garage,menuEvents,starting,onState,pauseGoals,results,friendGhost:challenges.match,
    get bodyKit(){return kits.chosen(owner,book.player(owner));},
    get paints(){return kits.paints(owner);},
    get guest() { return owner===2; }};
}
