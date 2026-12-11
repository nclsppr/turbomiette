import { WASI, Fd } from '@bjorn3/browser_wasi_shim';

const phases = ['countdown', 'racing', 'finishing', 'roundOver', 'finished'];
const decoder = new TextDecoder();
const encoder = new TextEncoder();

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
  const modes = catalog.modes;
  const drivers = new Map(catalog.drivers.map(driver => [driver.id, driver]));
  let meta, metaPhase;
  function refreshMeta() {
    meta = JSON.parse(readJSON(api.tm_meta()));
    for (const result of meta.results) {
      result.rank ??= null;
      result.finishTime ??= null;
    }
  }
  function ghostKey(track, driver, difficulty) {
    return readJSON(api.tm_ghost_key(catalog.tracks.findIndex(t => t.id === track),
      catalog.drivers.findIndex(d => d.id === driver), difficulty === 'picnic' ? 0 : 1));
  }
  function writeGhost(record) {
    if (typeof record !== 'string' || record.length > 4 * 1024 * 1024) return false;
    const bytes = encoder.encode(record);
    const pointer = api.tm_input_buffer(bytes.length);
    if (!pointer) return false;
    new Uint8Array(api.memory.buffer, pointer, bytes.length).set(bytes);
    return true;
  }
  function validGhost(record, splitCount) {
    return writeGhost(record) && api.tm_valid_ghost(splitCount) === 1;
  }
  function start({ track = 'breakfast', driver = 'lola', difficulty = 'picnic', mode = 'championship', seed, ghost } = {}) {
    const trackIndex = catalog.tracks.findIndex(item => item.id === track);
    const driverIndex = catalog.drivers.findIndex(item => item.id === driver);
    if (trackIndex < 0 || driverIndex < 0 || !modes.includes(mode)) throw new Error('Cette configuration de course est inconnue.');
    if (ghost) writeGhost(ghost);
    const raceSeed = seed ?? globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    if (!api.tm_start(trackIndex, driverIndex, difficulty === 'picnic' ? 0 : 1, modes.indexOf(mode), raceSeed)) {
      throw new Error('Impossible de préparer cette course.');
    }
    metaPhase = null;
    refreshMeta();
  }
  function step(dt, input = {}, aspect = 1.65, reduceMotion = false, demo = false) {
    const ptr = api.tm_step(dt, input.steering || 0, +!!input.brake, +!!input.boost, aspect, +reduceMotion, +demo);
    if (!ptr) throw new Error('La course n’a pas démarré.');
    let data = new Float64Array(api.memory.buffer, ptr, api.tm_frame_count());
    const phase = phases[data[0]];
    // The first car can finish while the AI is still racing. Fetch its authoritative
    // result once at the crossing, without waiting for the end of the grace period.
    const needsFinishRank = data[24 + 13] && !meta.results.some(r => r.id === meta.racerIDs[0]);
    if (metaPhase !== phase || meta.round !== data[3] || needsFinishRank) {
      refreshMeta();
      metaPhase = phase;
      // Encoding metadata can grow Wasm memory and detach the preceding view.
      data = new Float64Array(api.memory.buffer, ptr, api.tm_frame_count());
    }
    const racers = meta.racerIDs.map((id, i) => {
      const k = 24 + i * 19;
      const v = 24 + meta.racerIDs.length * 19 + i * 7;
      // A cached older module ends at the original 19-value racer rows.
      const rescueMark = v + 6 < data.length && Number.isFinite(data[v+3])
        ? {x:data[v+3], y:data[v+4], z:data[v+5], scale:data[v+6]} : null;
      const turboCode = data[24 + meta.racerIDs.length * 26 + i];
      const turboState = ['charging','ready','active','release','unavailable'][turboCode] ??
        (phase !== 'racing' || data[k+11] || data[k+12] || data[k+13] ? 'unavailable' : data[k+7] ? 'active' : data[k+6] > threshold ? 'ready' : 'charging');
      return { turboState, boostStartCharge: threshold, id, name: drivers.get(id).name, color: drivers.get(id).color, x: data[k], y: data[k + 1], height: data[k + 2],
        heading: data[k + 3], speed: data[k + 4], drift: data[k + 5], boost: data[k + 6], boosting: !!data[k + 7],
        laps: data[k + 8], gates: data[k + 9], missedCheckpoint: !!data[k + 10], falling: !!data[k + 11],
        eliminated: !!data[k + 12], finished: !!data[k + 13], recovery: data[k + 14],
        driftChargeReady: !!data[k + 15], pitch: data[k + 16], progress: data[k + 17], jumpHeight: data[k + 18],
        rescueScale: data[v] ?? 1, rescueLift: data[v+1] ?? 0, rescueRoll: data[v+2] ?? 0, rescueMark };
    });
    const player = racers[0];
    const soundIndex = 24 + 27 * racers.length;
    const tires = {cutoff: data[soundIndex] ?? 400, volume: data[soundIndex + 1] ?? 0};
    const currentRank = meta.results.find(r => r.id === player.id)?.rank ??
      1 + racers.slice(1).filter(r => r.finished || r.progress > player.progress).length;
    return { ...meta, tires, phase, countdown: Math.max(1, Math.ceil(data[1])), roundTime: data[2], racers,
      camera: { x: data[4] / 100, z: -data[5] / 100, y: data[6], height: data[7], eye: [data[8], data[9], data[10]],
        forward: [data[11], data[12], data[13]], fov: data[14] },
      checkpointDelta: Number.isFinite(data[15]) ? data[15] : null,
      ghost: Number.isFinite(data[16]) ? { x: data[16], y: data[17], heading: data[18], height: data[19] } : null,
      events: data[20], totalCheckpoints: data[22], lap: Math.min(player.laps + 1, data[23]),
      checkpoints: player.gates, nextGate: player.gates === data[22] ? 0 : player.gates + 1, rank: currentRank,
      missedCheckpoint: player.missedCheckpoint, driftChargeReady: player.driftChargeReady, boost: player.boost };
  }
  return { catalog, ghostKey, validGhost, start, step, nextRound() { api.tm_next(); metaPhase = null; refreshMeta(); },
    ghostJSON() { return readJSON(api.tm_ghost()); } };
}
