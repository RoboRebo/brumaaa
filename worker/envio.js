// Costo de envío por zona: CDMX y zona metropolitana, o nacional. Una tarifa por pedido.

// Municipios de la Zona Metropolitana del Valle de México (Estado de México), en minúsculas y sin acentos
const ZMVM_EDOMEX = [
  'acolman', 'amecameca', 'apaxco', 'atenco', 'atizapan', 'atlautla', 'axapusco', 'ayapango', 'chalco', 'chiautla',
  'chicoloapan', 'chiconcuac', 'chimalhuacan', 'coacalco', 'cocotitlan', 'coyotepec', 'cuautitlan', 'ecatepec', 'ecatzingo',
  'huehuetoca', 'hueypoxtla', 'huixquilucan', 'isidro fabela', 'ixtapaluca', 'jaltenco', 'jilotzingo', 'juchitepec', 'la paz',
  'melchor ocampo', 'naucalpan', 'nezahualcoyotl', 'neza', 'nextlalpan', 'nicolas romero', 'nopaltepec', 'otumba', 'ozumba',
  'papalotla', 'piramides', 'tecamac', 'temamatla', 'temascalapa', 'tenango del aire', 'teoloyucan', 'teotihuacan',
  'tepetlaoxtoc', 'tepetlixpa', 'tepotzotlan', 'tequixquiac', 'texcoco', 'tezoyuca', 'tlalmanalco', 'tlalnepantla',
  'tonanitla', 'tultepec', 'tultitlan', 'villa del carbon', 'zumpango'
];

export const ZONAS = {
  local: 'CDMX y zona metropolitana',
  nacional: 'Envío nacional'
};

const norm = (s) => ' ' + String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const tiene = (texto, nombre) => texto.includes(' ' + nombre + ' ');

export function zonaEnvio(dir) {
  const cp = Number(dir && dir.cp);
  const estado = norm(dir && dir.estado);
  const ciudad = norm(dir && dir.ciudad);
  const cdmx = (cp >= 1000 && cp <= 16999) || tiene(estado, 'cdmx') || tiene(estado, 'ciudad de mexico') || tiene(estado, 'df') || tiene(estado, 'distrito federal');
  if (cdmx) return 'local';
  const edomex = (cp >= 50000 && cp <= 57999) || ((tiene(estado, 'mexico') || tiene(estado, 'edomex') || tiene(estado, 'edo mex')) && !tiene(estado, 'nuevo mexico'));
  if (edomex && ZMVM_EDOMEX.some((m) => tiene(ciudad, m))) return 'local';
  // Tizayuca, Hidalgo también es parte de la zona metropolitana
  if (((cp >= 43800 && cp <= 43899) || tiene(estado, 'hidalgo')) && tiene(ciudad, 'tizayuca')) return 'local';
  return 'nacional';
}

export function costoEnvio(settings, dir) {
  const zona = zonaEnvio(dir);
  const n = zona === 'local' ? settings.envio_local : settings.envio_nacional;
  return { zona, etiqueta: ZONAS[zona], costo: Math.max(0, Math.round(Number(n) || 0)) };
}
