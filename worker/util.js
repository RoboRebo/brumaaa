// Utilidades compartidas del Worker de brumaaa

export const TALLAS = ['S', 'M', 'L', 'XL'];

export const ESTADOS = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pago confirmado',
  preparando: 'En preparación',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado'
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function json(status, obj, extraHeaders) {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (extraHeaders) for (const [k, v] of Object.entries(extraHeaders)) h.append(k, v);
  return new Response(JSON.stringify(obj), { status, headers: h });
}

export async function readJson(request) {
  const ct = request.headers.get('Content-Type') || '';
  if (!ct.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Formato no válido');
  try { return await request.json(); } catch (e) { throw new HttpError(400, 'Datos no válidos'); }
}

export const now = () => Date.now();

export function str(v, { min = 0, max = 200, name = 'Campo' } = {}) {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  const n = name.charAt(0).toLowerCase() + name.slice(1);
  if (s.length < min) throw new HttpError(400, 'Completa ' + n);
  if (s.length > max) throw new HttpError(400, 'Hay demasiados caracteres en ' + n);
  return s;
}

export function email(v) {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (s.length > 254 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(s)) throw new HttpError(400, 'El correo no es válido');
  return s;
}

export function address(a) {
  a = a && typeof a === 'object' ? a : {};
  const cp = typeof a.cp === 'string' ? a.cp.trim() : '';
  if (!/^\d{5}$/.test(cp)) throw new HttpError(400, 'El código postal debe tener 5 números');
  const tel = typeof a.telefono === 'string' ? a.telefono.replace(/[^\d+]/g, '') : '';
  if (tel.replace(/\D/g, '').length < 10 || tel.length > 15) throw new HttpError(400, 'El teléfono debe tener al menos 10 números');
  return {
    nombre: str(a.nombre, { min: 2, max: 100, name: 'El nombre' }),
    telefono: tel,
    calle: str(a.calle, { min: 2, max: 120, name: 'La calle' }),
    numero: str(a.numero, { min: 1, max: 30, name: 'El número' }),
    colonia: str(a.colonia, { min: 2, max: 100, name: 'La colonia' }),
    cp,
    ciudad: str(a.ciudad, { min: 2, max: 100, name: 'La ciudad o municipio' }),
    estado: str(a.estado, { min: 2, max: 60, name: 'El estado' }),
    referencias: str(a.referencias, { max: 200, name: 'Las referencias' })
  };
}

export function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const money = (n) => '$' + Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const enc = new TextEncoder();
export function b64url(bytes) {
  let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function randomToken(n = 32) { return b64url(crypto.getRandomValues(new Uint8Array(n))); }
export async function sha256hex(text) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length || !a.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function orderCode() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return 'BRU-' + [...b].map((x) => ALFABETO[x % ALFABETO.length]).join('');
}

export function siteUrl(env, request) {
  return (env.SITE_URL || new URL(request.url).origin).replace(/\/+$/, '');
}
