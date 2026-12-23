/* Aturan toko. Dipakai sama persis oleh server asli dan halaman coba. */
const DEF = {
  name: 'pb thrift', tagline: 'Baju bekas pilihan buat gaya yang nggak ada kembarannya.',
  cta: 'Lihat katalog',
  introOn: true, introText: 'Haii, selamat datang! Yuk cari baju yang cocok sama kamu.', introBtn: 'Masuk toko',
  mascot: '', wa: '', waText: '',
  promoOn: false, promoPct: 0, promoName: 'Promo toko',
  hotTitle: 'Hot sale', hotText: 'Barang pilihan dari rak kami.', catTitle: 'Semua barang',
  cats: 'Atasan, Outer, Bawahan, Dress, Aksesoris',
  noticeTitle: 'Bayar hanya lewat jalur resmi',
  notice: 'Jangan transfer ke nomor atau rekening di luar yang disebut admin resmi. Admin resmi hanya yang terbuka dari tombol WhatsApp di toko ini.',
  pay: '', steps: 'Pilih barang, lalu pencet Buy atau masukkan ke keranjang.\nSalin kode pesanan yang muncul.\nTempel kode itu di chat WhatsApp admin.\nTunggu admin cek, baru bayar ke rekening resmi.',
  infoOn: false, infoText: '', infoMode: 'buka', infoWait: '15',
  ig: '', tiktok: '', foot: 'Barang thrift sudah dicek sebelum dipajang. Tanya dulu kalau ragu soal ukuran atau kondisi.', prefix: 'PB',
};
const str = (v, n) => String(v == null ? '' : v).slice(0, n).trim();
const int = (v, a, b) => Math.min(b, Math.max(a, Math.round(Number(v) || 0)));
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const rnd = n => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map(x => ABC[x % ABC.length]).join(''); };
const okImg = (v, demo) => typeof v === 'string' && (/^[a-z0-9]{12,40}$/.test(v) || (demo && v.startsWith('data:image/')));
const okUrl = v => { v = str(v, 300); return /^https:\/\//.test(v) ? v : ''; };

function cleanSettings(b, demo) {
  const o = {};
  for (const k in DEF) {
    const v = b[k] === undefined ? DEF[k] : b[k];
    o[k] = typeof DEF[k] === 'boolean' ? !!v : str(v, 1500);
  }
  o.name = str(o.name, 40) || DEF.name;
  o.promoPct = int(b.promoPct, 0, 95);
  o.infoText = str(o.infoText, 300); o.infoMode = o.infoMode === 'diam' ? 'diam' : 'buka'; o.infoWait = int(b.infoWait ?? DEF.infoWait, 5, 120);
  let wa = String(o.wa).replace(/\D/g, ''); if (wa.startsWith('0')) wa = '62' + wa.slice(1); else if (wa.startsWith('8')) wa = '62' + wa;
  o.wa = wa.slice(0, 16);
  o.prefix = o.prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'PB';
  o.ig = okUrl(o.ig); o.tiktok = okUrl(o.tiktok);
  o.mascot = okImg(b.mascot, demo) ? b.mascot : '';
  return o;
}
function cleanProduct(b, demo) {
  return {
    id: str(b.id, 20), sku: str(b.sku, 20).toUpperCase(), name: str(b.name, 90), cat: str(b.cat, 40), size: str(b.size, 60),
    cond: str(b.cond, 80), washed: !!b.washed, desc: str(b.desc, 1200), price: int(b.price, 0, 1e9), disc: int(b.disc, 0, 95), stock: int(b.stock, 0, 999),
    hot: !!b.hot, badge: str(b.badge, 18), hidden: !!b.hidden, imgs: (Array.isArray(b.imgs) ? b.imgs : []).filter(x => okImg(x, demo)).slice(0, 6),
  };
}
/* Diskon barang dan promo toko tidak ditumpuk: yang paling besar yang dipakai. */
function priceOf(p, s) {
  const pct = Math.max(p.disc || 0, s.promoOn ? s.promoPct || 0 : 0);
  return { pct, final: Math.round(p.price * (100 - pct) / 100) };
}
const withPrice = (p, s) => ({ ...p, ...priceOf(p, s) });
const err = (status, msg) => ({ status, body: { error: msg } });
const ok = body => ({ status: 200, body });

/* ---------- laporan ---------- */
const DAY = 864e5, HIT = ['buka', 'orang', 'lihat', 'keranjang', 'wa'];
const dayOf = ts => new Date(ts + 7 * 36e5).toISOString().slice(0, 10); /* hari menurut WIB */
const isSale = o => o.status === 'dibayar' || o.status === 'selesai';
function report(n, stats, orders, products) {
  const now = Date.now(), zero = () => ({ buka: 0, orang: 0, lihat: 0, keranjang: 0, wa: 0, co: 0, laku: 0, pcs: 0, uang: 0 });
  const first = [...stats.map(s => s.day), ...orders.map(o => dayOf(o.ts))].sort()[0] || dayOf(now);
  const len = n || Math.min(730, Math.max(1, Math.round((Date.parse(dayOf(now)) - Date.parse(first)) / DAY) + 1));
  const days = new Map(); for (let i = len - 1; i >= 0; i--) days.set(dayOf(now - i * DAY), zero());
  const start = [...days.keys()][0], pstart = dayOf(now - (2 * len - 1) * DAY), now_ = zero(), prev = zero(), P = new Map();
  for (const p of products) P.set(p.id, { id: p.id, sku: p.sku, name: p.name, cat: p.cat, img: p.imgs[0] || '', stock: p.stock, ada: true, ...zero() });
  const item = i => { if (!P.has(i.id)) P.set(i.id, { id: i.id, sku: i.sku, name: i.name, cat: i.cat || '', img: i.img, stock: 0, ada: false, ...zero() }); return P.get(i.id); };
  const add = (d, k, v) => { if (days.has(d)) { days.get(d)[k] += v; now_[k] += v; return true; } if (n && d >= pstart && d < start) prev[k] += v; return false; };
  for (const s of stats) { if (!HIT.includes(s.type)) continue; const inn = s.pid ? days.has(s.day) : false; add(s.day, s.type, s.n); if (inn && P.has(s.pid)) P.get(s.pid)[s.type] += s.n; }
  const status = { baru: 0, dibayar: 0, selesai: 0, batal: 0 }, rows = [];
  for (const o of orders) {
    const d = dayOf(o.ts); if (add(d, 'co', 1)) { status[o.status]++; for (const i of o.items) item(i).co += i.qty; }
    if (isSale(o)) { const t = dayOf(o.paidAt || o.ts), k = add(t, 'laku', 1); add(t, 'uang', o.total); for (const i of o.items) { add(t, 'pcs', i.qty); if (k) { const p = item(i); p.pcs += i.qty; p.uang += i.qty * i.final; } } }
    if (days.has(d) || (isSale(o) && days.has(dayOf(o.paidAt || o.ts)))) for (const i of o.items) rows.push({ code: o.code, ts: o.ts, paid: isSale(o) ? o.paidAt || o.ts : 0, status: o.status, note: o.note || '', sku: i.sku, name: i.name, cat: i.cat || (P.get(i.id) || {}).cat || '', size: i.size, qty: i.qty, price: i.price, pct: i.pct, final: i.final, total: i.final * i.qty });
  }
  const list = [...P.values()], cats = {};
  for (const p of list) if (p.pcs) { const c = cats[p.cat || 'Tanpa kategori'] ||= { name: p.cat || 'Tanpa kategori', pcs: 0, uang: 0 }; c.pcs += p.pcs; c.uang += p.uang; }
  return { n, start, total: now_, prev: n ? prev : null, days: [...days].map(([d, v]) => ({ d, ...v })), products: list.filter(p => p.ada || p.co || p.pcs), cats: Object.values(cats).sort((a, b) => b.uang - a.uang), status, rows, since: stats.map(s => s.day).sort()[0] || '' };
}

async function handle(method, path, body, store, admin, demo) {
  body = body && typeof body === 'object' ? body : {};
  const S = async () => cleanSettings(await store.getSettings() || {}, demo);
  if (method === 'GET' && path === '/api/catalog') {
    const s = await S(), ps = (await store.products()).filter(p => !p.hidden).map(p => withPrice(p, s));
    return ok({ settings: s, products: ps });
  }
  if (method === 'POST' && path === '/api/order') {
    const s = await S(), all = new Map((await store.products()).map(p => [p.id, p])), seen = new Set(), items = [];
    for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 40)) {
      const p = all.get(String(it && it.id)); if (p && seen.has(p.id)) continue;
      if (!p || p.hidden) return err(409, 'Ada barang yang sudah tidak dijual. Cek lagi keranjangmu.');
      seen.add(p.id);
      const qty = int(it.qty, 1, 999);
      if (p.stock < 1) return err(409, `${p.name} sudah terjual.`);
      if (p.price < 1) return err(409, `Harga ${p.name} belum dipasang.`);
      if (qty > p.stock) return err(409, `Stok ${p.name} tinggal ${p.stock}.`);
      const { pct, final } = priceOf(p, s);
      items.push({ id: p.id, sku: p.sku, name: p.name, cat: p.cat, size: p.size, img: p.imgs[0] || '', price: p.price, pct, final, qty });
    }
    if (!items.length) return err(400, 'Keranjang masih kosong.');
    const sub = items.reduce((a, i) => a + i.price * i.qty, 0), total = items.reduce((a, i) => a + i.final * i.qty, 0);
    const o = { ts: Date.now(), status: 'baru', taken: false, items, sub, save: sub - total, total };
    for (let n = 0; n < 6; n++) { o.code = `${s.prefix}-${rnd(5)}`; if (await store.addOrder(o)) return ok(o); }
    return err(500, 'Gagal membuat kode. Coba lagi.');
  }
  if (method === 'POST' && path === '/api/hit') {
    if (admin && !demo) return ok({}); /* kunjungan admin sendiri tidak dihitung */
    const e = (Array.isArray(body.e) ? body.e : []).slice(0, 20).filter(x => Array.isArray(x) && HIT.includes(x[0])).map(x => [x[0], /^p[a-z0-9]{1,12}$/.test(x[1] || '') ? x[1] : '']);
    if (e.length) await store.addStats(dayOf(Date.now()), e);
    return ok({});
  }
  if (!path.startsWith('/api/admin/')) return err(404, 'Tidak ditemukan');
  if (!admin) return err(401, 'Masuk dulu sebagai admin.');
  const rest = path.slice(11), [what, idRaw] = rest.split('/'), id = idRaw ? decodeURIComponent(idRaw) : '';
  if (what === 'data' && method === 'GET') { const s = await S(); return ok({ settings: s, products: (await store.products()).map(p => withPrice(p, s)) }); }
  if (what === 'settings' && method === 'PUT') {
    const old = await S(), s = cleanSettings({ ...old, ...body }, demo); await store.setSettings(s);
    if (old.mascot && old.mascot !== s.mascot) await store.delImages([old.mascot]);
    return ok({ settings: s });
  }
  if (what === 'product' && method === 'PUT') {
    const list = await store.products(), p = cleanProduct(body, demo), old = list.find(x => x.id === p.id);
    if (!p.name) return err(400, 'Nama barang belum diisi.');
    if (p.price < 1) return err(400, 'Harga belum diisi.');
    p.ts = old ? old.ts || 0 : Date.now(); if (old) p.pos = old.pos; else { p.id = 'p' + rnd(9).toLowerCase(); p.pos = Math.min(0, ...list.map(x => x.pos)) - 1; }
    if (!p.sku) do p.sku = 'T' + rnd(4); while (list.some(x => x.sku === p.sku));
    if (list.some(x => x.id !== p.id && x.sku === p.sku)) return err(400, `Kode barang ${p.sku} sudah dipakai.`);
    await store.putProduct(p);
    if (old) await store.delImages(old.imgs.filter(x => !p.imgs.includes(x)));
    return ok({ product: p });
  }
  if (what === 'product' && method === 'DELETE') {
    const p = (await store.products()).find(x => x.id === id); if (!p) return err(404, 'Barang tidak ada.');
    await store.delProduct(id); await store.delImages(p.imgs); return ok({});
  }
  if (what === 'move' && method === 'POST') {
    const list = await store.products(), i = list.findIndex(x => x.id === body.id), j = i + (body.dir < 0 ? -1 : 1);
    if (i < 0 || !list[j]) return ok({});
    [list[i], list[j]] = [list[j], list[i]];
    for (let n = 0; n < list.length; n++) if (list[n].pos !== n) { list[n].pos = n; await store.putProduct(list[n]); }
    return ok({});
  }
  if (what === 'stats' && method === 'GET') {
    const n = [1, 7, 30, 90].includes(+id) ? +id : 0;
    return ok(report(n, await store.stats(n ? dayOf(Date.now() - (2 * n - 1) * DAY) : ''), await store.ordersAll(), await store.products()));
  }
  if (what === 'orders' && method === 'GET') return ok({ orders: await store.orders(60) });
  if (what === 'order') {
    let code = id.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const o = code.length >= 5 ? await store.findOrder(code) : null;
    if (!o) return err(404, 'Kode tidak ditemukan. Cek lagi hurufnya, atau minta pembeli salin ulang.');
    if (method === 'GET') return ok({ order: o });
    if (method === 'POST') {
      const st = ['baru', 'dibayar', 'selesai', 'batal'].includes(body.status) ? body.status : o.status, take = st === 'dibayar' || st === 'selesai';
      if (take !== o.taken) {
        const all = new Map((await store.products()).map(p => [p.id, p]));
        if (take) for (const i of o.items) { const p = all.get(i.id); if (p && p.stock < i.qty) return err(409, `Stok ${p.name} tidak cukup, mungkin sudah dibeli orang lain.`); }
        for (const i of o.items) { const p = all.get(i.id); if (p) { p.stock += take ? -i.qty : i.qty; await store.putProduct(p); } }
        o.taken = take; o.paidAt = take ? Date.now() : 0;
      }
      o.status = st; if (body.note !== undefined) o.note = str(body.note, 160); await store.setOrder(o); return ok({ order: o });
    }
    if (method === 'DELETE') { await store.delOrder(o.code); return ok({}); }
  }
  return err(404, 'Tidak ditemukan');
}

/* ---------- Bagian server (Cloudflare Pages + D1) ---------- */
let ready;
const TABLES = [
  'CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)',
  'CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, pos INTEGER, data TEXT)',
  'CREATE TABLE IF NOT EXISTS orders (code TEXT PRIMARY KEY, bare TEXT, ts INTEGER, data TEXT)',
  'CREATE INDEX IF NOT EXISTS orders_bare ON orders (bare)', 'CREATE INDEX IF NOT EXISTS orders_ts ON orders (ts)',
  'CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, type TEXT, data BLOB)',
  'CREATE TABLE IF NOT EXISTS stats (day TEXT, type TEXT, pid TEXT, n INTEGER, PRIMARY KEY (day, type, pid))',
  'CREATE TABLE IF NOT EXISTS hits (k TEXT, ts INTEGER)', 'CREATE INDEX IF NOT EXISTS hits_k ON hits (k, ts)',
];
const bare = c => c.replace(/[^A-Z0-9]/g, '');
const d1 = db => ({
  async getSettings() { const r = await db.prepare("SELECT v FROM settings WHERE k='toko'").first(); return r ? JSON.parse(r.v) : null; },
  setSettings: s => db.prepare("INSERT OR REPLACE INTO settings (k,v) VALUES ('toko',?)").bind(JSON.stringify(s)).run(),
  async products() { const r = await db.prepare('SELECT data FROM products ORDER BY pos').all(); return r.results.map(x => JSON.parse(x.data)); },
  putProduct: p => db.prepare('INSERT OR REPLACE INTO products (id,pos,data) VALUES (?,?,?)').bind(p.id, p.pos, JSON.stringify(p)).run(),
  delProduct: id => db.prepare('DELETE FROM products WHERE id=?').bind(id).run(),
  async delImages(ids) { for (const i of ids) await db.prepare('DELETE FROM images WHERE id=?').bind(i).run(); },
  async addOrder(o) { const r = await db.prepare('INSERT OR IGNORE INTO orders (code,bare,ts,data) VALUES (?,?,?,?)').bind(o.code, bare(o.code), o.ts, JSON.stringify(o)).run(); return r.meta.changes > 0; },
  async orders(n) { const r = await db.prepare('SELECT data FROM orders ORDER BY ts DESC LIMIT ?').bind(n).all(); return r.results.map(x => JSON.parse(x.data)); },
  async findOrder(c) { const r = await db.prepare('SELECT data FROM orders WHERE bare=?').bind(c).first(); return r ? JSON.parse(r.data) : null; },
  async ordersAll() { const r = await db.prepare('SELECT data FROM orders ORDER BY ts DESC LIMIT 10000').all(); return r.results.map(x => JSON.parse(x.data)); },
  addStats(day, list) {
    const m = new Map(); for (const [t, p] of list) m.set(t + '|' + p, (m.get(t + '|' + p) || 0) + 1);
    return db.batch([...m].map(([k, n]) => db.prepare('INSERT INTO stats (day,type,pid,n) VALUES (?,?,?,?) ON CONFLICT(day,type,pid) DO UPDATE SET n=n+excluded.n').bind(day, ...k.split('|'), n)));
  },
  async stats(from) { return (await db.prepare('SELECT day,type,pid,n FROM stats WHERE day>=?').bind(from).all()).results; },
  setOrder: o => db.prepare('UPDATE orders SET data=? WHERE code=?').bind(JSON.stringify(o), o.code).run(),
  delOrder: c => db.prepare('DELETE FROM orders WHERE code=?').bind(c).run(),
});
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sign(pw, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0; };
async function isAdmin(req, env) {
  const m = /(?:^|;\s*)toko_admin=(\d+)\.([a-f0-9]{64})/.exec(req.headers.get('cookie') || '');
  return !!(m && +m[1] > Date.now() && same(m[2], await sign(env.ADMIN_PASSWORD, 'admin.' + m[1])));
}
async function tooMany(db, key, max, ms) {
  const now = Date.now();
  await db.prepare('DELETE FROM hits WHERE ts<?').bind(now - 36e5).run();
  const r = await db.prepare('SELECT COUNT(*) n FROM hits WHERE k=? AND ts>?').bind(key, now - ms).first();
  if (r.n >= max) return true;
  await db.prepare('INSERT INTO hits (k,ts) VALUES (?,?)').bind(key, now).run(); return false;
}
const json = (b, status = 200, h = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const IMG = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 };

async function route(req, env, url) {
  const path = url.pathname, m = req.method;
  const isApi = path.startsWith('/api/'), isImg = path.startsWith('/img/');
  if (!isApi && !isImg) {
    if (path === '/_worker.js') return new Response('Tidak ditemukan', { status: 404 });
    const r = await env.ASSETS.fetch(path === '/pb' || path === '/pb/' ? new Request(new URL('/', url), req) : req);
    const out = new Response(r.body, r); out.headers.set('x-content-type-options', 'nosniff');
    if (/^\/ad(\.html|\/)?$/.test(path)) { out.headers.set('x-frame-options', 'DENY'); out.headers.set('x-robots-tag', 'noindex'); }
    return out;
  }
  if (!env.DB) return json({ error: 'Database belum disambungkan. Tambahkan binding D1 bernama DB di pengaturan Cloudflare, lalu deploy ulang.', setup: true }, 503);
  if (!ready) { await env.DB.batch(TABLES.map(t => env.DB.prepare(t))); ready = true; }
  if (isImg) {
    const r = await env.DB.prepare('SELECT type,data FROM images WHERE id=?').bind(path.slice(5)).first();
    if (!r) return new Response('Tidak ditemukan', { status: 404 });
    return new Response(new Uint8Array(r.data), { headers: { 'content-type': r.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
  }
  if (m !== 'GET') { const o = req.headers.get('origin'); if (o && o !== url.origin) return json({ error: 'Ditolak' }, 403); }
  const ip = req.headers.get('cf-connecting-ip') || 'lokal';
  if (path === '/api/login' || path.startsWith('/api/admin/') || path === '/api/logout') {
    if (!env.ADMIN_PASSWORD) return json({ error: 'Password admin belum dipasang. Tambahkan variabel ADMIN_PASSWORD di pengaturan Cloudflare, lalu deploy ulang.', setup: true }, 503);
  }
  const cookie = (v, age) => ({ 'set-cookie': `toko_admin=${v}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}` });
  if (path === '/api/logout' && m === 'POST') return json({}, 200, cookie('x', 0));
  if (path === '/api/login' && m === 'POST') {
    if (await tooMany(env.DB, 'login:' + ip, 8, 6e5)) return json({ error: 'Terlalu banyak percobaan. Tunggu 10 menit.' }, 429);
    const b = await req.json().catch(() => ({}));
    if (!same(await sign('cek', String(b.password || '')), await sign('cek', env.ADMIN_PASSWORD))) return json({ error: 'Password salah.' }, 401);
    const exp = Date.now() + 7 * 864e5;
    return json({}, 200, cookie(`${exp}.${await sign(env.ADMIN_PASSWORD, 'admin.' + exp)}`, 7 * 86400));
  }
  const admin = (path.startsWith('/api/admin/') || path === '/api/hit') && !!env.ADMIN_PASSWORD && await isAdmin(req, env);
  if (path === '/api/hit' && !admin && await tooMany(env.DB, 'hit:' + ip, 600, 6e5)) return json({});
  if (path === '/api/admin/image' && m === 'POST') {
    if (!admin) return json({ error: 'Masuk dulu sebagai admin.' }, 401);
    const type = (req.headers.get('content-type') || '').split(';')[0]; if (!IMG[type]) return json({ error: 'Format foto harus JPG, PNG, atau WebP.' }, 400);
    const buf = await req.arrayBuffer(); if (buf.byteLength > 15e5 || !buf.byteLength) return json({ error: 'Foto terlalu besar.' }, 413);
    const id = 'i' + rnd(19).toLowerCase();
    await env.DB.prepare('INSERT INTO images (id,type,data) VALUES (?,?,?)').bind(id, type, buf).run();
    return json({ id });
  }
  if (path === '/api/order' && await tooMany(env.DB, 'order:' + ip, 60, 6e5)) return json({ error: 'Terlalu banyak pesanan dari jaringan ini. Coba beberapa menit lagi.' }, 429);
  const r = await handle(m, path, m === 'GET' || m === 'DELETE' ? null : await req.json().catch(() => null), d1(env.DB), admin, false);
  return json(r.body, r.status);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), read = req.method === 'GET' || req.method === 'HEAD';
    for (let n = 0; ; n++) {
      try { return await route(req, env, url); }
      catch (e) {
        console.error('gagal', n, url.pathname, e && e.message);
        if (read && n < 3) { await new Promise(r => setTimeout(r, 150 * (n + 1))); continue; }
        if (read && (req.headers.get('accept') || '').includes('text/html')) return new Response('<!DOCTYPE html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="4"><title>Sebentar ya</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#8c9d4f;color:#2b2619;font:600 20px/1.5 sans-serif">Tokonya lagi dibuka, sebentar ya.<br>Halaman ini memuat ulang sendiri.</body></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '4' } });
        return json({ error: 'Server lagi bermasalah. Coba lagi sebentar.' }, 500);
      }
    }
  },
};
