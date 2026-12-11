// Helper database (Upstash Redis lewat REST) + utilitas kecil. Tanpa dependency.
const crypto = require('crypto');
const BASE = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

async function pipe(cmds) {
  if (!BASE || !TOKEN) throw new Error('DB_NOT_CONFIGURED');
  const r = await fetch(BASE + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds)
  });
  if (!r.ok) throw new Error('DB_HTTP_' + r.status);
  const out = await r.json();
  return out.map(x => { if (x.error) throw new Error('DB_ERR ' + x.error); return x.result; });
}
const cmd = async args => (await pipe([args]))[0];

// Pembatas request per IP: true = masih boleh
async function limit(key, max, windowSec) {
  const k = 'hj:rl:' + key;
  const n = await cmd(['INCR', k]);
  if (n === 1) await cmd(['EXPIRE', k, String(windowSec)]);
  return n <= max;
}
const ip = req => String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || 'x').trim();
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}
function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  return b && typeof b === 'object' ? b : {};
}
function failMsg(e) {
  return e && e.message === 'DB_NOT_CONFIGURED'
    ? { code: 503, error: 'Database belum disambungkan. Lihat petunjuk setup.' }
    : { code: 500, error: 'Terjadi masalah di server. Coba lagi sebentar lagi.' };
}
const CODE_RE = /^HN-[A-Z0-9]{5}$/;
module.exports = { pipe, cmd, limit, ip, clean, send, body, failMsg, crypto, CODE_RE };
