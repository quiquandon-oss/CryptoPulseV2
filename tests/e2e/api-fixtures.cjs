// Worker API fixtures for browser smokes (2026-11-22, D1 free-tier alert): in CI the page never calls the production
// Workers (PulseWorker V2 and V1), so a test run reads no production D1 rows.
//   SMOKE_API=fixtures (default) : every Worker request is answered from the recorded file; an unrecorded request gets
//                                  a 503 {ok:false} and is listed in `missing` (the page must handle it, as in an outage).
//   SMOKE_API=record             : requests go to production once and the answers are written to the file.
//   SMOKE_API=live               : no interception (manual checks against production).
const fs = require('fs');
const zlib = require('zlib');
const WORKER = /^https:\/\/(pulseworker-v2(?:-staging)?|sentiment-ff75)\.quiquandon\.workers\.dev\//;
const VOLATILE = new Set(['_', 't', 'ts', 'nocache', 'cb']);

function keyOf(u) {
  const x = new URL(u);
  const params = [...x.searchParams.entries()].filter(([k]) => !VOLATILE.has(k)).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1));
  return x.host + x.pathname + (params.length ? '?' + new URLSearchParams(params).toString() : '');
}

async function attachApiFixtures(ctx, file) {
  const mode = process.env.SMOKE_API || 'fixtures';
  const state = { mode, missing: [], served: 0, recorded: {} };
  if (mode === 'live') return state;
  const data = mode === 'record' ? {} : JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  await ctx.route(WORKER, async (route) => {
    const req = route.request();
    const key = req.method() + ' ' + keyOf(req.url());
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (mode === 'record') {
      try {
        const res = await route.fetch();
        const body = await res.text();
        if (req.method() === 'GET') state.recorded[key] = { status: res.status(), ct: res.headers()['content-type'] || 'application/json', body };
        return route.fulfill({ status: res.status(), headers: { ...cors, 'content-type': res.headers()['content-type'] || 'application/json' }, body });
      } catch (e) { return route.abort(); }
    }
    const hit = data[key];
    if (hit) { state.served++; return route.fulfill({ status: hit.status, headers: { ...cors, 'content-type': hit.ct }, body: hit.body }); }
    state.missing.push(key);
    return route.fulfill({ status: 503, headers: cors, body: JSON.stringify({ ok: false, error: 'not in the CI fixture' }) });
  });
  return state;
}

function saveApiFixtures(states, file) {
  const merged = {};
  for (const s of states) Object.assign(merged, s.recorded);
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(merged), { level: 9 }));
  return Object.keys(merged).length;
}

module.exports = { attachApiFixtures, saveApiFixtures, keyOf };
