const DURATION_MS = Number(process.env.DURATION_MS || 1500000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 200);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 15000);
const SHARD = Number((process.argv.includes('--shard') ? process.argv[process.argv.indexOf('--shard') + 1] : 0));
const HOSTS = ['https://bitfifinance.com', 'https://bitfi-web.onrender.com'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BIG = JSON.stringify({ d: 'A'.repeat(1047900) });
const TINY = '{"a":1}';
const UNVIS = ['/verify-email', '/reset-password', '/welcome', '/whitepaper', '/admin', '/onboarding', '/ref/test', '/r/test'];
const stats = { sent: 0, s200: 0, s404: 0, s301: 0, s429: 0, s5xx: 0, s4xx: 0, err: 0, to: 0, cache: {}, bodyTo: 0, bodySent: 0, tinySent: 0, tinyTo: 0, vis: {}, unvis: {}, visLat: [], postSignup: 0, postRoot: 0, postUniq: 0 };
const visSamples = []; const errSamples = []; const tinySamples = [];
let stop = false; const t0 = Date.now();
const rnd = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
function pickHost() { return Math.random() < 0.55 ? HOSTS[0] : HOSTS[1]; }
async function one() {
  const r = Math.random(); const host = pickHost();
  let url, method = 'GET', body; let vis = false, isBig = false, isTiny = false, unvisKey = null;
  if (r < 0.34) { url = 'https://bitfifinance.com/signup'; method = 'POST'; body = BIG; isBig = true; }
  else if (r < 0.50) { url = 'https://bitfifinance.com/'; method = 'POST'; body = BIG; isBig = true; }
  else if (r < 0.64) { url = host + (Math.random() < 0.6 ? '/signup' : '/'); method = 'POST'; body = BIG; isBig = true; }
  else if (r < 0.76) { url = host + '/__body_' + SHARD + '_' + rnd(); method = 'POST'; body = BIG; isBig = true; }
  else if (r < 0.88) {
    const q = Math.random();
    if (q < 0.6) url = 'https://bitfifinance.com/signup';
    else if (q < 0.8) url = 'https://bitfifinance.com/';
    else if (q < 0.9) url = host + (Math.random() < 0.6 ? '/signup' : '/');
    else url = host + '/__tiny_' + SHARD + '_' + rnd();
    method = 'POST'; body = TINY; isTiny = true;
  }
  else if (r < 0.93) {
    const p = UNVIS[Math.floor(Math.random() * UNVIS.length)];
    url = (Math.random() < 0.75 ? 'https://bitfifinance.com' : host) + p;
    vis = true; unvisKey = p;
  }
  else if (r < 0.955) { url = host + '/__cfb_' + SHARD + '_' + rnd(); }
  else if (r < 0.975) { url = host + '/__js_' + SHARD + '_' + rnd() + '.js'; }
  else if (r < 0.99) { url = 'https://bitfifinance.com' + (Math.random() < 0.5 ? '/signup' : (Math.random() < 0.5 ? '/' : '/login')); vis = true; }
  else if (r < 0.995) { url = 'https://www.bitfifinance.com/signup'; vis = true; }
  else { url = 'http://bitfifinance.com/signup'; vis = true; }
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const st = performance.now();
  try {
    const headers = { 'user-agent': UA, 'accept': vis ? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' : '*/*', 'accept-language': 'en-US,en;q=0.9' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(url, { method, headers, body, redirect: 'manual', signal: ac.signal });
    const dt = performance.now() - st; clearTimeout(tm);
    const cs = res.headers.get('cf-cache-status') || '-'; const mit = res.headers.get('cf-mitigated') || ''; const ray = res.headers.get('cf-ray') || '';
    try { await res.arrayBuffer(); } catch {}
    stats.sent++; stats.cache[cs] = (stats.cache[cs] || 0) + 1; if (isBig) stats.bodySent++; if (isTiny) stats.tinySent++;
    if (res.status === 200) stats.s200++; else if (res.status === 404) stats.s404++; else if (res.status === 301) stats.s301++; else if (res.status === 429) stats.s429++; else if (res.status >= 500) { stats.s5xx++; if (errSamples.length < 80) errSamples.push({ t: new Date().toISOString(), shard: SHARD, url, method, big: isBig, tiny: isTiny, status: res.status, cs, mit, ray, ms: Math.round(dt) }); } else stats.s4xx++;
    if (isTiny && tinySamples.length < 400 && (res.status !== 200 || dt > 2500)) tinySamples.push({ t: new Date().toISOString(), shard: SHARD, url, status: res.status, cs, mit, ray, ms: Math.round(dt) });
    if (isTiny) { if (res.status >= 500) { stats.tiny5xx = (stats.tiny5xx || 0) + 1; } }
    if (vis) { const k = url.replace('https://bitfifinance.com', '').replace('https://www.bitfifinance.com', 'www').replace('http://bitfifinance.com', 'http:'); stats.vis[k] = stats.vis[k] || { n: 0, ok: 0, s5xx: 0, s301: 0, s429: 0, exp: 0, miss: 0, maxMs: 0 }; const v = stats.vis[k]; v.n++; if (res.status === 200) v.ok++; if (res.status >= 500) v.s5xx++; if (res.status === 301) v.s301++; if (res.status === 429) v.s429++; if (cs === 'EXPIRED') v.exp++; if (cs === 'MISS') v.miss++; if (dt > v.maxMs) v.maxMs = Math.round(dt); stats.visLat.push(Math.round(dt)); if (visSamples.length < 500 && (res.status !== 200 || dt > 3000 || cs === 'EXPIRED' || cs === 'MISS')) visSamples.push({ t: new Date().toISOString(), shard: SHARD, path: k, status: res.status, cs, mit, ray, ms: Math.round(dt) }); if (unvisKey) { const u = stats.unvis[unvisKey] = stats.unvis[unvisKey] || { n: 0, ok: 0, s5xx: 0, s429: 0, exp: 0, miss: 0, maxMs: 0 }; u.n++; if (res.status === 200) u.ok++; if (res.status >= 500) u.s5xx++; if (res.status === 429) u.s429++; if (cs === 'EXPIRED') u.exp++; if (cs === 'MISS') u.miss++; if (dt > u.maxMs) u.maxMs = Math.round(dt); } }
  } catch (e) { clearTimeout(tm); stats.sent++; if (isBig) { stats.bodySent++; stats.bodyTo++; } if (isTiny) { stats.tinySent++; stats.tinyTo++; } if (e && (e.name === 'AbortError' || /abort|timeout/i.test(String(e)))) stats.to++; else stats.err++; }
}
async function worker() { while (!stop) await one(); }
async function main() {
  const iv = setInterval(() => {
    const lat = stats.visLat.slice(-500).sort((a, b) => a - b);
    console.log(JSON.stringify({ t: new Date().toISOString(), shard: SHARD, sec: Math.round((Date.now() - t0) / 1000), sent: stats.sent, s200: stats.s200, s404: stats.s404, s429: stats.s429, s5xx: stats.s5xx, s4xx: stats.s4xx, err: stats.err, to: stats.to, bodySent: stats.bodySent, bodyTo: stats.bodyTo, tinySent: stats.tinySent, tinyTo: stats.tinyTo, cache: stats.cache, vis: stats.vis, unvis: stats.unvis, visP50: lat[Math.floor(lat.length * 0.5)] || 0, visP95: lat[Math.floor(lat.length * 0.95)] || 0, rps: Math.round(stats.sent / ((Date.now() - t0) / 1000)) }));
    const e = errSamples.splice(0, errSamples.length); if (e.length) for (const x of e) console.log('ERR5XX ' + JSON.stringify(x));
    const v = visSamples.splice(0, 40); for (const x of v) console.log('VIS ' + JSON.stringify(x));
    const tn = tinySamples.splice(0, 20); for (const x of tn) console.log('TINY ' + JSON.stringify(x));
  }, 15000);
  setTimeout(() => { stop = true; }, DURATION_MS);
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  clearInterval(iv);
  console.log('FINAL ' + JSON.stringify(stats));
}
main();
