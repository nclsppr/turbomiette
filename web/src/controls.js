// Slots belong to players, not to the current order of navigator.getGamepads().
// Identical controllers share a model ID but have distinct live indexes.
const padKey = pad => pad.index + '/' + pad.id;
const menusDown = pads => new Set(pads.filter(pad => pad.buttons[9]?.pressed).map(padKey));
const pedals = pad => (pad.buttons[0]?.pressed ? 1 : 0) | (pad.buttons[1]?.pressed ? 2 : 0);
const driving = (pad, blocked = 0) => Math.abs(pad.axes[0] || 0) > .13 ||
  !!(pedals(pad) & ~blocked) || [3,14,15].some(i => pad.buttons[i]?.pressed);

export class ControllerSeats {
  constructor(sources, pads) {
    this.slots = sources.map(source => ({source, key:null, lost:false}));
    this.menus = menusDown(pads);
    this.releaseBeforeDriving(pads);
  }
  releaseBeforeDriving(pads) {
    // Confirm and Back double as pedals. Wait for each physical button
    // held at the transition to be released, independently on each pad.
    this.blocked = new Map();
    for (const pad of pads) {
      const mask = pedals(pad);
      if (mask) this.blocked.set(padKey(pad),mask);
    }
  }
  get waiting() {
    // A lost solo pad also needs a deliberate rejoin, but its seat stays
    // automatic so keyboard and touch work again after reconnection.
    return this.slots.findIndex(slot => !slot.key && (slot.source === 'pad' || slot.lost));
  }
  owns(pad) {
    return this.slots.some(slot => slot.key === padKey(pad));
  }
  useKeyboard(index) {
    this.slots[index] = {source:'local', key:null, lost:false};
  }
  disconnect(pad, pads) {
    this.blocked.delete(padKey(pad));
    const slot = this.slots.find(s => s.key === padKey(pad));
    if (!slot) return false;
    this.lose(slot, pads);
    return true;
  }
  lose(slot, pads) {
    slot.key = null;
    slot.lost = true;
    this.menus = menusDown(pads);
  }
  poll(pads, canJoin = true) {
    for (const [key,mask] of this.blocked) {
      const pad = pads.find(p => padKey(p) === key);
      const held = pad && (pedals(pad) & mask);
      if (held) this.blocked.set(key,held);
      else this.blocked.delete(key);
    }
    const previous = this.menus;
    this.menus = menusDown(pads);
    const menuPress = pad => this.menus.has(padKey(pad)) && !previous.has(padKey(pad));
    const assigned = this.slots.map(slot => {
      slot.blocked = this.blocked.get(slot.key) || 0;
      return pads.find(p => padKey(p) === slot.key);
    });
    let lost = false;
    this.slots.forEach((slot,i) => {
      if (slot.key && !assigned[i]) { this.lose(slot,pads); lost = true; }
    });
    if (lost || !canJoin) return {lost,assigned};
    // Solo accepts the first intentional input. In a duel, assignment and
    // reconnection require an explicit Menu edge, one player at a time.
    const waiting = this.waiting;
    if (waiting >= 0) {
      const pad = pads.find(p => !assigned.includes(p) && menuPress(p) && !driving(p));
      if (!pad) return {assigned};
      this.slots[waiting].key = padKey(pad);
      this.slots[waiting].lost = false;
      assigned[waiting] = pad;
      return {assigned,joined:true};
    }
    const first = this.slots[0];
    if (!first.key && first.source === 'auto') {
      const pad = pads.find(p => menuPress(p) || driving(p, this.blocked.get(padKey(p))));
      if (pad) {
        first.key = padKey(pad);
        first.blocked = this.blocked.get(first.key) || 0;
        assigned[0] = pad;
      }
    }
    return {assigned,menu:assigned.some(pad => pad && menuPress(pad))};
  }
}

export const bindings = {
  ArrowLeft:'left', KeyA:'left', KeyQ:'left', ArrowRight:'right', KeyD:'right',
  ShiftLeft:'brake', ShiftRight:'brake', Space:'boost',
  KeyJ:'p2-left', KeyL:'p2-right', KeyM:'p2-brake', Semicolon:'p2-brake', KeyN:'p2-boost'
};

export function readControls(slots, assigned, pending, padSettings) {
  const commands = slots.map((slot,i) => {
    const pad = assigned[i];
    const settings = padSettings?.[i];
    const pressed = name => slot.source !== 'pad' && pending.has((i ? 'p2-' : '') + name);
    // In solo a pad can coexist with the keyboard and touch buttons. Tune
    // only its stick and face buttons before combining the input sources.
    const stick = pad?.axes[0] || 0;
    const analog = Math.abs(stick)>.13 ? Math.max(-1,Math.min(1,-stick*(settings?.gain ?? 1))) : 0;
    const left = pressed('left') || pad?.buttons[14]?.pressed;
    const right = pressed('right') || pad?.buttons[15]?.pressed;
    const value = Number(!!left) - Number(!!right);
    const active = pad ? pedals(pad) & ~slot.blocked : 0;
    return {steering:value || analog, padIndex:pad?.index,
      brake:pressed('brake') || !!(active & (settings?.swap ? 1 : 2)),
      boost:pressed('boost') || !!(active & (settings?.swap ? 2 : 1))};
  });
  if (commands.length > 1) commands[0].second = commands[1];
  return commands[0];
}
