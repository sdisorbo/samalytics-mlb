// Changes filed in /admin, for the nightly cloud run.
//   node scripts/change-requests.mjs list
//   node scripts/change-requests.mjs done <id> "what was changed"
//   node scripts/change-requests.mjs blocked <id> "why / what is needed"
// Needs UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.

const fail = (msg) => { console.error(msg); process.exit(1); };

const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = process.env;
if (!url || !token) fail('Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN');

const KEY = 'admin:changes';

async function redisGet() {
  const r = await fetch(`${url}/get/${encodeURIComponent(KEY)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) fail(`Redis GET failed: ${r.status} ${await r.text()}`);
  const { result } = await r.json();
  return result ? JSON.parse(result) : [];
}

async function redisSet(changes) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(['SET', KEY, JSON.stringify(changes)]),
  });
  if (!r.ok) fail(`Redis SET failed: ${r.status} ${await r.text()}`);
}

const [cmd, id, note] = process.argv.slice(2);

if (cmd === 'list') {
  const all = await redisGet();
  const open = all.filter(c => c.status === 'open');
  if (!open.length) { console.log('No open changes.'); process.exit(0); }
  console.log(JSON.stringify(open, null, 2));
} else if ((cmd === 'done' || cmd === 'blocked') && id && note) {
  const all = await redisGet();
  const idx = all.findIndex(c => c.id === Number(id));
  if (idx === -1) fail(`Change #${id} not found`);
  all[idx] = { ...all[idx], status: cmd, note };
  await redisSet(all);
  console.log(`${id} -> ${cmd}`);
} else {
  fail('Usage: list | done <id> "note" | blocked <id> "note"');
}
