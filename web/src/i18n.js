import messages from '../../Sources/TurboMiette/Translations.json' with {type:'json'};

// Localize only the displayed text. Engine identifiers, profile names in
// saves, form values, URLs and downloaded files keep their canonical values.
const dictionary = new Map(Object.entries({...messages.exact, ...messages.phrases}));
for (const [source, target] of dictionary) {
  const upper = source.toUpperCase();
  if (!dictionary.has(upper)) dictionary.set(upper, target.toUpperCase());
}
const phrases = Object.keys(messages.phrases);
const alternatives = [...new Set([...phrases, ...phrases.map(s=>s.toUpperCase())])]
  .sort((a,b)=>b.length-a.length)
  .map(s=>s.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')).join('|');
const pattern = new RegExp('(?<![\\p{L}\\p{N}_])(?:'+alternatives+')(?![\\p{L}\\p{N}_])','gu');
const preference = 'turbo-ui-language';
let language = 'fr';

export function tr(source, locale=language) {
  if (locale !== 'en' || !source) return source;
  const exact = dictionary.get(source);
  if (exact) return exact;
  if (!/\p{L}/u.test(source)) return source;
  return source.replace(pattern, match=>dictionary.get(match));
}

// Switch in place to preserve unsaved progress, focus, live form values and
// pending transfers even if the browser blocks storage. Observe only in English.
function install() {
  const toggle = document.getElementById('language');
  const url = new URL(location.href);
  const override = url.searchParams.get('lang');
  let saved;
  try { saved = localStorage.getItem(preference); } catch { /* Optional. */ }
  language = (override === 'fr' || override === 'en' ? override : saved) === 'en' ? 'en' : 'fr';

  const attrs = ['title','alt','aria-label','aria-description','aria-valuetext','placeholder','data-place'];
  const originals = new WeakMap();
  function localize(node, attr='') {
    const value = attr ? node.getAttribute(attr) : node.data;
    if (!value) return;
    let values = originals.get(node);
    const previous = values?.get(attr);
    if (previous?.translation === value && language === 'en') return;
    const source = previous?.translation === value ? previous.source : value;
    const core = source.trim();
    // Garage descriptions join the seat, crew, vehicle and ratings.
    // A complete sentence such as the sprint rule has an exact translation
    // even when it follows a name. Prefer a whole translation if present.
    let text = attr==='aria-description' && core.includes(' · ') && !dictionary.has(core)
      ? core.split(' · ').map(part=>tr(part)).join(' · ') : tr(core);
    // Keep the original challenge time for switching back to French.
    // Only format displayed seconds, never the shared dictionary or data.
    if (!attr && language==='en' && text.includes(',')) {
      text = text.replace(/\b(\d+),(\d{3} s)\b/g,'$1.$2');
    }
    const translation = core === text ? source : source.replace(core, ()=>text);
    if (translation === value) return;
    // French restores the source. Caching it as a translation would make
    // the next switch to English skip this node until the page reloads.
    if (language === 'fr') values?.delete(attr);
    else {
      if (!values) originals.set(node,values=new Map());
      values.set(attr,{source,translation});
    }
    if (attr) node.setAttribute(attr,translation);
    else node.data = translation;
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.parentElement?.closest('script,style,[translate="no"]')) localize(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script,style,[translate="no"]')) return;
    for (const attr of attrs) if (node.hasAttribute(attr)) localize(node,attr);
    for (const child of node.childNodes) visit(child);
  }
  const observer = new MutationObserver(records=>{
    for (const record of records) {
      if (record.type === 'attributes') localize(record.target,record.attributeName);
      else if (record.type === 'characterData') visit(record.target);
      else for (const added of record.addedNodes) visit(added);
    }
  });
  function render() {
    observer.disconnect();
    document.documentElement.lang = language;
    visit(document.body);
    const title = document.querySelector('title');
    if (title) visit(title);
    const description = document.querySelector('meta[name=description]');
    if (description) localize(description,'content');
    if (toggle) {
      toggle.lang = language === 'en' ? 'fr' : 'en';
      toggle.textContent = language === 'en' ? 'Français' : 'English';
    }
    if (language === 'en') observer.observe(document.body,{
      subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attrs
    });
  }
  toggle?.addEventListener('click',()=>{
    language = language === 'en' ? 'fr' : 'en';
    try { localStorage.setItem(preference,language); } catch { /* Optional. */ }
    if (override) {
      const current = new URL(location.href);
      current.searchParams.set('lang', language);
      history.replaceState(history.state,'',current);
    }
    render();
  });
  render();
}

if (globalThis.document?.getElementById('language')) install();
