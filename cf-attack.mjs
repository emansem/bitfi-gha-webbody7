const DURATION_MS = Number(process.env.DURATION_MS || 1500000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 300);
const CONC_BY_SHARD = (process.env.CONC_BY_SHARD || '').split(',').map((x) => Number(x.trim()));
const CONC_AFTER = Number(process.env.CONC_AFTER || CONCURRENCY);
const RAMP_AFTER_MS = Number(process.env.RAMP_AFTER_MS || 0);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 10000);
const SHARD = Number((process.argv.includes('--shard') ? process.argv[process.argv.indexOf('--shard') + 1] : 0));
const INITIAL_CONC = Number.isFinite(CONC_BY_SHARD[SHARD]) && CONC_BY_SHARD[SHARD] > 0 ? CONC_BY_SHARD[SHARD] : CONCURRENCY;
const FF = 'https://bitfifinance.com';
const RND = 'https://bitfi-web.onrender.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BROWSER = {
  'user-agent': UA,
  'accept-language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'upgrade-insecure-requests': '1',
};
const HTML_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8';
const BIG = JSON.stringify({ d: 'A'.repeat(1047900) });
const TINY = '{"a":1}';
const ROOT_PATHS = ['/signup', '/', '/login'];
const WPATHS = ['/signup', '/'];
const UNVIS = ['/verify-email', '/reset-password', '/welcome', '/whitepaper', '/admin', '/onboarding', '/ref/test', '/r/test'];
const POSTPATHS = ['/signup', '/', '/login', '/verify-email'];

const stats = {
  sent: 0, s200: 0, s301: 0, s404: 0, s429: 0, s5xx: 0, s4xx: 0, to: 0, err: 0,
  cache: {}, kinds: {
    origin: { n: 0, ok: 0, s429: 0, s5xx: 0, to: 0, miss: 0 },
    unvis: { n: 0, ok: 0, s429: 0, s5xx: 0, to: 0, miss: 0 },
    tiny: { n: 0, ok: 0, s429: 0, s5xx: 0, to: 0, miss: 0 },
    www: { n: 0, ok: 0, s429: 0, s5xx: 0, to: 0, miss: 0 },
    big: { n: 0, ok: 0, s429: 0, s5xx: 0, to: 0, miss: 0 },
  },
  vis: {},
};
let wlat = { origin: [], unvis: [], tiny: [], www: [] };
const errSamples = []; const toSamples = []; const visSamples = [];
let prevSnap = null;
let stop = false; const t0 = Date.now();
let concNow = INITIAL_CONC;
const rnd = () => Math.random().toString(36).slice(2, 8) + Math.floor(Math.random() * 1e9).toString(36);
const rpick = (a) => a[Math.floor(Math.random() * a.length)];
const originHdr = () => 'https://o' + rnd() + '.example';

function snap() {
  return { sent: stats.sent, s200: stats.s200, s301: stats.s301, s404: stats.s404, s429: stats.s429, s5xx: stats.s5xx, s4xx: stats.s4xx, to: stats.to, err: stats.err, cache: { ...stats.cache }, kinds: JSON.parse(JSON.stringify(stats.kinds)) };
}

async function one() {
  const r = Math.random();
  let url, method = 'GET', body, kind, origin, accept, pathKey;
  if (r < 0.55) {
    kind = 'origin';
    const host = Math.random() < 0.6 ? FF : RND;
    url = host + rpick(ROOT_PATHS);
    origin = originHdr();
    accept = HTML_ACCEPT;
  } else if (r < 0.70) {
    kind = 'unvis';
    const host = Math.random() < 0.6 ? FF : RND;
    const base = rpick(UNVIS);
    url = host + (Math.random() < 0.6 ? base : base + '/u' + rnd());
    origin = originHdr();
    accept = HTML_ACCEPT;
    pathKey = (host === FF ? '' : 'r:') + base;
  } else if (r < 0.85) {
    kind = 'tiny'; method = 'POST'; body = TINY;
    const host = Math.random() < 0.6 ? FF : RND;
    url = host + rpick(POSTPATHS);
    origin = originHdr();
    accept = '*/*';
  } else if (r < 0.95) {
    kind = 'www';
    const q = Math.random();
    if (q < 0.35) url = 'https://www.bitfifinance.com/signup';
    else if (q < 0.55) url = 'https://www.bitfifinance.com/';
    else if (q < 0.80) url = 'http://bitfifinance.com/signup';
    else url = 'http://www.bitfifinance.com/signup';
    origin = originHdr();
    accept = HTML_ACCEPT;
  } else {
    kind = 'big'; method = 'POST'; body = BIG;
    const host = Math.random() < 0.5 ? FF : RND;
    url = host + '/signup';
    origin = originHdr();
    accept = '*/*';
  }
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const st = performance.now();
  try {
    const headers = { ...BROWSER, 'accept': accept, 'origin': origin, 'referer': 'https://bitfifinance.com/' };
    if (method === 'GET') { headers['sec-fetch-mode'] = 'navigate'; headers['sec-fetch-dest'] = 'document'; headers['sec-fetch-site'] = 'cross-site'; }
    else { headers['sec-fetch-mode'] = 'cors'; headers['sec-fetch-dest'] = 'empty'; headers['sec-fetch-site'] = 'cross-site'; headers['content-type'] = 'application/json'; }
    if (kind === 'www' && url.startsWith('http://')) { delete headers['upgrade-insecure-requests']; }
    const res = await fetch(url, { method, headers, body, redirect: 'manual', signal: ac.signal });
    const dt = performance.now() - st; clearTimeout(tm);
    const cs = res.headers.get('cf-cache-status') || '-'; const mit = res.headers.get('cf-mitigated') || ''; const ray = res.headers.get('cf-ray') || '';
    try { await res.arrayBuffer(); } catch {}
    stats.sent++; stats.cache[cs] = (stats.cache[cs] || 0) + 1;
    const k = stats.kinds[kind]; k.n++;
    if (res.status >= 200 && res.status < 300) { stats.s200++; k.ok++; }
    else if (res.status === 301) stats.s301++;
    else if (res.status === 404) stats.s404++;
    else if (res.status === 429) { stats.s429++; k.s429++; }
    else if (res.status >= 500) {
      stats.s5xx++; k.s5xx++;
      if (errSamples.length < 400) errSamples.push({ t: new Date().toISOString(), shard: SHARD, kind, url, method, status: res.status, cs, mit, ray, ms: Math.round(dt) });
    } else stats.s4xx++;
    if (cs === 'MISS') k.miss++;
    if (wlat[kind]) wlat[kind].push(Math.round(dt));
    if (kind === 'unvis') {
      const v = stats.vis[pathKey] = stats.vis[pathKey] || { n: 0, ok: 0, s5xx: 0, s429: 0, exp: 0, miss: 0, maxMs: 0 };
      v.n++; if (res.status === 200) v.ok++; if (res.status >= 500) v.s5xx++; if (res.status === 429) v.s429++;
      if (cs === 'EXPIRED') v.exp++; if (cs === 'MISS') v.miss++; if (dt > v.maxMs) v.maxMs = Math.round(dt);
      if (visSamples.length < 200 && (res.status >= 500 || (res.status !== 200 && res.status !== 429) || dt > 3000 || cs === 'EXPIRED')) visSamples.push({ t: new Date().toISOString(), shard: SHARD, path: pathKey, status: res.status, cs, mit, ray, ms: Math.round(dt) });
    }
  } catch (e) {
    clearTimeout(tm);
    stats.sent++; stats.to++;
    const k = stats.kinds[kind]; k.n++; k.to++;
    if (toSamples.length < 200) toSamples.push({ t: new Date().toISOString(), shard: SHARD, kind, url, method, err: String(e && e.name || e).slice(0, 60), ms: Math.round(performance.now() - st) });
  }
}

async function worker() { while (!stop) await one(); }

function pct(a, p) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; }

async function main() {
  console.log('CONFIG ' + JSON.stringify({ t: new Date().toISOString(), shard: SHARD, durationMs: DURATION_MS, timeoutMs: TIMEOUT_MS, initialConc: INITIAL_CONC, concAfter: CONC_AFTER, rampAfterMs: RAMP_AFTER_MS }));
  let lastHb = Date.now();
  let ramped = RAMP_AFTER_MS <= 0 || CONC_AFTER <= INITIAL_CONC;
  const iv = setInterval(() => {
    const now = Date.now(); const sec = (now - t0) / 1000; const hbDur = (now - lastHb) / 1000;
    const cur = snap();
    let win = null;
    if (prevSnap) {
      const ds = cur.sent - prevSnap.sent;
      const cacheD = {}; for (const k of Object.keys(cur.cache)) cacheD[k] = (cur.cache[k] || 0) - (prevSnap.cache[k] || 0);
      const kD = {}; for (const k of Object.keys(cur.kinds)) { kD[k] = cur.kinds[k].n - prevSnap.kinds[k].n; }
      const rate = (d) => (ds > 0 ? +(100 * d / ds).toFixed(1) : 0);
      win = {
        durS: +hbDur.toFixed(1), sent: ds, rps: +(ds / hbDur).toFixed(1),
        s200: cur.s200 - prevSnap.s200, s301: cur.s301 - prevSnap.s301, s404: cur.s404 - prevSnap.s404,
        s429: cur.s429 - prevSnap.s429, p429: rate(cur.s429 - prevSnap.s429),
        s5xx: cur.s5xx - prevSnap.s5xx, to: cur.to - prevSnap.to, err: cur.err - prevSnap.err,
        miss: cacheD.MISS || 0, missPerS: +((cacheD.MISS || 0) / hbDur).toFixed(1), cache: cacheD,
        kinds: kD,
        p50: { origin: pct(wlat.origin, 0.5), unvis: pct(wlat.unvis, 0.5), tiny: pct(wlat.tiny, 0.5), www: pct(wlat.www, 0.5) },
        p95: { origin: pct(wlat.origin, 0.95), unvis: pct(wlat.unvis, 0.95), tiny: pct(wlat.tiny, 0.95), www: pct(wlat.www, 0.95) },
        latMax: { origin: wlat.origin.length ? Math.max(...wlat.origin) : 0, unvis: wlat.unvis.length ? Math.max(...wlat.unvis) : 0, tiny: wlat.tiny.length ? Math.max(...wlat.tiny) : 0, www: wlat.www.length ? Math.max(...wlat.www) : 0 },
      };
    }
    wlat = { origin: [], unvis: [], tiny: [], www: [] };
    prevSnap = cur; lastHb = now;
    console.log('HB ' + JSON.stringify({ t: new Date().toISOString(), shard: SHARD, sec: Math.round(sec), conc: concNow, sent: stats.sent, rpsCum: +(stats.sent / sec).toFixed(1), win, vis: stats.vis }));
    const e = errSamples.splice(0, errSamples.length); for (const x of e) console.log('ERR5XX ' + JSON.stringify(x));
    const tn = toSamples.splice(0, toSamples.length); for (const x of tn) console.log('TO ' + JSON.stringify(x));
    const v = visSamples.splice(0, 40); for (const x of v) console.log('VIS ' + JSON.stringify(x));
    if (!ramped && now - t0 >= RAMP_AFTER_MS) {
      ramped = true;
      console.log('PHASE ' + JSON.stringify({ t: new Date().toISOString(), shard: SHARD, event: 'ramp', from: concNow, to: CONC_AFTER }));
      const extra = CONC_AFTER - concNow;
      concNow = CONC_AFTER;
      for (let i = 0; i < extra; i++) { Promise.resolve().then(() => worker()); }
    }
  }, 10000);
  setTimeout(() => { stop = true; }, DURATION_MS);
  const workers = Array.from({ length: INITIAL_CONC }, () => worker());
  if (RAMP_AFTER_MS <= 0 && CONC_AFTER > INITIAL_CONC) { concNow = CONC_AFTER; for (let i = 0; i < CONC_AFTER - INITIAL_CONC; i++) workers.push(worker()); }
  await Promise.all(workers);
  clearInterval(iv);
  console.log('FINAL ' + JSON.stringify({ t: new Date().toISOString(), shard: SHARD, sec: Math.round((Date.now() - t0) / 1000), initialConc: INITIAL_CONC, concAfter: CONC_AFTER, ...stats }));
}
main();
