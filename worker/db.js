// Base de datos (Cloudflare D1): tablas, datos iniciales, inventario y ajustes
import { TALLAS, now } from './util.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, title TEXT NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS stock (product_id TEXT NOT NULL, size TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (product_id, size))`,
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, address_json TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (k TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS login_attempts_k ON login_attempts (k, at)`,
  `CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, access_token TEXT NOT NULL, user_id INTEGER, email TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, address_json TEXT NOT NULL, items_json TEXT NOT NULL, subtotal INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL, stock_reserved INTEGER NOT NULL DEFAULT 1, mp_payment_id TEXT, tracking_carrier TEXT, tracking_number TEXT, admin_note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, paid_at INTEGER, expires_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS orders_status ON orders (status, created_at)`,
  `CREATE INDEX IF NOT EXISTS orders_user ON orders (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS order_events (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL, note TEXT)`,
  `CREATE INDEX IF NOT EXISTS order_events_order ON order_events (order_id, at)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`
];

const PRODUCTOS_INICIALES = [
  { id: 'p1', name: 'ORIGEN', title: 'Playera ORIGEN', price: 649, sort: 1 },
  { id: 'p2', name: 'TRAZO LATENTE', title: 'Playera TRAZO LATENTE', price: 649, sort: 2 },
  { id: 'p3', name: '18:01', title: 'Playera 18:01', price: 649, sort: 3 }
];
const STOCK_INICIAL = 10;

export const AJUSTES_INICIALES = {
  envio_local: 149,
  envio_nacional: 199,
  transferencia: {
    banco: 'BANCO DE EJEMPLO',
    titular: 'NOMBRE DEL TITULAR (EJEMPLO)',
    clabe: '000000000000000000',
    cuenta: '0000000000',
    instrucciones: 'Usa el número de pedido como concepto o referencia. En cuanto recibamos tu transferencia confirmaremos tu pedido por correo.'
  },
  horas_transferencia: 72
};

let listo = null;
export function ensureDb(env) {
  if (!env.DB) throw new Error('Falta la base de datos (binding DB)');
  if (!listo) {
    listo = (async () => {
      await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
      const seed = [];
      for (const p of PRODUCTOS_INICIALES) {
        seed.push(env.DB.prepare('INSERT OR IGNORE INTO products (id, name, title, price, active, sort) VALUES (?, ?, ?, ?, 1, ?)').bind(p.id, p.name, p.title, p.price, p.sort));
        for (const t of TALLAS) seed.push(env.DB.prepare('INSERT OR IGNORE INTO stock (product_id, size, qty) VALUES (?, ?, ?)').bind(p.id, t, STOCK_INICIAL));
      }
      seed.push(env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('tienda', JSON.stringify(AJUSTES_INICIALES)));
      await env.DB.batch(seed);
    })().catch((e) => { listo = null; throw e; });
  }
  return listo;
}

export async function getSettings(env) {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('tienda').first();
  const v = row ? JSON.parse(row.value) : {};
  return { ...AJUSTES_INICIALES, ...v, transferencia: { ...AJUSTES_INICIALES.transferencia, ...(v.transferencia || {}) } };
}

export async function saveSettings(env, s) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('tienda', JSON.stringify(s)).run();
}

export async function getCatalog(env) {
  const prods = (await env.DB.prepare('SELECT * FROM products ORDER BY sort, id').all()).results;
  const stock = (await env.DB.prepare('SELECT * FROM stock').all()).results;
  return prods.map((p) => {
    const s = {};
    for (const t of TALLAS) s[t] = 0;
    for (const r of stock) if (r.product_id === p.id && TALLAS.includes(r.size)) s[r.size] = r.qty;
    return { id: p.id, name: p.name, title: p.title, price: p.price, active: !!p.active, stock: s };
  });
}

// Aparta inventario de forma atómica por renglón; si algo no alcanza, devuelve lo apartado
export async function reserveStock(env, items) {
  const stmts = items.map((it) => env.DB.prepare('UPDATE stock SET qty = qty - ? WHERE product_id = ? AND size = ? AND qty >= ?').bind(it.qty, it.id, it.size, it.qty));
  const res = await env.DB.batch(stmts);
  const fallo = res.findIndex((r) => !r.meta || r.meta.changes !== 1);
  if (fallo === -1) return { ok: true };
  const ok = items.filter((_, i) => res[i].meta && res[i].meta.changes === 1);
  if (ok.length) await releaseStock(env, ok);
  return { ok: false, item: items[fallo] };
}

export async function releaseStock(env, items) {
  if (!items.length) return;
  await env.DB.batch(items.map((it) => env.DB.prepare('UPDATE stock SET qty = qty + ? WHERE product_id = ? AND size = ?').bind(it.qty, it.id, it.size)));
}

export async function addEvent(env, orderId, status, note) {
  await env.DB.prepare('INSERT INTO order_events (order_id, at, status, note) VALUES (?, ?, ?, ?)').bind(orderId, now(), status, note || null).run();
}

// Cancela pedidos sin pagar que ya vencieron y devuelve su inventario
export async function expireStale(env) {
  const t = now();
  const vencidos = (await env.DB.prepare("SELECT id, items_json FROM orders WHERE status = 'pendiente_pago' AND stock_reserved = 1 AND expires_at IS NOT NULL AND expires_at < ? LIMIT 50").bind(t).all()).results;
  for (const o of vencidos) {
    const r = await env.DB.prepare("UPDATE orders SET status = 'cancelado', stock_reserved = 0, updated_at = ? WHERE id = ? AND status = 'pendiente_pago' AND stock_reserved = 1").bind(t, o.id).run();
    if (r.meta.changes === 1) {
      await releaseStock(env, JSON.parse(o.items_json));
      await addEvent(env, o.id, 'cancelado', 'Se canceló automáticamente porque no se recibió el pago a tiempo');
    }
  }
}
