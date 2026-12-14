// SAPC · funciones compartidas por todas las pantallas

export const CATEGORIAS = [
  { id: 'pollos', nombre: 'Pollos', intro: 'al carbón, con leña de algarrobo' },
  { id: 'combos', nombre: 'Combos', intro: 'para compartir en la mesa' },
  { id: 'bebidas', nombre: 'Bebidas', intro: 'heladas o al tiempo' }
];

export const PARTES = ['Pecho', 'Pierna'];
export const GUARNICIONES = ['Papas fritas', 'Ensalada', 'Mixto'];
export const CREMAS = ['Mayonesa', 'Ají', 'Ketchup', 'Mostaza', 'Huacatay', 'Golf'];
export const MAX_CREMAS = 3;

export const ESTADOS = {
  nuevo: { nombre: 'Recibido', caja: 'Nuevos' },
  cocina: { nombre: 'En cocina', caja: 'En cocina' },
  listo: { nombre: 'Listo', caja: 'Listos' },
  entregado: { nombre: 'Entregado', caja: 'Entregados' }
};
export const ORDEN_ESTADOS = ['nuevo', 'cocina', 'listo', 'entregado'];

// Carta inicial: se carga desde la caja con "Cargar carta inicial"
export const CARTA_INICIAL = [
  { id: 'cuarto-pollo', categoria: 'pollos', orden: 1, nombre: '1/4 de pollo', descripcion: 'Pecho o pierna, papas fritas y ensalada fresca', precio: 18, disponible: true, opciones: { parte: true, guarnicion: true, cremas: true }, color: '#E8A33D' },
  { id: 'medio-pollo', categoria: 'pollos', orden: 2, nombre: '1/2 pollo', descripcion: 'Papas familiares, ensalada y cremas', precio: 32, disponible: true, opciones: { parte: false, guarnicion: true, cremas: true }, color: '#D4451A' },
  { id: 'pollo-entero', categoria: 'pollos', orden: 3, nombre: 'Pollo entero', descripcion: 'Papas familiares, ensalada grande y cremas', precio: 58, disponible: true, opciones: { parte: false, guarnicion: true, cremas: true }, color: '#B5652A' },
  { id: 'mostrito', categoria: 'pollos', orden: 4, nombre: 'Mostrito', descripcion: '1/4 de pollo con arroz chaufa y papas', precio: 16, disponible: true, opciones: { parte: true, guarnicion: false, cremas: true }, color: '#8C5A2B' },
  { id: 'combo-pareja', categoria: 'combos', orden: 1, nombre: 'Combo pareja', descripcion: '1/2 pollo, papas y 2 gaseosas personales', precio: 39.9, disponible: true, opciones: { parte: false, guarnicion: false, cremas: true }, color: '#C9683A' },
  { id: 'combo-familiar', categoria: 'combos', orden: 2, nombre: 'Combo familiar', descripcion: '1 pollo, papas, ensalada y gaseosa 1.5 L', precio: 69.9, disponible: true, opciones: { parte: false, guarnicion: false, cremas: true }, color: '#9E5626' },
  { id: 'combo-personal', categoria: 'combos', orden: 3, nombre: 'Combo personal', descripcion: '1/4 de pollo, papas y gaseosa', precio: 22.9, disponible: true, opciones: { parte: true, guarnicion: false, cremas: true }, color: '#E0B04A' },
  { id: 'inca-kola', categoria: 'bebidas', orden: 1, nombre: 'Inca Kola 500 ml', descripcion: 'Helada o al tiempo', precio: 4.5, disponible: true, opciones: {}, color: '#F0B429' },
  { id: 'chicha-morada', categoria: 'bebidas', orden: 2, nombre: 'Chicha morada 1 L', descripcion: 'Hecha en casa, con piña y canela', precio: 9, disponible: true, opciones: {}, color: '#5B2A6E' },
  { id: 'limonada-frozen', categoria: 'bebidas', orden: 3, nombre: 'Limonada frozen', descripcion: 'Con hierbabuena', precio: 8, disponible: false, opciones: {}, color: '#9CBF5A' },
  { id: 'agua-sin-gas', categoria: 'bebidas', orden: 4, nombre: 'Agua sin gas', descripcion: '625 ml', precio: 3, disponible: true, opciones: {}, color: '#A9C6D6' }
];

export const soles = n => 'S/ ' + (Math.round(Number(n || 0) * 100) / 100).toFixed(2);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const codigoTexto = n => '#' + String(n || 0).padStart(3, '0');
export const hora = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const hace = ms => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'hace ' + s + ' s';
  const m = Math.round(s / 60);
  if (m < 60) return 'hace ' + m + ' min';
  return 'a las ' + hora(ms);
};

// Iniciales para la "foto" del plato cuando no tiene imagen
export const iniciales = nombre => {
  const n = String(nombre || '').trim();
  const frac = n.match(/^\d+\/\d+/);
  if (frac) return frac[0];
  return n.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0].toUpperCase()).join('') || n.slice(0, 2).toUpperCase();
};

export function fotoPlato(p, clase = 'foto') {
  if (p.imagen) return `<img class="${clase}" src="${esc(p.imagen)}" alt="${esc(p.nombre)}">`;
  return `<div class="${clase}" style="--c:${esc(p.color || '#E8A33D')}"><span>${esc(iniciales(p.nombre))}</span></div>`;
}

// Tiempo estimado (en minutos) desde que se recibe el pedido hasta que sale a reparto
export function estimarMinutos(items, negocio = {}) {
  const base = Number(negocio.tiempoBase ?? 20), por = Number(negocio.tiempoPorPlato ?? 3);
  const n = (items || []).reduce((s, i) => s + (Number(i.cantidad) || 1), 0);
  const min = base + Math.max(0, n - 1) * por;
  return Math.min(90, Math.max(10, Math.ceil(min / 5) * 5));
}
export const horaMas = (ms, min) => hora(ms + min * 60000);

// Detalle legible de un ítem del pedido
export function detalleItem(it) {
  const partes = [];
  if (it.parte) partes.push(it.parte);
  if (it.guarnicion) partes.push(it.guarnicion);
  if (it.cremas && it.cremas.length) partes.push(it.cremas.join(', '));
  return partes.join(' · ');
}

let toastTimer = null;
export function ocultarAviso() { const t = $('#aviso'); if (t) t.classList.remove('visible'); }
export function aviso(texto, tipo = 'ok', accion) {
  let t = $('#aviso');
  if (!t) { t = document.createElement('div'); t.id = 'aviso'; document.body.appendChild(t); }
  t.className = 'aviso aviso-' + tipo + ' visible';
  t.innerHTML = `<span class="aviso-marca"></span><span class="aviso-texto">${esc(texto)}</span>` + (accion ? `<button class="aviso-accion" type="button">${esc(accion.texto)}</button>` : '');
  if (accion) $('.aviso-accion', t).onclick = () => { t.classList.remove('visible'); accion.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('visible'), accion ? 5000 : 2600);
}

// Registrar el service worker (permite instalar la app en el celular)
export function registrarPWA() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
