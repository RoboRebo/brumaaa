// Cuentas de cliente y de administrador: contraseñas, sesiones y límites de intentos
import { HttpError, b64url, randomToken, sha256hex, safeEqual, now } from './util.js';

const ITER = 100000; // máximo que permite Workers para PBKDF2
const SESION_MS = 30 * 24 * 3600 * 1000;
const COOKIE = 'bs';

export async function hashPassword(password, saltB64) {
  const salt = saltB64 ? Uint8Array.from(atob(saltB64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return { hash: b64url(new Uint8Array(bits)), salt: b64url(salt) };
}

export function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  if (pw.length > 200) throw new HttpError(400, 'La contraseña es demasiado larga');
  return pw;
}

export function adminEmails(env) {
  return String(env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}
export const isAdmin = (env, user) => !!user && adminEmails(env).includes(user.email);

export const borrarCookie = () => cookieHeader('', 0);

// Dirección guardada; si no se puede leer, se ignora en lugar de romper la sesión
export function leerDireccion(t) {
  try { const d = t ? JSON.parse(t) : null; return d && typeof d === 'object' ? d : null; } catch (e) { return null; }
}

function cookieHeader(value, maxAgeSec) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export async function createSession(env, userId) {
  const token = randomToken(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256hex(token), userId, now() + SESION_MS).run();
  return cookieHeader(token, Math.floor(SESION_MS / 1000));
}

function readCookie(request) {
  const c = request.headers.get('Cookie') || '';
  const m = c.match(/(?:^|;\s*)bs=([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

export async function getUser(env, request) {
  const token = readCookie(request);
  if (!token) return null;
  const row = await env.DB.prepare('SELECT u.id, u.email, u.name, u.address_json, u.terms_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(await sha256hex(token)).first();
  if (!row || row.expires_at < now()) return null;
  return { id: row.id, email: row.email, name: row.name, address: leerDireccion(row.address_json), terms: !!row.terms_at };
}

export async function destroySession(env, request) {
  const token = readCookie(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256hex(token)).run();
  return cookieHeader('', 0);
}

// Máximo 8 intentos fallidos por correo y 30 por IP cada 15 minutos
export async function checkRate(env, keys) {
  const desde = now() - 15 * 60 * 1000;
  for (const [k, max] of keys) {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE k = ? AND at > ?').bind(k, desde).first();
    if (r && r.n >= max) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
  }
}
export async function recordFail(env, keys) {
  await env.DB.batch(keys.map(([k]) => env.DB.prepare('INSERT INTO login_attempts (k, at) VALUES (?, ?)').bind(k, now())));
  await env.DB.prepare('DELETE FROM login_attempts WHERE at < ?').bind(now() - 24 * 3600 * 1000).run();
}

export async function verifyLogin(env, emailAddr, password) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(emailAddr).first();
  // Se calcula el hash aunque no exista la cuenta, para no revelar qué correos están registrados
  const h = await hashPassword(password, u ? u.pass_salt : 'AAAAAAAAAAAAAAAAAAAAAA');
  if (!u || !safeEqual(h.hash, u.pass_hash)) return null;
  return u;
}

export function checkAdminCode(env, code) {
  return !!env.ADMIN_SETUP_CODE && safeEqual(String(code || ''), String(env.ADMIN_SETUP_CODE));
}
