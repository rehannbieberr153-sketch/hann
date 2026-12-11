// GET /api/status?code=HN-XXXXX : status publik (tanpa UID, nickname disamarkan)
const { cmd, limit, ip, send, failMsg, CODE_RE } = require('../lib/db');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method tidak didukung.' });
  try {
    if (!(await limit('st:' + ip(req), 40, 600))) return send(res, 429, { error: 'Terlalu banyak percobaan. Tunggu beberapa menit.' });
    const code = String((req.query && req.query.code) || '').trim().toUpperCase();
    if (!CODE_RE.test(code)) return send(res, 404, { error: 'Kode tidak ditemukan.' });
    const raw = await cmd(['GET', 'hj:order:' + code]);
    if (!raw) return send(res, 404, { error: 'Kode tidak ditemukan.' });
    const o = JSON.parse(raw);
    send(res, 200, {
      code, nick: o.nick.slice(0, 2) + '***', mode: o.mode, from: o.from, to: o.to,
      now: o.now, stage: o.stage, note: o.note, updated: o.updated
    });
  } catch (e) { const f = failMsg(e); send(res, f.code, { error: f.error }); }
};
