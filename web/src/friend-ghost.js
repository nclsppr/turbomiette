import {rulesFor} from './online-records.js';

// A .tmghost is a single Swift RaceGhost, never a record database or a profile.
// Validate before presenting an imported file, then have the engine validate
// the canonical payload again when starting. Unknown fields never propagate.
export const maxGhostSize = 2 * 1024 * 1024;
export function parseFriendGhost(raw, catalog) {
  if (typeof raw !== 'string' || raw.length > maxGhostSize) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  const exact = (obj,keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(k=>Object.hasOwn(obj,k));
  if (!exact(data,['key','finishTime','frames','splits']) || typeof data.key !== 'string') return null;
  const {key,finishTime,frames,splits} = data;
  const match = /^turbo-miette\.ghost\.v(\d+)\.([a-z0-9-]+)\.([a-z0-9-]+)\.(picnic|spicy)$/.exec(key);
  if (!match) return null;
  const [,version,track,driver,difficulty] = match;
  if (version !== String(rulesFor(track)) || !catalog.tracks.some(c=>c.id === track) ||
      !catalog.drivers.some(d=>d.id === driver) || !Array.isArray(frames) ||
      frames.length < 2 || frames.length > 8192 || frames[0]?.time !== 0 ||
      !Number.isFinite(finishTime) || finishTime <= 0 || finishTime > 86400 ||
      frames.at(-1)?.time !== finishTime || !Array.isArray(splits) || splits.length !== 12 ||
      splits.at(-1) !== finishTime || !splits.every((t,i)=>Number.isFinite(t) && t > (splits[i-1] ?? 0))) return null;
  const bounded = n => Number.isFinite(n) && Math.abs(n) <= 100000;
  let previous = -1, visible = false;
  for (const frame of frames) {
    if (!exact(frame,frame?.pose === undefined ? ['time','recovery'] : ['time','recovery','pose']) ||
        !Number.isFinite(frame.time) || frame.time <= previous ||
        !Number.isSafeInteger(frame.recovery) || frame.recovery < 0 || frame.recovery > 1e6) return null;
    previous = frame.time;
    const pose = frame.pose;
    if (pose == null) continue;
    if (!exact(pose,['position','heading','jumpHeight']) || !exact(pose.position,['x','y']) ||
        ![pose.position.x,pose.position.y,pose.heading].every(bounded) ||
        !Number.isFinite(pose.jumpHeight) || pose.jumpHeight < 0 || pose.jumpHeight > 1) return null;
    visible = true;
  }
  return visible ? {key,track,driver,difficulty,ms:Math.round(finishTime*1000),raw:JSON.stringify(data)} : null;
}
