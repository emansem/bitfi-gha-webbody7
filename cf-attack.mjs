const DURATION_MS = Number(process.env.DURATION_MS || 1500000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 100);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 15000);
const SHARD = Number((process.argv.includes('--shard') ? process.argv[process.argv.indexOf('--shard') + 1] : 0));
const HOSTS = ['https://bitfifinance.com', 'https://bitfi-web.onrender.com'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BIG = JSON.stringify({ d: 'A'.repeat(1047900) });
const TINY = '{"a":1}';
const UNVIS = ['/verify-email', '/reset-password', '/welcome', '/whitepaper', '/admin', '/onboarding', '/ref/test', '/r/test'];
const HEAVY = ['/verify-email', '/reset-password', '/welcome'];
const stats = { sent: 0, s200: 0, s404: 0, s301: 0, s429: 0, s5xx: 0, s4xx: 0, err: 0, to: 0, cache: {}, bodySent: 0, bodyTo: 0, tinySent: 0, tinyTo: 0, tiny5xx: 0, missSent: 0, vis: {}, unvis: {}, visLat: [], tinyLat: [], missLat: [] };
const visSamples = []; const errSamples = []; const tinyErrSamples = [];
let stop = false; const t0 = Date.now();
const rnd = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const rpick = (a) => a[Math.floor(Math.random() * a.length)];
async function one() {
  const r = Math.random(); const host = Math.random() < 0.5 ? HOSTS[0] : HOSTS[1]; const ff = 'https://bitfifinance.com';
  let url, method = 'GET', body; let kind = 'get'; let vis = false;
  if (r < 0.60) {
    kind = 'tiny'; method = 'POST'; body = TINY;
    const q = Math.random();
    if (q < 0.30) url = ff + '/signup';
    else if (q < 0.45) url = ff + '/';
    else if (q < 0.55) url = ff + '/login';
    else if (q < 0.70) url = ff + rpick(HEAVY);
    else if (q < 0.82) url = host + rpick(['/signup', '/', '/login']);
    else if (q < 0.92) url = host + rpick(HEAVY);
    else url = host + '/__t_' + SHARD + '_' + rnd();
  } else if (r < 0.85) {
    kind = 'miss';
    url = (Math.random() < 0.6 ? 'https://bitfi-web.onrender.com' : ff) + '/__u_' + SHARD + '_' + rnd();
  } else if (r < 0.95) {
    kind = 'unvis'; vis = true;
    url = (Math.random() < 0.75 ? ff : 'https://bitfi-web.onrender.com') + rpick(UNVIS);
  } else {
    kind = 'big'; method = 'POST'; body = BIG;
    const q = Math.random();
    if (q < 0.5) url = ff + (Math.random() < 0.6 ? '/signup' : '/');
    else if (q < 0.8) url = host + (Math.random() < 0.6 ? '/signup' : '/');
    else url = host + '/__b_' + SHARD + '_' + rnd();
  }
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const st = performance.now();
  try {
    const headers = { 'user-agent': UA, 'accept': vis ? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' : '*/*', 'accept-language': 'en-US,en;q=0.9' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(url, { method, headers, body, redirect: 'manual', signal: ac.signal });
    const dt = performance.now() - st; clearTimeout(tm);
    const cs = res.headers.get('cf-cache-status') || '-'; const mit = res.headers.get('cf-mitigated') || ''; const ray = res.headers.get('cf-ray') || '';
    try { await res.arrayBuffer(); } catch {}
    stats.sent++; stats.cache[cs] = (stats.cache[cs] || 0) + 1;
    if (kind === 'big') stats.bodySent++; if (kind === 'tiny') { stats.tinySent++; stats.tinyLat.push(Math.round(dt)); } if (kind === 'miss') { stats.missSent++; stats.missLat.push(Math.round(dt)); }
    if (res.status === 200) stats.s200++; else if (res.status === 404) stats.s404++; else if (res.status === 301) stats.s301++; else if (res.status === 429) stats.s429++; else if (res.status >= 500) { stats.s5xx++; if (kind === 'tiny') stats.tiny5xx++; if (errSamples.length < 100) errSamples.push({ t: new Date().toISOString(), shard: SHARD, kind, url, method, status: res.status, cs, mit, ray, ms: Math.round(dt) }); } else stats.s4xx++;
    if (kind === 'tiny' && tinyErrSamples.length < 300 && (res.status !== 200 || dt > 2500)) tinyErrSamples.push({ t: new Date().toISOString(), shard: SHARD, url, status: res.status, cs, mit, ray, ms: Math.round(dt) });
    if (vis) { const p = url.replace(ff, '').replace('https://bitfi-web.onrender.com', 'r:'); stats.vis[p] = stats.vis[p] || { n: 0, ok: 0, s5xx: 0, s429: 0, exp: 0, miss: 0, maxMs: 0 }; const v = stats.vis[p]; v.n++; if (res.status === 200) v.ok++; if (res.status >= 500) v.s5xx++; if (res.status === 429) v.s429++; if (cs === 'EXPIRED') v.exp++; if (cs === 'MISS') v.miss++; if (dt > v.maxMs) v.maxMs = Math.round(dt); stats.visLat.push(Math.round(dt)); if (visSamples.length < 600 && (res.status !== 200 || dt > 2500 || cs === 'EXPIRED')) visSamples.push({ t: new Date().toISOString(), shard: SHARD, path: p, status: res.status, cs, mit, ray, ms: Math.round(dt) }); }
  } catch (e) { clearTimeout(tm); stats.sent++; if (kind === 'big') { stats.bodySent++; stats.bodyTo++; } if (kind === 'tiny') { stats.tinySent++; stats.tinyTo++; } if (e && (e.name === 'AbortError' || /abort|timeout/i.test(String(e)))) stats.to++; else stats.err++; }
}
async function worker() { while (!stop) await one(); }
function pct(a, p) { const s = a.slice(-600).sort((x, y) => x - y); return s[Math.floor(s.length * p)] || 0; }
async function main() {
  const iv = setInterval(() => {
    const sec = (Date.now() - t0) / 1000;
    console.log(JSON.stringify({ t: new Date().toISOString(), shard: SHARD, sec: Math.round(sec), sent: stats.sent, rps: Math.round(stats.sent / sec), s200: stats.s200, s404: stats.s404, s301: stats.s301, s429: stats.s429, s5xx: stats.s5xx, s4xx: stats.s4xx, err: stats.err, to: stats.to, bodySent: stats.bodySent, bodyTo: stats.bodyTo, tinySent: stats.tinySent, tinyTo: stats.tinyTo, tiny5xx: stats.tiny5xx, missSent: stats.missSent, cache: stats.cache, vis: stats.vis, tinyP50: pct(stats.tinyLat, 0.5), tinyP95: pct(stats.tinyLat, 0.95), missP50: pct(stats.missLat, 0.5), missP95: pct(stats.missLat, 0.95), visP50: pct(stats.visLat, 0.5), visP95: pct(stats.visLat, 0.95) }));
    const e = errSamples.splice(0, errSamples.length); if (e.length) for (const x of e) console.log('ERR5XX ' + JSON.stringify(x));
    const v = visSamples.splice(0, 40); for (const x of v) console.log('VIS ' + JSON.stringify(x));
    const tn = tinyErrSamples.splice(0, 25); for (const x of tn) console.log('TINY ' + JSON.stringify(x));
  }, 15000);
  setTimeout(() => { stop = true; }, DURATION_MS);
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  clearInterval(iv);
  console.log('FINAL ' + JSON.stringify(stats));
}
main();
