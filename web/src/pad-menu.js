function action(pad) {
  const down = index => pad.buttons[index]?.pressed;
  if (down(1)) return 'back';
  if (down(0)) return 'choose';
  if (down(12) || pad.axes[1] < -.6) return 'up';
  if (down(13) || pad.axes[1] > .6) return 'down';
  if (down(14) || pad.axes[0] < -.6) return 'left';
  if (down(15) || pad.axes[0] > .6) return 'right';
  return null;
}

function adjust(element, step) {
  if (element.tagName === 'SELECT') {
    const n = element.options.length;
    element.selectedIndex = (element.selectedIndex + step + n) % n;
  } else if (element.type === 'range') {
    element.stepUp(step);
  } else return false;
  for (const kind of ['input','change']) element.dispatchEvent(new Event(kind,{bubbles:true}));
  return true;
}

// Keep native controls and dialogs as the single source of focus and actions.
// In particular, a boost held through the finish must never skip the podium.
export function createPadMenu() {
  let scope, held;
  return (root,pads,back) => {
    const command = root && pads.map(action).find(Boolean);
    if (root !== scope) { scope=root; held=command; return; }
    if (!command) { held=null; return; }
    if (held) return;
    held=command;
    if (command === 'back') { back(root); return; }
    // Horizontal arrows wrap inside the portrait toolbar. In the rest
    // of the menu, use its single tab stop to enter or leave the row.
    const horizontal = command==='left' || command==='right';
    const active = document.activeElement;
    const row = horizontal && root.contains(active) && active.closest('[role="toolbar"]');
    const controls = [...(row || root).querySelectorAll('button,select,input,summary')].filter(el =>
      (row || !el.matches('[role="toolbar"] [tabindex="-1"]')) &&
      !el.disabled && el.getClientRects().length && (el.tagName==='SUMMARY' || !el.closest('details:not([open])')));
    if (!controls.length) return;
    const current = controls.indexOf(active);
    const element = controls[current];
    const step = command==='left' || command==='up' ? -1 : 1;
    if (element && horizontal && adjust(element,step)) return;
    if (element && command==='choose') {
      if (element.tagName==='SELECT') adjust(element,1);
      else element.click();
      return;
    }
    const next = controls[current===-1 ? 0 : (current+step+controls.length)%controls.length];
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest'});
    next.classList.add('pad-focus');
    next.addEventListener('blur',()=>next.classList.remove('pad-focus'),{once:true});
  };
}
