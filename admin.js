// POST /api/admin : panel admin (list / update / delete). Butuh header Authorization: Bearer <ADMIN_PASSWORD>
const { cmd, pipe, limit, ip, clean, send, body, failMsg, crypto, CODE_RE } = require('../lib/db');
const sha = s => crypto.createHash('sha256').update(String(s)).digest();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method tidak didukung.' });
  try {
    const pw = process.env.ADMIN_PASSWORD;
    if (!pw) return send(res, 503, { error: 'ADMIN_PASSWORD belum diatur di Vercel.' });
    const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!crypto.timingSafeEqual(sha(given), sha(pw))) {
      const ok = await limit('admfail:' + ip(req), 8, 600);
      return send(res, ok ? 401 : 429, { error: ok ? 'Password salah.' : 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.' });
    }
    const b = body(req);
    if (b.action === 'list') {
      const codes = await cmd(['LRANGE', 'hj:orders', '0', '299']);
      if (!codes.length) return send(res, 200, { orders: [] });
      const rows = await cmd(['MGET', ...codes.map(c => 'hj:order:' + c)]);
      return send(res, 200, { orders: rows.filter(Boolean).map(r => JSON.parse(r)) });
    }
    const code = String(b.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return send(res, 400, { error: 'Kode tidak valid.' });
    if (b.action === 'update') {
      const raw = await cmd(['GET', 'hj:order:' + code]);
      if (!raw) return send(res, 404, { error: 'Order tidak ditemukan.' });
      const o = JSON.parse(raw);
      const st = parseInt(b.stage, 10);
      if (st >= 0 && st <= 2) o.stage = st;
      if (b.now !== undefined) o.now = clean(b.now, 30);
      if (b.note !== undefined) o.note = clean(b.note, 200);
      o.updated = Date.now();
      await cmd(['SET', 'hj:order:' + code, JSON.stringify(o)]);
      return send(res, 200, { order: o });
    }
    if (b.action === 'delete') {
      await pipe([['DEL', 'hj:order:' + code], ['LREM', 'hj:orders', '0', code]]);
      return send(res, 200, { ok: true });
    }
    send(res, 400, { error: 'Aksi tidak dikenal.' });
  } catch (e) { const f = failMsg(e); send(res, f.code, { error: f.error }); }
};
