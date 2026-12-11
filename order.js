// POST /api/order : buat order baru, kembalikan kode otomatis
const { cmd, pipe, limit, ip, clean, send, body, failMsg, crypto } = require('../lib/db');
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa O/0/I/1 supaya tidak membingungkan
const genCode = () => 'HN-' + Array.from(crypto.randomBytes(5), x => ALPH[x % ALPH.length]).join('');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method tidak didukung.' });
  try {
    if (!(await limit('order:' + ip(req), 8, 3600)))
      return send(res, 429, { error: 'Terlalu banyak order dari perangkat ini. Coba lagi nanti atau chat admin langsung.' });
    const b = body(req);
    const nick = clean(b.nick, 40);
    const uid = String(b.uid || '').replace(/\D/g, '').slice(0, 14);
    if (!nick || uid.length < 6) return send(res, 400, { error: 'Nickname dan UID wajib diisi dengan benar.' });
    const now = Date.now();
    const o = {
      nick, uid,
      mode: clean(b.mode, 20), from: clean(b.from, 20), to: clean(b.to, 20), spd: clean(b.spd, 12),
      addons: (Array.isArray(b.addons) ? b.addons : []).slice(0, 6).map(x => clean(x, 40)),
      promo: clean(b.promo, 20),
      total: Math.max(0, Math.min(10000000, Math.round(+b.total || 0))),
      pay: clean(b.pay, 20), admin: clean(b.admin, 20), jam: clean(b.jam, 60), cat: clean(b.cat, 240),
      stage: 0, now: clean(b.from, 20), note: '', ts: now, updated: now
    };
    let code = null;
    for (let i = 0; i < 6 && !code; i++) {
      const c = genCode();
      if ((await cmd(['SET', 'hj:order:' + c, JSON.stringify({ code: c, ...o }), 'NX'])) === 'OK') code = c;
    }
    if (!code) return send(res, 500, { error: 'Gagal membuat kode order. Coba lagi.' });
    await pipe([['LPUSH', 'hj:orders', code], ['LTRIM', 'hj:orders', '0', '999']]);
    send(res, 200, { code });
  } catch (e) { const f = failMsg(e); send(res, f.code, { error: f.error }); }
};
