import {publishTrial,readBoard,retryPending} from './online-records.js';

function element(tag,text) {
  const node=document.createElement(tag); node.textContent=text; return node;
}
export function boardView(track,difficulty,format,driverName) {
  const section=element('section','');
  section.setAttribute('aria-label','Classement en ligne');
  const status=element('p','Chargement du classement…');
  status.setAttribute('role','status');
  section.append(status);
  void readBoard(track,difficulty).then(({board,cached})=>{
    if (!board) {status.textContent='Classement indisponible hors ligne.';return;}
    status.textContent=(cached ? 'Dernier classement reçu · ' : 'Mis à jour le ') + new Date(board.updatedAt).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR');
    if (!board.entries.length) {section.append(element('p','Le premier chrono reste à établir.'));return;}
    const list=element('ol','');
    list.translate=false; // Driver names and published nicknames are identifiers.
    for (const row of board.entries) list.append(element('li',row.alias+' · '+driverName(row.driver)+' · '+format(row.timeMs/1000,2)));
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
    if (s) section.append(element('p','Tour '+s.lap+' · secteur '+s.sector+' · '+(Math.abs(s.deltaMs)/1000).toFixed(2)+' s '+(s.deltaMs<0?'gagnées':'perdues')+(state.friendChallenge?' sur le fantôme ami.':' sur ton fantôme.')));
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
  button.type='button';button.onclick=()=>{button.replaceWith(onBoard());};
  section.append(button);
  return section;
}
window.addEventListener('online',retryPending);
void retryPending();
