// A voluntary, unranked comparison. The fragment is never sent with the HTTP request.
// Neither player identity, replay, ticket nor a personal identifier enters the URL.
import {rulesFor} from './online-records.js';
export function parseChallenge(hash,catalog) {
  if (!hash.startsWith('#defi=') || hash.length>160) return null;
  const [version,track,driver,difficulty,ms,...rest]=hash.slice(6).split('.');
  if (rest.length || version!==String(rulesFor(track)) || !['picnic','spicy'].includes(difficulty)
    || !catalog.tracks.some(c=>c.id===track) || !catalog.drivers.some(c=>c.id===driver)
    || !/^[1-9]\d{3,7}$/.test(ms)) return null;
  return {track,driver,difficulty,ms:Number(ms)};
}
export function localChallenges(catalog) {
  const byId=id=>document.getElementById(id);
  const el=(name,label)=>{const item=document.createElement(name);item.textContent=label;return item;};
  let duel=parseChallenge(location.hash,catalog);
  const formatted=ms=>(ms/1000).toFixed(3).replace('.',',')+' s';
  const name=challenge=>catalog.drivers.find(d=>d.id===challenge.driver).name+' · '+
    catalog.tracks.find(c=>c.id===challenge.track).name;
  const week=Math.floor((Date.now()+3*86400000)/(7*86400000));
  const weekly={track:catalog.tracks[week%catalog.tracks.length].id,
    driver:catalog.drivers[(week+Math.floor(week/catalog.tracks.length))%catalog.drivers.length].id,difficulty:'picnic'};
  function configure(choice) {
    if(byId('duel').checked) byId('duel').click();
    byId('mode').value='timeTrial'; byId('mode').dispatchEvent(new Event('change'));
    byId('difficulty').value=choice.difficulty==='picnic'?'picnic':'espresso';
    byId('difficulty').dispatchEvent(new Event('change'));
    byId('drivers').querySelector('[data-id="'+choice.driver+'"]').click();
    byId('tracks').querySelector('[data-id="'+choice.track+'"]').click();
    byId('go').focus();
  }
  function menu(close) {
    const group=el('section','');
    group.className='gp-week';
    for (const [challenge,title] of [[weekly,'Défi de la semaine'],[duel,'Défi reçu']]) {
      if(!challenge)continue;
      const button=el('button',name(challenge)+(challenge.ms?' · '+formatted(challenge.ms):''));
      button.type='button';button.className='gp-button';
      button.onclick=()=>{close();configure(challenge);};
      group.append(el('h3',title),button);
    }
    return group;
  }
  function garage(config,container) {
    if(!duel)return;
    const call=el('button','Défi reçu · '+name(duel)+' en '+formatted(duel.ms));
    call.className='gp-button';call.type='button';call.onclick=()=>configure(duel);
    container.append(call);
  }
  function finish(state,content) {
    const ms=state.trial?.splitsMs?.at(-1);
    if (!ms || state.demo) return;
    const {track,difficulty}=state,driver=state.driverIDs[0];
    if(duel && track===duel.track && difficulty===duel.difficulty && driver===duel.driver) {
      const diff=ms-duel.ms;
      content.push(el('p',diff===0?'Défi · égalité !':'Défi · '+formatted(Math.abs(diff))+(diff>0?' de retard.':' d’avance !')));
    }
    const group=el('details','');
    group.className='gp-clip';
    group.append(el('summary','Défier un ami'),el('p','Le lien contient le pilote, le circuit, la difficulté et le temps. Le fantôme reste ici. Comparaison amicale, hors classement.'));
    const button=el('button','Copier le lien du défi');
    button.type='button';button.className='gp-button';
    button.onclick=async()=>{
      const url=new URL(location.pathname,location.origin);
      url.hash='defi='+[rulesFor(track),track,driver,difficulty,ms].join('.');
      try { await navigator.clipboard.writeText(url.href);button.textContent='Lien copié'; }
      catch {
        const field=el('input','');field.value=url.href;field.readOnly=true;
        field.setAttribute('aria-label','Lien du défi');button.replaceWith(field);field.select();
      }
    };
    group.append(button);content.push(group);
  }
  return {menu,garage,finish};
}
