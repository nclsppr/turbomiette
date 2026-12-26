function action(pad) {
  const down = index => pad.buttons[index]?.pressed;
  if (down(1)) return 'back';
  if (down(0)) return 'choose';
  if (down(12) || pad.axes[1] < -.6) return 'ArrowUp';
  if (down(13) || pad.axes[1] > .6) return 'ArrowDown';
  if (down(14) || pad.axes[0] < -.6) return 'ArrowLeft';
  if (down(15) || pad.axes[0] > .6) return 'ArrowRight';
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

// Read the actual rows when a key is pressed. Container queries can move
// the six circuits from one row to two, even without a viewport resize.
// Offsets ignore the lift on hover, unlike getBoundingClientRect().
export function toolbarTarget(button,key) {
  const items = [...button.parentElement.children].filter(el=>!el.disabled);
  if (key==='Home') return items[0];
  if (key==='End') return items.at(-1);
  if (key==='ArrowUp' || key==='ArrowDown') {
    const column = items.filter(el=>el.offsetLeft===button.offsetLeft);
    return column[column.indexOf(button)+(key==='ArrowUp' ? -1 : 1)];
  }
  if (key==='ArrowLeft' || key==='ArrowRight') {
    // A single column at large text still accepts the same left/right
    // shortcuts as the horizontal course strip, including wrap-around.
    const row = button.parentElement.id==='tracks' && items.every(el=>el.offsetLeft===button.offsetLeft)
      ? items : items.filter(el=>el.offsetTop===button.offsetTop);
    const step = key==='ArrowLeft' ? -1 : 1;
    return row[(row.indexOf(button)+step+row.length)%row.length];
  }
}

const readingStops = '#garage-grand-prix,#panel-body > :is(ol,.trial-sheet,.control-guide,.driving-tips,#pause-grand-prix,#pause-guidance)[tabindex="0"],#panel-body .online-board,.gp-drawer .honours ul[tabindex="0"]';
const padStops = 'button,select,input,summary,'+readingStops;

// A pointer may have suppressed :focus-visible. Opening a dialog and
// returning to its trigger move focus without pressing a direction.
export function markPadFocus(next) {
  if (!next.matches(padStops) || next.classList.contains('pad-focus')) return;
  next.classList.add('pad-focus');
  next.addEventListener('blur',()=>next.classList.remove('pad-focus'),{once:true});
}

// The champion above the standings and the save notice below them
// share the list's pad stop. Use the same bounds in both directions.
function standingsEdge(list,step) {
  if (!list.matches('.cup-standings')) return list;
  if (step<0) {
    const before=list.previousElementSibling;
    const heading=before?.matches('p') ? before.previousElementSibling : before;
    return heading?.matches('#cup-heading') ? heading : list;
  }
  let edge=list;
  while (edge.nextElementSibling?.matches('p')) edge=edge.nextElementSibling;
  return edge;
}

export function revealSetting(next) {
  const label = next.closest('label');
  (label ?? next).scrollIntoView({block:'nearest'});
  // Keep the entire setting in view when it fits. On a short screen the
  // enlarged label can fill the scroll port before its slider even starts.
  const body = label?.closest('#panel-body,.gp-drawer');
  if (body && label.offsetHeight > body.clientHeight) {
    const top = body.getBoundingClientRect().top + body.clientTop;
    const bottom = top + body.clientHeight;
    const control = next.getBoundingClientRect();
    if (control.bottom > bottom) body.scrollTop += Math.ceil(control.bottom - bottom);
    else if (control.top < top) body.scrollTop -= Math.ceil(top - control.top);
  }
}

function focusWithPad(next,step) {
  next.focus({preventScroll:true});
  if (next.closest('.race-settings')) revealSetting(next);
  else next.scrollIntoView({block:'nearest'});
  // Enter from the podium at the heading, from the replay at the save notice.
  const edge = standingsEdge(next,-step);
  if (edge!==next) edge.scrollIntoView({block:step<0 ? 'end' : 'nearest'});
  markPadFocus(next);
}

// Keep native controls and dialogs as the single source of focus and actions.
// In particular, a boost held through the finish must never skip the podium.
export function createPadMenu(onArrow) {
  let scope, held;
  return (root,pads,back) => {
    const command = root && pads.map(action).find(Boolean);
    if (root !== scope) { scope=root; held=command; return; }
    if (!command) { held=null; return; }
    if (held) return;
    held=command;
    if (command === 'back') {
      back(root);
      markPadFocus(document.activeElement);
      return;
    }
    if (command !== 'choose' && onArrow?.(command)) {
      markPadFocus(document.activeElement);
      return;
    }
    const horizontal = command==='ArrowLeft' || command==='ArrowRight';
    const active = document.activeElement;
    const galleryPick = '.crew-gallery .crew-pick';
    const onPortrait = active.matches(galleryPick);
    if (root.contains(active) && (onPortrait || active.matches('[role="toolbar"] > button'))) {
      const next = toolbarTarget(active,command);
      if (next) return focusWithPad(next);
    }
    // Enter a grid at the confirmed choice and leave at its vertical edges.
    // The gallery keeps every portrait tabbable for keyboard users in 3D.
    const controls = [...root.querySelectorAll(padStops)].filter(el =>
      !el.matches('[role="toolbar"] [tabindex="-1"]') &&
      (!el.matches(galleryPick) || (onPortrait ? el===active : el.getAttribute('aria-pressed')==='true')) &&
      !el.disabled && el.getClientRects().length && (el.tagName==='SUMMARY' || !el.closest('details:not([open])')));
    if (!controls.length) return;
    const current = controls.indexOf(active);
    const element = controls[current];
    const step = command==='ArrowLeft' || command==='ArrowUp' ? -1 : 1;
    // Read tall sections in overlapping steps. The garage scrolls with
    // the document, while dialogs have their own scrolling areas.
    if (element?.matches(readingStops) && (command==='ArrowUp' || command==='ArrowDown')) {
      const body = root.dataset.kind==='help' ? root : element.closest('#panel-body,.gp-drawer');
      const section = standingsEdge(element,step).getBoundingClientRect();
      const start = body ? body.getBoundingClientRect().top + body.clientTop : 0;
      const height = body?.clientHeight ?? window.innerHeight;
      // Leave room for the focus outline outside the text.
      const inset = !body ? 6 : body===root ? 8 : 0;
      const top = start + inset;
      const bottom = start + height - inset;
      // The winner and duel margin above the podium have no separate
      // stop. In a sprint the list also owns the note below the times.
      const remaining = element.matches('.sprint-times') || (step<0 && element.matches('.race-podium'))
        ? (step<0 ? body.scrollTop : body.scrollHeight-height-body.scrollTop)
        : (step<0 ? top-section.top : section.bottom-bottom);
      if (remaining>1) {
        const halfPage = Math.ceil(height/2);
        // Space the stops evenly to avoid a final press for a few pixels.
        const distance = body ? Math.min(remaining,halfPage) : remaining/Math.ceil(remaining/halfPage);
        (body ?? document.scrollingElement).scrollTop += step*distance;
        markPadFocus(element);
        return;
      }
    }
    if (element && horizontal && adjust(element,step)) {
      markPadFocus(document.activeElement);
      return;
    }
    if (element && command==='choose') {
      if (element.tagName==='SELECT') adjust(element,1);
      else element.click();
      markPadFocus(document.activeElement);
      return;
    }
    focusWithPad(controls[current===-1 ? 0 : (current+step+controls.length)%controls.length],step);
  };
}
