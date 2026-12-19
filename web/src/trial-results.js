import {publishTrial,readBoard,retryPending} from './online-records.js';
import {trialGap} from './trial-gap.js';
import {lapTime,trialFinish} from './race-finish.js';
import {tr} from './i18n.js';
import {crewPortrait} from './studio.js';

function element(tag,text) {
  const node=document.createElement(tag); node.textContent=text; return node;
}
export function boardView(track,difficulty,driverName,category) {
  const section=element('section','');
  section.className='online-board';
  section.tabIndex=0;
  section.setAttribute('aria-label','Classement en ligne');
  const info=element('div','');
  if (category) info.append(element('strong',category));
  const status=element('p','Chargement du classement…');
  status.setAttribute('role','status');
  info.append(status);
  section.append(info);
  void readBoard(track,difficulty).then(({board,cached})=>{
    if (!board) {status.textContent='Classement indisponible hors ligne.';return;}
    status.textContent=(cached ? 'Dernier classement reçu · ' : 'Mis à jour le ') + new Date(board.updatedAt).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR');
    if (!board.entries.length) {section.append(element('p','Le premier chrono reste à établir.'));return;}
    const list=element('ol','');
    list.setAttribute('role','list');
    list.translate=false; // Driver names and published nicknames are identifiers.
    // The server orders by milliseconds. Use a single precision for the
    // whole table so close runs remain distinct and the clocks line up.
    const precision=board.entries.some(row=>row.timeMs%10) ? 3 : 2;
    for (const [i,row] of board.entries.entries()) {
      const item=element('li','');
      const driver=driverName(row.driver);
      const finish=trialFinish(row.timeMs,document.documentElement.lang,precision);
      item.setAttribute('aria-label',[tr('Position')+' '+(i+1),row.alias,driver,finish.spoken].join(', '));
      const names=element('span',row.alias);
      names.append(element('small',driver));
      const portrait=crewPortrait(row.driver);
      item.append(element('b',i+1));
      if (portrait) item.append(portrait);
      item.append(names,element('strong',finish.time));
      list.append(item);
    }
    section.append(list);
  });
  return section;
}
// Keep the official best lap, including ties. At full precision adjacent
// laps can be a millisecond apart even when their hundredths are identical.
export function trialSheet(trial,crew,finish) {
  const sheet=element('section','');
  sheet.className='race-podium trial-sheet';
  sheet.tabIndex=0;
  sheet.setAttribute('aria-label',tr('Ton chrono'));
  const row=element('div','');
  row.className='trial-total';
  const driver=element('strong',tr(crew.name));
  driver.append(element('small',[tr(crew.vehicle),tr(crew.paint)].filter(Boolean).join(' · ')));
  const total=element('time',finish.time);
  total.dateTime='PT'+(Math.floor(trial.splitsMs.at(-1)/10)/100)+'S';
  total.setAttribute('aria-label',finish.spoken);
  row.append(crew.badge,driver,total);
  const laps=element('dl','');
  trial.lapsMs.forEach((ms,index)=>{
    const lap=element('div','');
    const name=element('dt',tr('Tour')+' '+(index+1));
    if (index===trial.bestLapIndex) {
      lap.className='best-lap';
      name.append(' ',element('small',tr('Meilleur tour')));
    }
    const clock=lapTime(ms,document.documentElement.lang);
    const value=element('dd',''), time=element('time',clock.time);
    time.dateTime='PT'+(ms/1000)+'S';
    time.setAttribute('aria-label',clock.spoken);
    value.append(time);
    lap.append(name,value);
    laps.append(lap);
  });
  sheet.append(row,laps);
  return sheet;
}

export function trialResultView(state,format,onBoard) {
  const section=element('section','');
  section.className='trial-actions';
  const trial=state.trial;
  if (trial) {
    const s=trial.sectorComparison;
    if (s) section.append(element('p','Tour '+s.lap+' · secteur '+s.sector+' · '+trialGap(s.deltaMs/1000,state.friendChallenge).summary));
    if (state.legacyTime) section.append(element('p','Anciennes règles · record local '+format(state.legacyTime,2)));
  }
  if (!state.demo && !state.guest && !state.friendChallenge && trial) {
    const status=element('p',state.rankedTicket ? '' : 'Départ hors ligne · chrono local.');
    status.setAttribute('role','status');
    if (state.rankedTicket) {
      const retry=element('button','Réessayer la publication');retry.type='button';retry.hidden=true;
      retry.onclick=()=>{retry.hidden=true;void retryPending();};
      const feedback=message=>{
        status.textContent=message;
        retry.hidden=!message.includes('attente');
      };
      const publish=element('button','Publier mon chrono sous un pseudo de jeu');
      publish.type='button';
      publish.onclick=async()=>{
        // Keep the result sheet current if the connection returns while it is open.
        const update=event=>{
          if (!status.isConnected) { window.removeEventListener('turbo-publication',update); return; }
          if (event.detail.ticket === state.rankedTicket) feedback(event.detail.message);
          if (event.detail.ticket === state.rankedTicket && !event.detail.message.includes('attente')) window.removeEventListener('turbo-publication',update);
        };
        window.addEventListener('turbo-publication',update);
        publish.disabled=true; status.textContent='Publication en cours…';
        const queued=await publishTrial(state.rankedTicket,trial.splitsMs,feedback,state.track);
        if (!queued) { publish.disabled=false;window.removeEventListener('turbo-publication',update); }
      };
      section.append(publish,retry);
    }
    section.append(status);
  }
  const button=element('button','Voir le top 10');
  button.type='button';button.onclick=()=>{
    const board=onBoard();
    button.replaceWith(board);
    // Move focus before the request finishes. A late reply must never
    // take focus back from another action or the next race.
    board.focus();
  };
  section.append(button);
  return section;
}
window.addEventListener('online',retryPending);
void retryPending();
