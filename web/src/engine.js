import { WASI, Fd } from '@bjorn3/browser_wasi_shim';

const phases = ['countdown', 'racing', 'finishing', 'roundOver', 'finished'];
const rechargeBonuses = [undefined, 'drafting', 'bridge', 'jump'];
const decoder = new TextDecoder();
const encoder = new TextEncoder();

// null is a tire over a gap. undefined is an older module without
// per-wheel contacts, for which the centre surface still applies.
function tireSurface(catalog, index) {
  return index === -1 ? null : catalog.surfaces?.[index];
}

export function supportsDuel(mode) {
  return ['championship', 'houseCup', 'promenadeCup', 'freeLaps', 'sprint'].includes(mode);
}

function difficultyIndex(difficulty) {
  if (difficulty === 'picnic') return 0;
  // The garage stores "espresso", while replays and standings use "spicy".
  if (difficulty === 'espresso' || difficulty === 'spicy') return 1;
  throw new Error('Cette configuration de course est inconnue.');
}

// WASI provides Swift's standard runtime services. No user files or network are exposed.
export async function createEngine(source) {
  const wasi = new WASI([], [], [new Fd(), new Fd(), new Fd()]);
  const imports = { wasi_snapshot_preview1: wasi.wasiImport };
  const response = source instanceof Response ? source : null;
  if (response && !response.ok) throw new Error('Le moteur de course est indisponible.');
  const result = response?.headers.get('Content-Type')?.split(';')[0] === 'application/wasm'
    ? await WebAssembly.instantiateStreaming(response, imports)
    : await WebAssembly.instantiate(response ? await response.arrayBuffer() : source, imports);
  wasi.initialize(result.instance);
  const api = result.instance.exports;
  const threshold = api.tm_boost_start_charge?.() ?? .20;
  function readJSON(pointer) {
    if (!pointer) return null;
    return decoder.decode(new Uint8Array(api.memory.buffer, pointer, api.tm_json_length()));
  }
  const catalog = JSON.parse(readJSON(api.tm_catalog()));
  // The three special layouts change the route, never the room's floor.
  for (const stage of catalog.season?.stages ?? []) {
    stage.mapSurfaces=catalog.tracks.find(track=>track.id===stage.trackID)?.mapSurfaces;
  }
  const modes = catalog.modes;
  const drivers = new Map(catalog.drivers.map(driver => [driver.id, driver]));
  const stages = new Map((catalog.season?.stages ?? []).map(stage=>[stage.id,{
    ...stage, name:stage.title, finish:stage.gateGeometry.at(-1), checkpoints:stage.gateGeometry.slice(0,-1),
    size:catalog.tracks.find(track=>track.id===stage.trackID)?.size
  }]));
  const paintColors = new Map(catalog.paints?.map(({color})=>[color,'#'+color.toString(16).padStart(6,'0')]));
  let meta, metaPhase, nextStatusAt, kit, seatPaints;
  function refreshMeta() {
    meta = JSON.parse(readJSON(api.tm_meta()));
    if (meta.seasonStatus) {
      const stage = stages.get(meta.seasonStatus.stageID);
      // Compile the marks only for the selected layout and reuse them when
      // race metadata refreshes at the start, finish or podium.
      if (stage && !('ribbon' in stage) && api.tm_stage_ribbon) {
        stage.ribbon = JSON.parse(readJSON(api.tm_stage_ribbon()));
      }
      meta.seasonTrack = stage;
    }
    // Generate the edge strokes once per layout, never for a free lap.
    // A cached engine without this export keeps the original packed tape.
    if (api.tm_route_border && meta.mode !== 'freeLaps') {
      const layout = meta.seasonTrack ?? catalog.tracks.find(track => track.id === meta.track);
      if (layout && !('border' in layout)) layout.border = JSON.parse(readJSON(api.tm_route_border()));
    }
    for (const result of meta.results) {
      result.rank ??= null;
      result.finishTime ??= null;
    }
  }
  function ghostKey(track, driver, difficulty = 'picnic') {
    return readJSON(api.tm_ghost_key(catalog.tracks.findIndex(t => t.id === track),
      catalog.drivers.findIndex(d => d.id === driver), difficultyIndex(difficulty)));
  }
  function writeInput(record) {
    if (typeof record !== 'string' || record.length > 4 * 1024 * 1024) return false;
    const bytes = encoder.encode(record);
    const pointer = api.tm_input_buffer(bytes.length);
    if (!pointer) return false;
    new Uint8Array(api.memory.buffer, pointer, bytes.length).set(bytes);
    return true;
  }
  function validGhost(record, splitCount) {
    return writeInput(record) && api.tm_valid_ghost(splitCount) === 1;
  }
  function start({ track = 'breakfast', driver = 'lola', secondDriver, difficulty = 'picnic',
    mode = 'championship', seed, ghost, resume, bodyKit, paints, specialStageID } = {}) {
    const level = difficultyIndex(difficulty);
    seatPaints = paints;
    kit = ['raid','sprint'].includes(bodyKit) ? bodyKit : undefined;
    if (mode === 'special' && specialStageID != null) track = stages.get(specialStageID)?.trackID;
    if (resume != null) {
      if (!writeInput(resume) || !api.tm_resume?.()) throw new Error('Cette sauvegarde de coupe est invalide ou incompatible.');
      metaPhase = null;
      refreshMeta();
      return;
    }
    const trackIndex = catalog.tracks.findIndex(item => item.id === track);
    const driverIndex = catalog.drivers.findIndex(item => item.id === driver);
    const secondSlot = secondDriver == null ? 0 : catalog.drivers.findIndex(d => d.id === secondDriver) + 1;
    if (trackIndex < 0 || driverIndex < 0 || !modes.includes(mode) || (secondDriver != null && !secondSlot)) {
      throw new Error('Cette configuration de course est inconnue.');
    }
    if ((mode === 'sprint' && !secondSlot) || (secondSlot && (!supportsDuel(mode) || !api.tm_resume))) {
      throw new Error('Le duel est indisponible pour cette épreuve.');
    }
    if (mode === 'timeTrial' && ghost) writeInput(ghost);
    const raceSeed = seed ?? globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    if (!api.tm_start(trackIndex, driverIndex, level, modes.indexOf(mode), raceSeed, secondSlot)) {
      throw new Error('Impossible de préparer cette course.');
    }
    metaPhase = null;
    refreshMeta();
  }
  function step(dt, input = {}, aspect = 1.65, reduceMotion = false, demo = false) {
    const second = input.second;
    const ptr = api.tm_step(dt, input.steering || 0, +!!input.brake, +!!input.boost, aspect, +reduceMotion, +demo,
      second?.steering || 0, +!!second?.brake, +!!second?.boost);
    if (!ptr) throw new Error('La course n’a pas démarré.');
    let data = new Float64Array(api.memory.buffer, ptr, api.tm_frame_count());
    const phase = phases[data[0]];
    // The first car can finish while the AI is still racing. Fetch its authoritative
    // result once at the crossing, without waiting for the end of the grace period.
    const needsFinishRank = meta.racerIDs.some((id,i) => data[24 + i*19 + 13] && !meta.results.some(r => r.id === id));
    const needsObjectives = meta.mode === 'grandPrix' && data[2] >= nextStatusAt;
    if (metaPhase !== phase || meta.round !== data[3] || needsFinishRank || needsObjectives) {
      refreshMeta();
      metaPhase = phase;
      // Encoding metadata can grow Wasm memory and detach the preceding view.
      data = new Float64Array(api.memory.buffer, ptr, api.tm_frame_count());
      nextStatusAt = data[2] + .15;
    }
    const soundIndex = 24 + 27 * meta.racerIDs.length;
    const ghostAngles = soundIndex + 17 + 2 * meta.racerIDs.length;
    const racers = meta.racerIDs.map((id, i) => {
      const k = 24 + i * 19;
      const v = 24 + meta.racerIDs.length * 19 + i * 7;
      // A cached older module ends at the original 19-value racer rows.
      const rescueMark = v + 6 < data.length && Number.isFinite(data[v+3])
        ? {x:data[v+3], y:data[v+4], z:data[v+5], scale:data[v+6]} : null;
      const turboCode = data[24 + meta.racerIDs.length * 26 + i];
      const turboState = ['charging','ready','active','release','unavailable'][turboCode] ??
        (phase !== 'racing' || data[k+11] || data[k+12] || data[k+13] ? 'unavailable' : data[k+7] ? 'active' : data[k+6] > threshold ? 'ready' : 'charging');
      const driverID = meta.driverIDs?.[i] ?? id;
      const playerIndex = i === 0 || (i === 1 && meta.duel) ? i : null;
      const paint = seatPaints?.[playerIndex]?.[driverID];
      const tires = playerIndex == null ? null : {cutoff:data[soundIndex+i*2] ?? 400, volume:data[soundIndex+i*2+1] ?? 0};
      const events = i === 0 ? data[20] : playerIndex === 1 ? data[soundIndex+4] : 0;
      // Older modules have only the event flag. Never guess the amount.
      const driftGain = playerIndex == null ? 0 : (data[ghostAngles + 2 + playerIndex] ?? 0);
      const guideHeading = playerIndex == null ? null : data[soundIndex + 5 + playerIndex];
      // Modules predating contact effects omit both the lookup and these trailing values.
      const surface = playerIndex == null ? undefined : catalog.surfaces?.[data[soundIndex + 7 + playerIndex]];
      const plane = soundIndex + 17 + 2*i;
      const rear = soundIndex + 13 + 2*i;
      const rearLeftSurface = playerIndex == null ? undefined : tireSurface(catalog,data[rear]);
      const rearRightSurface = playerIndex == null ? undefined : tireSurface(catalog,data[rear+1]);
      // Older WASM ends after the surfaces. No explicit return cue there.
      const returningToGate = playerIndex != null && data[soundIndex + 9 + playerIndex] === 1;
      return { guideHeading, returningToGate, surface, rearLeftSurface, rearRightSurface,
        bodyKit:i===0 ? kit : undefined, turboState, boostStartCharge: threshold, id, driverID, playerIndex, tires, events, driftGain,
        name: drivers.get(driverID).name, paint, color: paint ? paintColors.get(paint) : drivers.get(driverID).color,
        x: data[k], y: data[k + 1], height: data[k + 2],
        heading: data[k + 3], speed: data[k + 4], drift: data[k + 5], boost: data[k + 6], boosting: !!data[k + 7],
        laps: data[k + 8], gates: data[k + 9], missedCheckpoint: !!data[k + 10], falling: !!data[k + 11],
        eliminated: !!data[k + 12], finished: !!data[k + 13], recovery: data[k + 14],
        driftChargeReady: !!data[k + 15], pitch: data[k + 16], progress: data[k + 17], jumpHeight: data[k + 18],
        contactPitch: data[plane], bank: data[plane+1],
        // Cached modules may omit the chassis or recharge bonus at the end of the frame.
        chassisLift: data[ghostAngles+4+2*i] ?? 0, chassisBank: data[ghostAngles+5+2*i] ?? data[plane+1],
        rechargeBonus: rechargeBonuses[data[ghostAngles + 4 + 2 * meta.racerIDs.length + i]],
        rescueScale: data[v] ?? 1, rescueLift: data[v+1] ?? 0, rescueRoll: data[v+2] ?? 0, rescueMark };
    });
    const player = racers[0];
    for (const car of racers) {
      const result = meta.results.find(r => r.id === car.id);
      // Match RacerState.place(in:) on ties, including two seats with the same driver.
      // A published result is final, even when a DNF has no rank.
      car.rank = result ? result.rank : 1;
      if (!result) {
        for (const other of racers) {
          if (other.finished || other.progress > car.progress ||
              (other.progress === car.progress && other.id < car.id)) car.rank++;
        }
      }
      car.nextGate = car.gates === data[22] ? 0 : car.gates + 1;
      car.lap = Math.min(car.laps + 1, data[23]);
    }
    return { ...meta, tires:player.tires, phase, countdown: Math.max(1, Math.ceil(data[1])), phaseTime: data[1], roundTime: data[2], racers,
      camera: { x: data[4] / 100, z: -data[5] / 100, y: data[6], height: data[7], eye: [data[8], data[9], data[10]],
        forward: [data[11], data[12], data[13]], fov: data[14],
        steeringWheelAngle: data[soundIndex + 11], speedNeedleAngle: data[soundIndex + 12] },
      checkpointDelta: Number.isFinite(data[15]) ? data[15] : null,
      ghost: Number.isFinite(data[16]) ? { x: data[16], y: data[17], heading: data[18], height: data[19],
        pitch: data[ghostAngles], bank: data[ghostAngles+1] } : null,
      events: data[20], totalCheckpoints: data[22], lap: player.lap,
      checkpoints: player.gates, nextGate: player.nextGate, rank: player.rank,
      missedCheckpoint: player.missedCheckpoint, driftChargeReady: player.driftChargeReady, boost: player.boost };
  }
  return { catalog, ghostKey, validGhost, start, step,
    validResume(raw) { return typeof raw==='string' && raw.length<=32768 && writeInput(raw) && api.tm_valid_resume?.()===1; },
    lastTrialJSON() { return readJSON(api.tm_last_trial?.()); },
    nextRound() { api.tm_next(); metaPhase = null; refreshMeta(); },
    ghostJSON() { return readJSON(api.tm_ghost()); } };
}
