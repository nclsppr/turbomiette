import {publishTrial,readBoard,retryPending} from './online-records.js';
import {trialGap} from './trial-gap.js';
import {raceFinish} from './race-finish.js';
import {tr} from './i18n.js';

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
    for (const [i,row] of board.entries.entries()) {
      const item=element('li','');
      const driver=driverName(row.driver);
      const finish=raceFinish(false,row.timeMs/1000,document.documentElement.lang);
      item.setAttribute('aria-label',[tr('Position')+' '+(i+1),row.alias,driver,finish.spoken].join(', '));
      const names=element('span',row.alias);
      names.append(element('small',driver));
      item.append(element('b',i+1),names,element('strong',finish.time));
      list.append(item);
    }
    section.append(list);
  });
  return section;
}
export function trialResultView(state,format,onBoard) {
  const section=element('section','');
  const trial=state.trial;
  if (trial) {
    const best=trial.bestLapIndex;
    section.append(element('p','Meilleur tour · T'+(best+1)+' en '+format(trial.lapsMs[best]/1000,2)));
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
