// SAPC · App del comensal: carta, personalizar, mi pedido, delivery, pago y seguimiento
import { NEGOCIO } from './config.js';
import { MODO, escucharProductos, crearPedido, escucharPedido } from './datos.js';
import { CATEGORIAS, PARTES, GUARNICIONES, CREMAS, MAX_CREMAS, ORDEN_ESTADOS, $, $$, esc, soles, codigoTexto, hora, fotoPlato, detalleItem, aviso, ocultarAviso, registrarPWA, estimarMinutos, horaMas } from './comun.js';

registrarPWA();

// ---------- ¿mesa (QR) o delivery? (1.1) ----------
const params = new URLSearchParams(location.search);
const mesa = (params.get('mesa') || '').replace(/\D/g, '').slice(0, 3);
const esDelivery = params.get('modo') === 'delivery';
const pedidoUrl = params.get('pedido');
if (!mesa && !esDelivery && !pedidoUrl) location.replace('index.html');
const clave = 'sapc_carrito_' + (esDelivery ? 'delivery' : 'mesa' + mesa);
const envio = esDelivery ? Number(NEGOCIO.costoEnvio || 0) : 0;

const estado = {
  productos: [],
  tab: 'pollos',
  carrito: leerCarrito(),
  pago: 'efectivo',
  pagaCon: '',
  cliente: JSON.parse(localStorage.getItem('sapc_cliente') || '{}')
};
function leerCarrito() { try { return JSON.parse(sessionStorage.getItem(clave) || '[]'); } catch (e) { return []; } }
function guardarCarrito() { sessionStorage.setItem(clave, JSON.stringify(estado.carrito)); }
const cantidadTotal = () => estado.carrito.reduce((s, i) => s + i.cantidad, 0);
const subtotal = () => estado.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
const total = () => subtotal() + (estado.carrito.length ? envio : 0);
const estimado = () => estimarMinutos(estado.carrito, NEGOCIO);
const avisoTiempo = () => `<div class="caja-info tiempo-est"><b>Tiempo estimado: ${estimado()} min</b><br>Es lo que tarda tu pedido desde que lo recibimos hasta que sale a reparto. Te avisaremos en cada paso.</div>`;

$('#badge').textContent = esDelivery ? 'DELIVERY' : 'MESA ' + String(mesa).padStart(2, '0');
if (MODO === 'demo') document.title += ' (demo)';

// ---------- navegación entre vistas ----------
const VISTAS = ['carta', 'pedido', 'datos', 'pago', 'seg'];
function ir(v) {
  VISTAS.forEach(x => $('#v-' + x).classList.toggle('oculto', x !== v));
  window.scrollTo(0, 0);
  if (v === 'carta') pintarCarta();
  if (v === 'pedido') pintarPedido();
  if (v === 'datos') pintarDatos();
  if (v === 'pago') pintarPago();
}
$$('[data-ir]').forEach(b => b.onclick = () => ir(b.dataset.ir));

// ---------- sin conexión ----------
function revisarRed() { $('#sin-red').classList.toggle('oculto', navigator.onLine); }
window.addEventListener('online', () => { revisarRed(); aviso('Conexión recuperada', 'ok'); });
window.addEventListener('offline', revisarRed);
revisarRed();

// ---------- CARTA (1.2) ----------
function pintarTabs() {
  $('#tabs').innerHTML = CATEGORIAS.map(c => `<button class="tab ${c.id === estado.tab ? 'activo' : ''}" data-tab="${c.id}" type="button">${c.nombre}</button>`).join('');
  $$('#tabs .tab').forEach(b => b.onclick = () => { estado.tab = b.dataset.tab; pintarCarta(); });
}
function enCarrito(id) { return estado.carrito.filter(i => i.productoId === id).reduce((s, i) => s + i.cantidad, 0); }
function pintarCarta() {
  pintarTabs();
  const cat = CATEGORIAS.find(c => c.id === estado.tab);
  const lista = estado.productos.filter(p => p.categoria === estado.tab);
  let html = `<p class="lista-intro">${esc(cat.intro)}${esDelivery ? ' · entrega a domicilio' : ''}</p>`;
  if (!lista.length) html += `<p class="lista-intro">Aún no hay platos en esta categoría.</p>`;
  lista.forEach((p, i) => {
    const n = enCarrito(p.id);
    const accion = !p.disponible
      ? `<span class="sello-agotado">AGOTADO HOY</span>`
      : (n && !tieneOpciones(p)
        ? `<span class="contador"><button type="button" data-menos="${p.id}" aria-label="Quitar uno">−</button><span>${n}</span><button type="button" data-agregar="${p.id}" aria-label="Agregar uno">+</button></span>`
        : `<button class="btn-mas" type="button" data-agregar="${p.id}" aria-label="Agregar ${esc(p.nombre)}">+</button>`);
    html += `<article class="item ${p.disponible ? '' : 'agotado'}">
      ${fotoPlato(p)}
      <div class="item-info">
        <span class="item-num">N.º ${String(i + 1).padStart(2, '0')}${n ? ' · en tu pedido: ' + n : ''}</span>
        <h2 class="item-nombre">${esc(p.nombre)}</h2>
        <p class="item-desc">${esc(p.descripcion || '')}</p>
        <div class="item-pie"><span class="precio">${soles(p.precio)}</span><span class="puntos"></span>${accion}</div>
      </div>
    </article>`;
  });
  $('#lista').innerHTML = html;
  $$('[data-agregar]', $('#lista')).forEach(b => b.onclick = () => agregarClick(b.dataset.agregar));
  $$('[data-menos]', $('#lista')).forEach(b => b.onclick = () => quitarUno(b.dataset.menos));
  pintarBarra();
}
function pintarBarra() {
  const n = cantidadTotal();
  $('#barra').classList.toggle('oculto', !n);
  $('#barra-n').textContent = n;
  $('#barra-total').textContent = soles(subtotal());
  $('#pill').textContent = 'PEDIDO · ' + n;
  $('#pill').classList.toggle('lleno', n > 0);
}
$('#barra').onclick = () => ir('pedido');
$('#pill').onclick = () => ir('pedido');

const tieneOpciones = p => p.opciones && (p.opciones.parte || p.opciones.guarnicion || p.opciones.cremas);
function agregarClick(id) {
  const p = estado.productos.find(x => x.id === id);
  if (!p || !p.disponible) return;
  if (tieneOpciones(p)) return abrirPersonalizar(p);
  agregarAlCarrito({ productoId: p.id, nombre: p.nombre, precio: p.precio, color: p.color, imagen: p.imagen || '', cantidad: 1 });
  aviso(p.nombre + ' agregado a tu pedido');
}
function quitarUno(id) {
  const it = [...estado.carrito].reverse().find(i => i.productoId === id);
  if (!it) return;
  it.cantidad--;
  if (it.cantidad <= 0) estado.carrito = estado.carrito.filter(i => i !== it);
  guardarCarrito(); pintarCarta();
}
function claveItem(i) { return [i.productoId, i.parte || '', i.guarnicion || '', (i.cremas || []).join('|'), i.nota || ''].join('~'); }
function agregarAlCarrito(item) {
  const k = claveItem(item);
  const igual = estado.carrito.find(i => claveItem(i) === k);
  if (igual) igual.cantidad += item.cantidad; else estado.carrito.push({ ...item, uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 5) });
  guardarCarrito();
  if (!$('#v-carta').classList.contains('oculto')) pintarCarta();
}

// ---------- PERSONALIZAR (1.3) ----------
function abrirPersonalizar(p, editar) {
  const sel = editar ? { parte: editar.parte || '', guarnicion: editar.guarnicion || (p.opciones.guarnicion ? GUARNICIONES[0] : ''), cremas: [...(editar.cremas || [])], nota: editar.nota || '', cantidad: editar.cantidad }
    : { parte: '', guarnicion: p.opciones.guarnicion ? GUARNICIONES[0] : '', cremas: [], nota: '', cantidad: 1 };
  ocultarAviso();
  const fondo = document.createElement('div');
  fondo.className = 'fondo';
  document.body.appendChild(fondo);
  const cerrar = () => fondo.remove();
  fondo.onclick = e => { if (e.target === fondo) cerrar(); };
  const valido = () => !p.opciones.parte || !!sel.parte;
  function pintar() {
    const chips = (lista, actual, tipo) => `<div class="chips">${lista.map(x => {
      const agot = tipo === 'cremas' && x === 'Golf';
      const on = Array.isArray(actual) ? actual.includes(x) : actual === x;
      return `<button type="button" class="chip ${on ? 'activo' : ''} ${agot ? 'agotado' : ''}" data-t="${tipo}" data-v="${esc(x)}" ${agot ? 'disabled title="Agotado hoy"' : ''}>${esc(x)}</button>`;
    }).join('')}</div>`;
    let h = `<div class="hoja-agarre"></div>
      <div class="pers-cab">${fotoPlato(p)}<div><h2 class="titulo" style="font-size:34px">${esc(editar ? 'Editar · ' + p.nombre : p.nombre)}</h2><span class="precio" style="font-size:18px">${soles(p.precio)}</span></div></div>
      <p class="item-desc">${esc(p.descripcion || '')}</p>`;
    if (p.opciones.parte) h += `<div class="seccion-t"><h3>Elige la parte</h3><small class="${sel.parte ? 'ok' : 'falta'}">${sel.parte ? 'listo' : 'obligatorio'}</small></div>${chips(PARTES, sel.parte, 'parte')}`;
    if (p.opciones.parte && !sel.parte) h += `<small style="color:var(--error);font-weight:500;font-size:12px">Elige pecho o pierna para continuar</small>`;
    if (p.opciones.guarnicion) h += `<div class="seccion-t"><h3>Guarnición</h3><small>elige 1</small></div>${chips(GUARNICIONES, sel.guarnicion, 'guarnicion')}`;
    if (p.opciones.cremas) h += `<div class="seccion-t"><h3>Cremas</h3><small>hasta ${MAX_CREMAS} · ${sel.cremas.length}/${MAX_CREMAS}</small></div>${chips(CREMAS, sel.cremas, 'cremas')}`;
    h += `<div class="seccion-t"><h3>Nota para cocina</h3><small>opcional</small></div>
      <div class="campo"><input id="p-nota" maxlength="80" placeholder="Ej.: sin sal en las papas" value="${esc(sel.nota)}"></div>
      <div class="pie-hoja">
        <span class="contador"><button type="button" id="p-menos">−</button><span>${sel.cantidad}</span><button type="button" id="p-mas">+</button></span>
        <button class="btn btn-entre" id="p-ok" type="button" ${valido() ? '' : 'disabled'}>${valido() ? (editar ? 'Guardar cambios' : 'Agregar') : 'Elige la parte'}<span class="mono">${valido() ? soles(p.precio * sel.cantidad) : ''}</span></button>
      </div>`;
    const hoja = fondo.firstChild || document.createElement('div');
    hoja.className = 'hoja';
    hoja.innerHTML = h;
    if (!fondo.firstChild) fondo.appendChild(hoja);
    $$('.chip', hoja).forEach(c => c.onclick = () => {
      const t = c.dataset.t, v = c.dataset.v;
      if (t === 'cremas') {
        if (sel.cremas.includes(v)) sel.cremas = sel.cremas.filter(x => x !== v);
        else if (sel.cremas.length < MAX_CREMAS) sel.cremas.push(v);
        else aviso('Puedes elegir hasta ' + MAX_CREMAS + ' cremas', 'info');
      } else sel[t] = sel[t] === v && t === 'parte' ? '' : v;
      sel.nota = $('#p-nota', hoja).value;
      pintar();
    });
    $('#p-menos', hoja).onclick = () => { sel.nota = $('#p-nota', hoja).value; if (sel.cantidad > 1) { sel.cantidad--; pintar(); } };
    $('#p-mas', hoja).onclick = () => { sel.nota = $('#p-nota', hoja).value; if (sel.cantidad < 20) { sel.cantidad++; pintar(); } };
    $('#p-ok', hoja).onclick = () => {
      if (!valido()) return;
      const item = { productoId: p.id, nombre: p.nombre, precio: p.precio, color: p.color, imagen: p.imagen || '', cantidad: sel.cantidad, parte: sel.parte, guarnicion: sel.guarnicion, cremas: sel.cremas, nota: $('#p-nota', hoja).value.trim() };
      if (editar) { estado.carrito = estado.carrito.filter(i => i.uid !== editar.uid); guardarCarrito(); }
      agregarAlCarrito(item);
      cerrar();
      if (editar) { pintarPedido(); aviso('Cambios guardados'); }
      else aviso(p.nombre + ' agregado a tu pedido');
    };
  }
  pintar();
}

// ---------- MI PEDIDO (1.4) ----------
function filaTotales() {
  let h = `<div class="tot-fila"><span>Subtotal</span><span>${soles(subtotal())}</span></div>`;
  if (envio) h += `<div class="tot-fila"><span>Envío</span><span>${soles(envio)}</span></div>`;
  return h + `<div class="tot-total"><span>TOTAL</span><span>${soles(total())}</span></div>`;
}
function pintarPedido() {
  const n = cantidadTotal();
  $('#ped-sub').textContent = n ? n + (n === 1 ? ' plato' : ' platos') + ' · revisa antes de enviar' : '';
  if (!n) {
    $('#ped-cuerpo').innerHTML = `<div class="vacio"><div class="plato-vacio">0</div><h2 class="titulo">Tu pedido está vacío</h2><p>¿qué tal un 1/4 de pollo a la brasa?</p></div>`;
    $('#ped-pie').innerHTML = `<button class="btn" type="button" id="ver-carta">Ver la carta</button>`;
    $('#ver-carta').onclick = () => ir('carta');
    return;
  }
  $('#ped-cuerpo').innerHTML = estado.carrito.map(i => {
    const p = estado.productos.find(x => x.id === i.productoId) || i;
    const det = detalleItem(i);
    return `<div class="fila-ped">
      ${fotoPlato({ ...p, nombre: i.nombre })}
      <div class="fila-ped-info"><b>${esc(i.nombre)}</b>${det ? `<small>${esc(det)}</small>` : ''}${i.nota ? `<small class="nota">Nota: ${esc(i.nota)}</small>` : ''}
        <div style="display:flex;gap:14px;margin-top:2px">${tieneOpciones(p) ? `<button class="enlace" type="button" data-editar="${i.uid}">Editar</button>` : ''}<button class="enlace enlace-rojo" type="button" data-quitar="${i.uid}">Quitar</button></div></div>
      <div class="fila-ped-der"><span class="mono">${soles(i.precio * i.cantidad)}</span>
        <span class="contador"><button type="button" data-dec="${i.uid}">−</button><span>${i.cantidad}</span><button type="button" data-inc="${i.uid}">+</button></span></div>
    </div>`;
  }).join('') + `<div class="totales" style="margin-top:8px">${filaTotales()}</div>` + (esDelivery ? avisoTiempo() : '');
  $('#ped-pie').innerHTML = esDelivery
    ? `<button class="btn" type="button" id="ped-ok">Continuar con la entrega</button>`
    : `<button class="btn btn-importante" type="button" id="ped-ok">Enviar pedido a cocina</button><p class="nota-pie">Pagas en caja al terminar</p>`;
  $('#ped-ok').onclick = () => esDelivery ? ir('datos') : confirmar();
  const buscar = uid => estado.carrito.find(i => i.uid === uid);
  $$('[data-inc]').forEach(b => b.onclick = () => { const i = buscar(b.dataset.inc); if (i.cantidad < 20) { i.cantidad++; guardarCarrito(); pintarPedido(); } });
  $$('[data-dec]').forEach(b => b.onclick = () => { const i = buscar(b.dataset.dec); if (i.cantidad > 1) { i.cantidad--; guardarCarrito(); pintarPedido(); } else quitar(i); });
  $$('[data-quitar]').forEach(b => b.onclick = () => quitar(buscar(b.dataset.quitar)));
  $$('[data-editar]').forEach(b => b.onclick = () => { const i = buscar(b.dataset.editar); const p = estado.productos.find(x => x.id === i.productoId); if (p) abrirPersonalizar(p, i); });
}
function quitar(item) {
  const pos = estado.carrito.indexOf(item);
  estado.carrito.splice(pos, 1);
  guardarCarrito(); pintarPedido();
  aviso(item.nombre + ' quitado de tu pedido', 'ok', { texto: 'Deshacer', fn: () => { estado.carrito.splice(pos, 0, item); guardarCarrito(); pintarPedido(); } });
}

// ---------- DATOS DE ENTREGA (delivery) ----------
const CAMPOS = ['nombre', 'telefono', 'direccion', 'referencia'];
function pintarDatos() {
  CAMPOS.forEach(c => { const el = $('#f-' + c); if (!el.value && estado.cliente[c]) el.value = estado.cliente[c]; });
  $('#datos-tot').innerHTML = filaTotales();
}
function validarDatos() {
  const v = Object.fromEntries(CAMPOS.map(c => [c, $('#f-' + c).value.trim()]));
  const errores = {};
  if (v.nombre.length < 3) errores.nombre = 'Escribe el nombre de quien recibe';
  if (!/^9\d{8}$/.test(v.telefono.replace(/\s/g, ''))) errores.telefono = 'Ingresa un celular de 9 dígitos que empiece con 9';
  if (v.direccion.length < 6) errores.direccion = 'Escribe tu dirección completa';
  $$('#form-datos .campo').forEach(c => {
    const k = c.dataset.c, ay = $('.ayuda', c);
    if (!ay.dataset.base) ay.dataset.base = ay.textContent;
    c.classList.toggle('error', !!errores[k]);
    ay.textContent = errores[k] || ay.dataset.base;
  });
  return Object.keys(errores).length ? null : v;
}
$('#btn-datos').onclick = () => {
  const v = validarDatos();
  if (!v) { aviso('Revisa los datos marcados en rojo', 'error'); return; }
  estado.cliente = v;
  localStorage.setItem('sapc_cliente', JSON.stringify(v));
  ir('pago');
};
CAMPOS.forEach(c => $('#f-' + c).addEventListener('input', () => { const campo = $('#f-' + c).closest('.campo'); if (campo.classList.contains('error')) validarDatos(); }));

// ---------- PAGO SIMULADO (el acta excluye pagos reales) ----------
function pintarPago() {
  const op = (id, titulo, det, letra) => `<button type="button" class="opcion ${estado.pago === id ? 'activa' : ''}" data-pago="${id}"><span class="opcion-icono">${letra}</span><span class="opcion-txt"><b>${titulo}</b><small>${det}</small></span><span class="radio"></span></button>`;
  let h = op('efectivo', 'Efectivo contra entrega', 'Paga al recibir tu pedido', 'S/');
  if (estado.pago === 'efectivo') {
    const paga = Number(estado.pagaCon || 0);
    const vuelto = paga > total() ? 'Llevaremos tu vuelto: ' + soles(paga - total()) : 'Opcional: así llevamos el vuelto exacto';
    h += `<div class="campo"><label for="f-paga">¿Con cuánto pagas?</label><input id="f-paga" inputmode="decimal" placeholder="Ej.: 100" value="${esc(estado.pagaCon)}"><span class="ayuda" id="vuelto">${vuelto}</span></div>`;
  }
  h += op('yape', 'Yape / Plin', 'Pago simulado para la demostración', 'Y');
  if (estado.pago === 'yape') h += `<div class="caja-info" style="text-align:center"><div class="qr-sim">${qrSimulado()}</div>Escanea con Yape y luego toca “Ya pagué”<br><span class="mono" style="font-size:11px;color:var(--gris)">PAGO SIMULADO · NO SE COBRA DINERO REAL</span></div>`;
  h += op('tarjeta', 'Tarjeta', 'Pago simulado: se cobra al entregar con POS', 'T');
  h += `<div class="totales">${filaTotales()}</div>` + avisoTiempo();
  $('#pago-cuerpo').innerHTML = h;
  $('#btn-pagar').textContent = estado.pago === 'yape' ? 'Ya pagué · hacer pedido' : 'Hacer pedido · ' + soles(total());
  $$('[data-pago]').forEach(b => b.onclick = () => { estado.pago = b.dataset.pago; pintarPago(); });
  const f = $('#f-paga');
  if (f) f.oninput = () => { estado.pagaCon = f.value.replace(/[^\d.]/g, ''); const paga = Number(estado.pagaCon || 0); $('#vuelto').textContent = paga > total() ? 'Llevaremos tu vuelto: ' + soles(paga - total()) : (paga ? 'El monto es menor al total' : 'Opcional: así llevamos el vuelto exacto'); };
}
function qrSimulado() { let s = ''; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const esq = (x < 3 && y < 3) || (x > 8 && y < 3) || (x < 3 && y > 8); s += `<i class="${esq || (x * 7 + y * 13 + x * y) % 3 === 0 ? '' : 'b'}"></i>`; } return s; }
$('#btn-pagar').onclick = () => {
  if (estado.pago === 'efectivo' && estado.pagaCon && Number(estado.pagaCon) < total()) { aviso('El monto con el que pagas es menor al total', 'error'); return; }
  confirmar();
};

// ---------- CONFIRMAR Y ENVIAR (1.5) ----------
function confirmar() {
  if (!estado.carrito.length) return;
  ocultarAviso();
  const fondo = document.createElement('div');
  fondo.className = 'fondo';
  const lineas = estado.carrito.map(i => `<div class="tot-fila" style="color:var(--carbon)"><span>${i.cantidad} × ${esc(i.nombre)}</span><span>${soles(i.precio * i.cantidad)}</span></div>`).join('');
  fondo.innerHTML = `<div class="hoja"><div class="hoja-agarre"></div>
    <h2 class="titulo" style="font-size:38px">¿Enviamos tu pedido?</h2>
    <span class="sub">${esDelivery ? 'Delivery a ' + esc(estado.cliente.direccion || '') : 'Mesa ' + String(mesa).padStart(2, '0') + ' · llegará directo a caja y cocina'}</span>
    ${lineas}
    <div class="totales">${filaTotales()}</div>
    ${esDelivery ? `<span class="sub">Sale a reparto en unos ${estimado()} min</span>` : ''}
    <button class="btn btn-importante" type="button" id="c-si">Sí, enviar a cocina</button>
    <button class="btn btn-fantasma" type="button" id="c-no">Revisar de nuevo</button></div>`;
  document.body.appendChild(fondo);
  fondo.onclick = e => { if (e.target === fondo) fondo.remove(); };
  $('#c-no', fondo).onclick = () => fondo.remove();
  $('#c-si', fondo).onclick = async () => {
    if (!navigator.onLine) { aviso('Sin conexión. Vuelve a intentarlo cuando regrese la señal.', 'error'); return; }
    const b = $('#c-si', fondo);
    b.disabled = true; b.textContent = 'Enviando a cocina…';
    try {
      const pedido = {
        tipo: esDelivery ? 'delivery' : 'mesa',
        mesa: esDelivery ? '' : mesa,
        items: estado.carrito.map(({ productoId, nombre, precio, cantidad, parte = '', guarnicion = '', cremas = [], nota = '' }) => ({ productoId, nombre, precio, cantidad, parte, guarnicion, cremas, nota })),
        subtotal: Math.round(subtotal() * 100) / 100,
        envio,
        total: Math.round(total() * 100) / 100,
        cliente: esDelivery ? estado.cliente : null,
        pago: esDelivery ? { metodo: estado.pago, pagaCon: Number(estado.pagaCon || 0) } : { metodo: 'caja', pagaCon: 0 },
        estimadoMin: esDelivery ? estimado() : null
      };
      const r = await crearPedido(pedido);
      estado.carrito = []; guardarCarrito();
      fondo.remove();
      const q = new URLSearchParams(esDelivery ? { modo: 'delivery' } : { mesa });
      q.set('pedido', r.id);
      history.replaceState(null, '', 'carta.html?' + q.toString());
      seguir(r.id);
    } catch (e) {
      console.error(e);
      b.disabled = false; b.textContent = 'Reintentar envío';
      aviso('No se pudo enviar el pedido. Revisa tu conexión y vuelve a intentar.', 'error');
    }
  };
}

// ---------- SEGUIMIENTO EN TIEMPO REAL ----------
let cancelarSeg = null;
let ultimoPedido = null;
setInterval(() => { if (ultimoPedido && !$('#v-seg').classList.contains('oculto')) pintarSeguimiento(ultimoPedido); }, 30000);
function textoTiempo(p) {
  if (p.tipo !== 'delivery' || !p.estimadoMin) return '';
  if (p.estado === 'listo' || p.estado === 'entregado') return `<div class="caja-info tiempo-est"><b>Salió a reparto a las ${hora(p.t_listo || p.actualizado)}</b></div>`;
  const sale = p.creado + p.estimadoMin * 60000;
  const faltan = Math.round((sale - Date.now()) / 60000);
  const detalle = faltan > 0 ? `faltan unos ${faltan} min` : 'está por salir, gracias por esperar';
  return `<div class="caja-info tiempo-est"><b>Sale a reparto aprox. a las ${horaMas(p.creado, p.estimadoMin)}</b><br>${detalle} · tiempo estimado ${p.estimadoMin} min desde que lo recibimos</div>`;
}
function seguir(id) {
  VISTAS.forEach(x => $('#v-' + x).classList.toggle('oculto', x !== 'seg'));
  window.scrollTo(0, 0);
  if (cancelarSeg) cancelarSeg();
  let anterior = null;
  cancelarSeg = escucharPedido(id, p => {
    if (!p) { $('#v-seg').innerHTML = `<div class="vacio"><h2 class="titulo">Pedido no encontrado</h2><button class="btn" id="seg-volver" type="button" style="max-width:280px">Ver la carta</button></div>`; $('#seg-volver').onclick = volverACarta; return; }
    if (anterior && anterior !== p.estado) {
      const msg = { cocina: 'Tu pedido pasó a cocina', listo: p.tipo === 'delivery' ? 'Tu pedido salió a reparto' : '¡Tu pedido está listo!', entregado: '¡Buen provecho!' }[p.estado];
      if (msg) aviso(msg, p.estado === 'cocina' ? 'info' : 'ok');
      if (navigator.vibrate) navigator.vibrate(120);
    }
    if (anterior === p.estado && ultimoPedido && ultimoPedido.estimadoMin !== p.estimadoMin && p.estimadoMin) aviso('Nueva hora estimada: ' + horaMas(p.creado, p.estimadoMin), 'info');
    anterior = p.estado;
    ultimoPedido = p;
    pintarSeguimiento(p);
  }, () => aviso('No se pudo cargar el estado. Revisa tu conexión.', 'error'));
}
function pintarSeguimiento(p) {
  const del = p.tipo === 'delivery';
  const titulares = { nuevo: 'Recibido en caja', cocina: 'Tu pollo está en la brasa', listo: del ? 'Va en camino a tu casa' : '¡Listo! Te lo llevamos a la mesa', entregado: '¡Buen provecho!' };
  const nombres = { nuevo: 'Recibido', cocina: 'En cocina', listo: del ? 'Listo · salió a reparto' : 'Listo', entregado: 'Entregado' };
  const idx = ORDEN_ESTADOS.indexOf(p.estado);
  const pasos = ORDEN_ESTADOS.map((e, i) => {
    const clase = i < idx || (p.estado === 'entregado' && i === idx) ? 'hecho' : i === idx ? 'actual' : 'pendiente';
    const t = e === 'nuevo' ? p.creado : p['t_' + e];
    return `<div class="paso ${clase}"><span class="paso-m">${clase === 'hecho' ? '✓' : i + 1}</span><div><b>${nombres[e]}</b><small>${t ? hora(t) : '—'}</small></div></div>`;
  }).join('');
  const info = del ? `Entrega en ${esc(p.cliente?.direccion || '')} · Total ${soles(p.total)} · ${p.pago?.metodo === 'efectivo' ? 'pagas en efectivo' : 'pago simulado'}` : `Pagas en caja al terminar · Total ${soles(p.total)}`;
  const items = (p.items || []).map(i => `<div class="tot-fila" style="color:var(--carbon)"><span>${i.cantidad} × ${esc(i.nombre)}${detalleItem(i) ? `<br><small style="color:var(--gris)">${esc(detalleItem(i))}</small>` : ''}</span><span>${soles(i.precio * i.cantidad)}</span></div>`).join('');
  $('#v-seg').innerHTML = `
    <section class="seg-top st-${p.estado}">
      <div class="cabecera-fila"><span class="marca">La Brasa</span><span class="badge">${del ? 'DELIVERY' : 'MESA ' + String(p.mesa).padStart(2, '0')}</span></div>
      <span class="mono" style="margin-top:12px;font-size:14px">PEDIDO</span>
      <span class="titulo seg-codigo">${codigoTexto(p.codigo)}</span>
      <span class="seg-titular">${titulares[p.estado] || ''}</span>
    </section>
    <div class="cuerpo" style="padding-top:20px">
      <h3 class="titulo" style="font-size:20px;font-weight:700">Estado del pedido</h3>
      ${textoTiempo(p)}
      <div class="pasos">${pasos}</div>
      <div class="caja-info">${info}</div>
      <details><summary style="font-weight:600;cursor:pointer;padding:6px 0">Ver detalle del pedido</summary><div style="display:flex;flex-direction:column;gap:8px;padding-top:8px">${items}</div></details>
    </div>
    <div class="pie">${del ? (p.estado === 'entregado' ? '<button class="btn" type="button" id="seg-nuevo">Hacer otro pedido</button>' : '') : '<button class="btn btn-sec" type="button" id="seg-nuevo">Pedir algo más</button>'}</div>`;
  const b = $('#seg-nuevo');
  if (b) b.onclick = volverACarta;
}
function volverACarta() {
  if (cancelarSeg) { cancelarSeg(); cancelarSeg = null; }
  ultimoPedido = null;
  const q = esDelivery ? 'modo=delivery' : 'mesa=' + mesa;
  history.replaceState(null, '', 'carta.html?' + q);
  ir('carta');
}

// ---------- inicio ----------
escucharProductos(lista => {
  estado.productos = lista;
  // limpia del carrito los platos que ya no existen o se agotaron
  const antes = estado.carrito.length;
  estado.carrito = estado.carrito.filter(i => { const p = lista.find(x => x.id === i.productoId); return p && p.disponible; });
  if (estado.carrito.length !== antes) { guardarCarrito(); aviso('Un plato de tu pedido se agotó y fue retirado', 'info'); }
  if (!$('#v-carta').classList.contains('oculto')) pintarCarta();
  if (!$('#v-pedido').classList.contains('oculto')) pintarPedido();
}, () => { $('#lista').innerHTML = '<p class="lista-intro">No se pudo cargar la carta. Revisa tu conexión.</p>'; });

if (pedidoUrl) seguir(pedidoUrl); else ir('carta');
