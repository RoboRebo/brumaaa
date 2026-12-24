// Costo de envío por zona: CDMX y zona metropolitana, o nacional. Una tarifa por pedido.
// La zona se decide solo con el código postal (catálogo oficial de SEPOMEX); lo que se escriba
// en municipio o estado no cambia el costo.
import { CP_ZONA_METROPOLITANA } from './cp-zona-metropolitana.js';

export const ZONAS = {
  local: 'CDMX y zona metropolitana',
  nacional: 'Envío nacional'
};

export function zonaEnvio(dir) {
  const cp = String((dir && dir.cp) || '').trim();
  if (!/^\d{5}$/.test(cp)) return 'nacional';
  const n = Number(cp);
  // Todos los códigos postales de la CDMX están entre 01000 y 16999
  if (n >= 1000 && n <= 16999) return 'local';
  return CP_ZONA_METROPOLITANA.has(cp) ? 'local' : 'nacional';
}

export function costoEnvio(settings, dir) {
  const zona = zonaEnvio(dir);
  const n = zona === 'local' ? settings.envio_local : settings.envio_nacional;
  return { zona, etiqueta: ZONAS[zona], costo: Math.max(0, Math.round(Number(n) || 0)) };
}
