import {exportProfiles, importProfiles, sealProfiles, sendProfiles, openProfiles, maxFileSize} from './profile-transfer.js';
import {maxGhostSize, parseFriendGhost} from './friend-ghost.js';

function tag(name,text='') {
  const item=document.createElement(name);
  item.textContent=text;
  return item;
}
function button(label,fn) {
  const item=tag('button',label);
  item.type='button';
  item.className='gp-button';
  item.onclick=fn;
  return item;
}
function section(title,description) {
  const group=tag('details');
  group.className='gp-clip tm-share';
  group.append(tag('summary',title),tag('p',description));
  return group;
}
function message() {
  const item=tag('p');
  item.setAttribute('role','status');
  return item;
}
function fileInput(label,suffix) {
  const input=tag('input');
  input.type='file';input.accept=suffix;
  input.setAttribute('aria-label',label);
  return input;
}
function download(data,name) {
  const anchor=tag('a');
  const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));
  anchor.href=url;
  anchor.download=name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function shareGhost(raw,catalog) {
  const ghost=parseFriendGhost(raw,catalog);
  if (!ghost) return null;
  const group=tag('div');
  group.append(tag('p','Le fichier .tmghost contient ce parcours, ton chrono et le véhicule. Envoie-le à un ami pour courir contre toi.'),
    button('Télécharger mon fantôme',()=>download(ghost.raw,'turbo-'+ghost.track+'-'+ghost.driver+'.tmghost')));
  return group;
}

export function receiveGhost(catalog,label,activate) {
  const group=section('Courir contre un ami','Ouvre un fichier .tmghost du jeu web ou Apple. Le défi reste dans cet onglet, hors classement. Ton record est conservé.');
  const input=fileInput('Fantôme reçu','.tmghost');
  const status=message(), preview=tag('div');
  input.onchange=async()=>{
    const file=input.files[0];
    preview.replaceChildren();status.textContent='';
    if (!file) return;
    try {
      if (file.size>maxGhostSize) throw new Error();
      const challenge=parseFriendGhost(await file.text(),catalog);
      if (input.files[0]!==file) return;
      if (!challenge) throw new Error();
      preview.append(tag('strong',label(challenge)),button('Préparer le défi',()=>activate(challenge)));
      preview.scrollIntoView({block:'nearest'});
    } catch { status.textContent='Ce fantôme est illisible ou incompatible avec les règles actuelles.'; }
  };
  group.append(input,status,preview);
  return group;
}

export function profileTransfer(book,catalog,refresh,validResume) {
  const group=section('Transférer mes profils','Copie J1 et J2, leurs récompenses et les coupes en cours. Les fantômes, les réglages et les identifiants de classement restent ici.');
  group.classList.add('tm-profiles');
  if (!globalThis.crypto?.subtle) {
    group.append(tag('p','Le transfert chiffré nécessite une connexion HTTPS.'));
    return group;
  }
  const status=message(), result=tag('div');
  const incoming=tag('input');
  incoming.type='text';incoming.autocomplete='off';incoming.autocapitalize='none';
  incoming.spellcheck=false;incoming.maxLength=48;
  incoming.placeholder='Code de transfert';
  incoming.setAttribute('aria-label','Code de transfert');
  const file=fileInput('Sauvegarde chiffrée','.tmprofiles');
  const controls=tag('fieldset');
  async function run(work,errorMessage) {
    controls.disabled=true;
    result.replaceChildren();
    status.textContent='Transfert en cours…';
    try { await work(); }
    catch { status.textContent=errorMessage; }
    finally {
      controls.disabled=false;
      (result.childElementCount ? result : status).scrollIntoView({block:'nearest'});
    }
  }
  function send(online) {
    return run(async()=>{
      const packet=await sealProfiles(exportProfiles(book,catalog,validResume));
      if (online) await sendProfiles(packet);
      else download(packet.payload,'turbo-miette.tmprofiles');
      const field=tag('input');
      field.value=packet.code;field.readOnly=true;
      field.setAttribute('aria-label','Code à conserver');
      status.textContent=online
        ? 'Code privé à usage unique, valable 15 minutes. Entre-le sur ton autre appareil.'
        : 'Garde ce code séparément du fichier chiffré. Il est indispensable pour le relire.';
      result.append(field,button('Copier le code',async event=>{
        const target=event.currentTarget;
        try { await navigator.clipboard.writeText(packet.code);target.textContent='Code copié'; }
        catch { field.select(); }
      }));
    },online ? 'Envoi indisponible. Essaie le fichier chiffré hors ligne.' : 'Impossible d’exporter ces profils. Vérifie les sauvegardes des coupes.');
  }
  function preview(raw,undo=false) {
    const expected=book.snapshot();
    status.textContent=undo ? 'Restaurer les profils précédents ?' : 'Remplacer les deux profils et leurs coupes sur cet appareil ?';
    for (const [i,p] of JSON.parse(raw).players.entries()) {
      const podiums=p.podiums===1 ? '1 podium' : p.podiums+' podiums';
      const cups=p.cups===1 ? '1 coupe' : p.cups+' coupes';
      result.append(tag('p','J'+(i+1)+' · ★ '+p.medals.length+' · '+podiums+' · '+cups+' · '+Object.keys(p.series).length+' en cours'));
    }
    result.append(button('Annuler',()=>{result.replaceChildren();status.textContent='Profils conservés.';}),
      button(undo ? 'Restaurer les deux profils' : 'Remplacer les deux profils',()=>{
        if (!book.replace(raw,expected)) {
          status.textContent='Le stockage est indisponible ou les profils ont changé. Rien n’a été remplacé.';
          result.replaceChildren();return;
        }
        refresh();
        const current=document.querySelector('.gp-drawer .tm-profiles');
        if (current) {
          current.open=true;
          current.querySelector('[role=status]').textContent=undo?'Profils restaurés.':'Les deux profils ont été importés.';
          current.querySelector('summary').focus();
        }
      }));
    if (undo) result.scrollIntoView({block:'nearest'});
  }
  function receive(online) {
    return run(async()=>{
      const source=file.files[0];
      if (!online && (!source || source.size>maxFileSize)) throw new Error();
      const raw=await openProfiles(incoming.value,online ? undefined : await source.text());
      const imported=importProfiles(raw,catalog,validResume);
      incoming.value='';file.value='';
      preview(imported);
    },online ? 'Code incorrect, déjà utilisé, expiré ou service indisponible.' : 'Code ou fichier invalide. Les profils sont inchangés.');
  }
  controls.append(tag('legend','Envoyer'),
    tag('p','Le code en ligne donne accès à une copie chiffrée pendant 15 minutes. Garde-le secret.'),
    button('Créer un code en ligne',()=>send(true)),button('Exporter un fichier chiffré',()=>send(false)));
  if (!book.memoryOnly) {
    controls.append(tag('h3','Recevoir'),incoming,button('Recevoir en ligne',()=>receive(true)),
      tag('p','Hors ligne, saisis le code ci-dessus et choisis le fichier .tmprofiles.'),
      file,button('Lire le fichier hors ligne',()=>receive(false)));
    const undo=book.undoSnapshot();
    if (undo) controls.append(button('Revenir aux profils précédents',()=>{result.replaceChildren();preview(undo,true);}));
  }
  group.append(controls,status,result);
  return group;
}
