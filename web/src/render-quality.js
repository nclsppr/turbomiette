// The CSS viewport and HUD stay fixed. Walk the same buffer sizes in either
// direction so rounding never raises the ceiling or loses a step on return.
export function renderQuality({deviceRatio, mobile, low = false, software = false}) {
  const forcedLight = low || software;
  const levels = [Math.min(deviceRatio || 1, software ? .6 : low ? 1 : mobile ? 1.45 : 1.7)];
  while (levels.at(-1) > .8) levels.push(Math.max(.8, levels.at(-1) * .85));

  let level = 0, light = forcedLight;
  let slow = 0, stable = 0, lastTime;
  let best = 0, testingRatio = false, testingLights = false;

  function startRace() {
    // Materials, particles and lighting are selected together when loading.
    // If that trial fell back, keep at least the next circuit lightweight.
    testingLights = !forcedLight && light && !testingLights && level === 0 && stable >= 12;
    if (testingLights) light = false;
    resetSamples();
    testingRatio = false;
    best = 0;
  }

  function resetSamples() {
    slow = stable = 0;
    lastTime = undefined;
  }

  function sample(dt, nowMs, visible) {
    if (!visible || !(dt > 0) || !Number.isFinite(dt)) {
      resetSamples();
      return;
    }
    const elapsed = (nowMs - lastTime) / 1000;
    lastTime = nowMs;
    const threshold = levels[level] > .8 ? 1 / 41 : 1 / 27;
    slow = dt > threshold ? slow + Math.min(dt, .1) : Math.max(0, slow - dt * .7);
    if (slow > 2) {
      slow = stable = 0;
      if (level + 1 < levels.length) {
        level++;
        // A failed step up must not trigger a resize loop on this circuit.
        if (testingRatio) best = level;
      } else if (!light) {
        light = true;
        best = 0;
      }
      testingRatio = false;
      return;
    }

    // Require real rendering time as well as game time. A replay can advance
    // in fixed steps and a resumed tab can have a long gap between draws.
    if (!(elapsed > 0) || elapsed > .1) stable = 0;
    else if (Math.max(dt, elapsed) <= 1 / 50) stable += Math.min(dt, elapsed);
    else stable = Math.max(0, stable - 3 * Math.max(dt, elapsed));
    if (stable >= 6) {
      testingRatio = level > best;
      if (testingRatio) {
        level--;
        slow = stable = 0;
      }
    }
  }

  return { startRace, sample, get ratio() { return levels[level]; }, get light() { return light; } };
}
