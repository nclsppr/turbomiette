// The relay sees a random lookup value and authenticated ciphertext. Neither
// the key nor any installation, player or ticket ID is sent with a transfer.
const lifetime = 900;
const respond = (data,status) => Response.json(data,{status,headers:{'cache-control':'no-store'}});

export function purgeTransfers(db,now) {
  return db.prepare('DELETE FROM profile_transfers WHERE expires<=?').bind(now);
}

export async function transfer(body,claim,db,now) {
  if (!body || typeof body.address !== 'string' || !/^[a-f0-9]{64}$/.test(body.address) ||
      Object.keys(body).length !== (claim ? 1 : 2)) return respond({error:'body'},400);
  const {address,payload} = body;
  if (claim) {
    // Deletion and retrieval must be one atomic operation, including when
    // two devices ask for the same transfer at the same time.
    const [,read] = await db.batch([purgeTransfers(db,now),db.prepare(
      'DELETE FROM profile_transfers WHERE address=? AND expires>? RETURNING payload'
    ).bind(address,now)]);
    const packet=read.results[0];
    return packet ? respond(packet,200) : respond({error:'expired'},410);
  }
  if (typeof payload !== 'string' || payload.length < 40 || payload.length > 88000 ||
      payload.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return respond({error:'body'},400);
  const [,write] = await db.batch([purgeTransfers(db,now),db.prepare(
    'INSERT INTO profile_transfers(address,payload,expires) SELECT ?,?,? '+
    'WHERE (SELECT COUNT(*) FROM profile_transfers)<2048 ON CONFLICT(address) DO NOTHING'
  ).bind(address,payload,now+lifetime*1000)]);
  return write.meta.changes ? respond({validFor:lifetime},201) : respond({error:'unavailable'},409);
}
