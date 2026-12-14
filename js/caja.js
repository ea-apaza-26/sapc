// SAPC · Recepción (caja): login, pedidos en vivo, estados, alerta, ticket, carta y QR de mesas
import { NEGOCIO } from './config.js';
import { MODO, iniciarSesion, cerrarSesion, alCambiarSesion, escucharPedidos, cambiarEstado, actualizarPedido, escucharProductos, guardarProducto, cargarCartaInicial } from './datos.js';
import { CATEGORIAS, ESTADOS, ORDEN_ESTADOS, $, $$, esc, soles, codigoTexto, hora, hace, fotoPlato, detalleItem, aviso, horaMas } from './comun.js';

let usuario = null;
let pedidos = [];
let productos = [];
let filtro = 'todos';
let sonido = localStorage.getItem('sapc_sonido') !== 'no';
let conocidos = null; // ids ya vistos, para detectar pedidos nuevos
let recientes = new Set();
let cancelar = [];
let tabAdmin = 'pollos';

if (MODO === 'demo') $('#demo-nota').classList.remove('oculto');

// ---------- 2.1 LOGIN ----------
$('#form-login').onsubmit = async e => {
  e.preventDefault();
  activarAudio();
  const b = $('#btn-login');
  b.disabled = true; b.textContent = 'Ingresando…';
  $('#login-error').classList.add('oculto');
  $('#campo-clave').classList.remove('error');
  try { await iniciarSesion($('#l-email').value, $('#l-clave').value); }
  catch (err) {
    $('#login-error').classList.remove('oculto');
    $('#campo-clave').classList.add('error');
    $('.ayuda', $('#campo-clave')).textContent = 'Revisa tu contraseña e inténtalo de nuevo';
  }
  b.disabled = false; b.textContent = 'Ingresar';
};
$('#btn-salir').onclick = () => { if (confirm('¿Cerrar sesión? Los pedidos seguirán guardándose.')) cerrarSesion(); };

// ---------- navegación ----------
function mostrar(sec) {
  ['pedidos', 'carta', 'mesas'].forEach(s => $('#s-' + s).classList.toggle('oculto', s !== sec));
  $$('.nav[data-sec]').forEach(n => n.classList.toggle('activo', n.dataset.sec === sec));
  if (sec === 'carta') pintarCarta();
  if (sec === 'mesas') pintarMesas();
}
$$('.nav[data-sec]').forEach(n => n.onclick = () => mostrar(n.dataset.sec));

// ---------- 3.1 ALERTA SONORA ----------
let ctx = null;
function activarAudio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) {} }
function sonar() {
  if (!sonido) return;
  activarAudio();
  if (!ctx) return;
  [0, 0.25, 0.5].forEach((t, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = i === 2 ? 1175 : 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.24);
  });
}
function pintarBotonSonido(sonando) {
  const b = $('#btn-sonido');
  b.textContent = sonando ? 'SONANDO · NUEVO PEDIDO' : sonido ? 'SONIDO ACTIVO' : 'SONIDO APAGADO';
  b.classList.toggle('sonando', !!sonando);
  b.classList.toggle('apagada', !sonido && !sonando);
}
$('#btn-sonido').onclick = () => { sonido = !sonido; localStorage.setItem('sapc_sonido', sonido ? 'si' : 'no'); activarAudio(); pintarBotonSonido(); if (sonido) sonar(); };
pintarBotonSonido();
document.addEventListener('click', activarAudio, { once: true });

function detectarNuevos() {
  const ids = new Set(pedidos.map(p => p.id));
  if (conocidos) {
    const nuevos = pedidos.filter(p => !conocidos.has(p.id) && p.estado === 'nuevo');
    if (nuevos.length) {
      nuevos.forEach(p => { recientes.add(p.id); setTimeout(() => recientes.delete(p.id), 6000); });
      const p = nuevos[0];
      sonar();
      pintarBotonSonido(true);
      setTimeout(() => pintarBotonSonido(false), 3000);
      aviso('Nuevo pedido · ' + nombrePedido(p) + ' · ' + codigoTexto(p.codigo), 'info');
    }
  }
  conocidos = ids;
}

// ---------- 2.2 PANEL DE PEDIDOS (ordenado por N.º de mesa) ----------
const nombrePedido = p => p.tipo === 'delivery' ? 'Delivery · ' + (p.cliente?.nombre || '').split(' ')[0] : 'Mesa ' + p.mesa;
const ordenMesa = (a, b) => {
  const ka = a.tipo === 'delivery' ? 1000 : Number(a.mesa) || 999, kb = b.tipo === 'delivery' ? 1000 : Number(b.mesa) || 999;
  return ka - kb || a.creado - b.creado;
};
const ACCION = { nuevo: ['Enviar a cocina', 'btn'], cocina: ['Marcar listo', 'btn btn-mostaza'], listo: ['Marcar entregado', 'btn btn-hoja'] };
const SIGUIENTE = { nuevo: 'cocina', cocina: 'listo', listo: 'entregado' };

function pintarFiltros() {
  const ops = [['todos', 'Todos'], ['mesa', 'Mesa'], ['delivery', 'Delivery']];
  $('#filtros').innerHTML = ops.map(([k, t]) => `<button class="chip ${filtro === k ? 'activo' : ''}" data-f="${k}" type="button">${t}</button>`).join('');
  $$('#filtros .chip').forEach(c => c.onclick = () => { filtro = c.dataset.f; pintarTablero(); });
}
function pintarTablero() {
  pintarFiltros();
  const hoy = pedidos.length;
  const pend = pedidos.filter(p => p.estado !== 'entregado').length;
  $('#resumen-dia').textContent = `${hoy} ${hoy === 1 ? 'pedido' : 'pedidos'} en las últimas 24 h · ${pend} por atender · ordenados por N.º de mesa`;
  const vis = pedidos.filter(p => filtro === 'todos' || p.tipo === filtro);
  $('#tablero').innerHTML = ORDEN_ESTADOS.map(est => {
    let lista = vis.filter(p => p.estado === est).sort(ordenMesa);
    if (est === 'entregado') lista = lista.sort((a, b) => (b.actualizado || 0) - (a.actualizado || 0)).slice(0, 8);
    const tarjetas = lista.map(p => {
      const resumen = (p.items || []).map(i => i.cantidad + ' × ' + esc(i.nombre)).join('<br>');
      const tiempo = est === 'nuevo' ? hace(p.creado) : est === 'cocina' ? 'En cocina desde ' + hora(p.t_cocina || p.actualizado) : est === 'listo' ? 'Listo ' + hace(p.t_listo || p.actualizado) : 'Entregado ' + hora(p.t_entregado || p.actualizado);
      const salida = p.tipo === 'delivery' && p.estimadoMin && (est === 'nuevo' || est === 'cocina') ? `<span class="tiempo">Sale aprox. ${horaMas(p.creado, p.estimadoMin)}</span>` : '';
      const acc = ACCION[est];
      return `<div class="tarjeta t-${est} ${recientes.has(p.id) ? 'recien' : ''}" data-abrir="${p.id}" role="button" tabindex="0">
        <div class="tarjeta-cab"><b>${esc(nombrePedido(p))}</b><small>${codigoTexto(p.codigo)}</small></div>
        ${p.tipo === 'delivery' ? `<span class="etq etq-delivery" style="align-self:flex-start">Delivery</span>` : ''}
        <p>${resumen}</p>
        <span class="tiempo">${tiempo}</span>
        ${salida}
        ${acc ? `<button class="${acc[1]}" type="button" data-accion="${p.id}">${acc[0]}</button>` : ''}
      </div>`;
    }).join('') || `<div class="vacio-col">Sin pedidos</div>`;
    return `<div class="columna col-${est}"><div class="columna-cab"><h3>${ESTADOS[est].caja}</h3><span>${lista.length}</span></div>${tarjetas}</div>`;
  }).join('');
  $$('[data-abrir]').forEach(t => t.onclick = e => { if (!e.target.closest('[data-accion]')) abrirDetalle(t.dataset.abrir); });
  $$('[data-accion]').forEach(b => b.onclick = () => avanzar(b.dataset.accion));
}
setInterval(() => { if (usuario && !$('#s-pedidos').classList.contains('oculto')) pintarTablero(); }, 30000);

// ---------- 2.3 GESTOR DE ESTADOS ----------
async function avanzar(id) {
  const p = pedidos.find(x => x.id === id);
  if (!p || !SIGUIENTE[p.estado]) return;
  const sig = SIGUIENTE[p.estado];
  try {
    await cambiarEstado(id, sig);
    if (sig === 'cocina') imprimirTicket(p);
    aviso(nombrePedido(p) + ' · ' + ESTADOS[sig].nombre.toLowerCase(), sig === 'cocina' ? 'info' : 'ok');
  } catch (e) { aviso('No se pudo actualizar: ' + (e.message || e), 'error'); }
}

function abrirDetalle(id) {
  const p = pedidos.find(x => x.id === id);
  if (!p) return;
  const fondo = document.createElement('div');
  fondo.className = 'modal-fondo derecha';
  const lineas = (p.items || []).map(i => `<div class="linea-ped"><div><span>${i.cantidad} × ${esc(i.nombre)}</span><span>${soles(i.precio * i.cantidad)}</span></div>${detalleItem(i) ? `<small>${esc(detalleItem(i))}</small>` : ''}${i.nota ? `<small class="nota">Nota: ${esc(i.nota)}</small>` : ''}</div>`).join('');
  const cliente = p.tipo === 'delivery' && p.cliente ? `<div class="caja-info"><b>${esc(p.cliente.nombre)}</b> · ${esc(p.cliente.telefono)}<br>${esc(p.cliente.direccion)}${p.cliente.referencia ? '<br><i>' + esc(p.cliente.referencia) + '</i>' : ''}<br>Pago: ${esc(p.pago?.metodo || '')}${p.pago?.pagaCon ? ' · paga con ' + soles(p.pago.pagaCon) : ''}</div>` : '';
  const acc = ACCION[p.estado];
  fondo.innerHTML = `<div class="modal">
    <div class="modal-cab"><div style="display:flex;gap:8px;align-items:center"><span class="etq etq-${p.estado}">${ESTADOS[p.estado].nombre}</span><span class="mono" style="color:var(--gris);font-size:13px">${codigoTexto(p.codigo)}</span></div><button class="cerrar-x" type="button" aria-label="Cerrar">×</button></div>
    <h2 class="titulo" style="font-size:60px">${esc(nombrePedido(p))}</h2>
    <span class="marca" style="color:var(--gris)">recibido ${hora(p.creado)} · ${p.tipo === 'delivery' ? 'vía web' : 'vía QR'}</span>
    ${cliente}
    ${p.tipo === 'delivery' && p.estimadoMin && (p.estado === 'nuevo' || p.estado === 'cocina') ? `<div class="caja-info" style="display:flex;align-items:center;gap:10px"><span style="flex:1"><b>Salida a reparto: ${horaMas(p.creado, p.estimadoMin)}</b><br>Tiempo estimado: ${p.estimadoMin} min · el cliente lo ve en su celular</span><button class="btn btn-sec btn-chico" type="button" data-min="-5">−5</button><button class="btn btn-sec btn-chico" type="button" data-min="5">+5</button></div>` : ''}
    <div>${lineas}</div>
    ${p.envio ? `<div class="tot-fila"><span>Envío</span><span>${soles(p.envio)}</span></div>` : ''}
    <div class="tot-total"><span>TOTAL</span><span>${soles(p.total)}</span></div>
    <span class="espacio"></span>
    ${acc ? `<button class="${acc[1]}" type="button" id="d-accion">${p.estado === 'nuevo' ? 'Enviar a cocina e imprimir ticket' : acc[0]}</button>` : ''}
    ${p.estado !== 'nuevo' ? `<button class="btn btn-sec" type="button" id="d-ticket">Reimprimir ticket</button>` : ''}
    <button class="btn btn-fantasma" type="button" id="d-cerrar">Cerrar</button>
  </div>`;
  document.body.appendChild(fondo);
  const cerrar = () => fondo.remove();
  fondo.onclick = e => { if (e.target === fondo) cerrar(); };
  $('.cerrar-x', fondo).onclick = cerrar;
  $('#d-cerrar', fondo).onclick = cerrar;
  if ($('#d-accion', fondo)) $('#d-accion', fondo).onclick = () => { cerrar(); avanzar(p.id); };
  if ($('#d-ticket', fondo)) $('#d-ticket', fondo).onclick = () => imprimirTicket(p);
  $$('[data-min]', fondo).forEach(b => b.onclick = async () => {
    const nuevo = Math.max(5, Math.min(120, (p.estimadoMin || 20) + Number(b.dataset.min)));
    try { await actualizarPedido(p.id, { estimadoMin: nuevo }); cerrar(); abrirDetalle(p.id); aviso('Nueva salida estimada: ' + horaMas(p.creado, nuevo) + ' · avisado al cliente', 'info'); }
    catch (e) { aviso('No se pudo cambiar el tiempo', 'error'); }
  });
}

// ---------- 3.2 TICKET DE COCINA (80 mm) ----------
function imprimirTicket(p) {
  const d = new Date(p.creado);
  const fecha = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + hora(p.creado);
  const items = (p.items || []).map(i => {
    const sub = [i.parte, i.guarnicion, (i.cremas || []).join(', ')].filter(Boolean).map(s => `<div class="ticket-sub">- ${esc(s)}</div>`).join('');
    return `<div class="ticket-item">${i.cantidad} x ${esc(i.nombre.toUpperCase())}</div>${sub}${i.nota ? `<div class="ticket-sub">* ${esc(i.nota.toUpperCase())}</div>` : ''}`;
  }).join('');
  $('#ticket').innerHTML = `<div class="ticket-c"><b>POLLERÍA ${esc(NEGOCIO.nombre.toUpperCase())}</b></div><div class="ticket-c">COMANDA DE COCINA</div><div class="ticket-corte"></div>
    <div class="ticket-g">${p.tipo === 'delivery' ? 'DELIVERY' : 'MESA ' + String(p.mesa).padStart(2, '0')}</div><div class="ticket-c">Pedido ${codigoTexto(p.codigo)} · ${fecha}</div><div class="ticket-corte"></div>
    ${items}<div class="ticket-corte"></div>
    ${p.tipo === 'delivery' && p.cliente ? `<div>${esc(p.cliente.nombre)} · ${esc(p.cliente.telefono)}</div><div>${esc(p.cliente.direccion)}</div>${p.estimadoMin ? `<div><b>SALIDA ESTIMADA: ${horaMas(p.creado, p.estimadoMin)}</b></div>` : ''}<div class="ticket-corte"></div>` : ''}
    <div class="ticket-c">Atendido por: ${esc((usuario?.email || '').split('@')[0])}</div>`;
  document.body.classList.remove('imprimir-qr');
  setTimeout(() => window.print(), 50);
}

// ---------- 2.4 MANTENIMIENTO DE CARTA ----------
function pintarCarta() {
  $('#tabs-admin').innerHTML = CATEGORIAS.map(c => `<button class="tab ${c.id === tabAdmin ? 'activo' : ''}" data-tab="${c.id}" type="button">${c.nombre}</button>`).join('');
  $$('#tabs-admin .tab').forEach(b => b.onclick = () => { tabAdmin = b.dataset.tab; pintarCarta(); });
  if (!productos.length) {
    $('#tabla-carta').innerHTML = `<div class="vacio-col" style="padding:32px;display:flex;flex-direction:column;gap:12px;align-items:center">La carta está vacía.<button class="btn btn-chico" id="btn-inicial" type="button">Cargar carta inicial</button></div>`;
    $('#btn-inicial').onclick = async () => { try { await cargarCartaInicial(); aviso('Carta inicial cargada'); } catch (e) { aviso('No se pudo cargar: ' + (e.message || e), 'error'); } };
    return;
  }
  const lista = productos.filter(p => p.categoria === tabAdmin);
  $('#tabla-carta').innerHTML = `<div class="tabla"><div class="tabla-fila cab"><span>Plato</span><span class="desc">Descripción</span><span>Precio</span><span>Disponible</span><span class="col-accion">Acción</span></div>
    ${lista.map(p => `<div class="tabla-fila ${p.disponible ? '' : 'apagado'}">
      <div class="plato-celda">${fotoPlato(p)}<b>${esc(p.nombre)}</b></div>
      <span class="desc">${esc(p.descripcion || '')}</span>
      <span><input class="precio-input" data-precio="${p.id}" inputmode="decimal" value="${Number(p.precio).toFixed(2)}" aria-label="Precio de ${esc(p.nombre)}"></span>
      <span><button class="interruptor ${p.disponible ? 'on' : ''}" data-disp="${p.id}" type="button" aria-label="Disponible"></button></span>
      <span class="col-accion"><button class="enlace" data-editar="${p.id}" type="button" style="font-size:14px">Editar</button></span>
    </div>`).join('') || '<div class="tabla-fila"><span>Sin platos en esta categoría</span></div>'}</div>`;
  $$('[data-disp]').forEach(b => b.onclick = async () => {
    const p = productos.find(x => x.id === b.dataset.disp);
    try { await guardarProducto({ id: p.id, disponible: !p.disponible }); aviso(p.nombre + (p.disponible ? ' desactivado · ya no aparece disponible en la carta' : ' disponible otra vez'), 'info'); }
    catch (e) { aviso('Sin permiso para cambiar la carta', 'error'); }
  });
  $$('[data-precio]').forEach(inp => inp.onchange = async () => {
    const p = productos.find(x => x.id === inp.dataset.precio);
    const v = Number(inp.value.replace(',', '.'));
    if (!(v > 0)) { inp.value = Number(p.precio).toFixed(2); aviso('Precio no válido', 'error'); return; }
    try { await guardarProducto({ id: p.id, precio: Math.round(v * 100) / 100 }); aviso('Precio actualizado · ' + p.nombre + ' ahora cuesta ' + soles(v)); }
    catch (e) { aviso('Sin permiso para cambiar la carta', 'error'); }
  });
  $$('[data-editar]').forEach(b => b.onclick = () => editarPlato(productos.find(x => x.id === b.dataset.editar)));
}
$('#btn-nuevo').onclick = () => editarPlato(null);

function editarPlato(p) {
  const nuevo = !p;
  p = p || { categoria: tabAdmin, nombre: '', descripcion: '', precio: '', disponible: true, opciones: { parte: false, guarnicion: tabAdmin === 'pollos', cremas: tabAdmin !== 'bebidas' }, color: '#C08A3E' };
  const op = p.opciones || {};
  const fondo = document.createElement('div');
  fondo.className = 'modal-fondo';
  fondo.innerHTML = `<form class="modal" novalidate>
    <div class="modal-cab"><h2 class="titulo">${nuevo ? 'Nuevo plato' : 'Editar plato'}</h2><button class="cerrar-x" type="button" aria-label="Cerrar">×</button></div>
    <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(p.nombre)}" placeholder="Chicharrón de pollo"></div>
    <div class="campo"><label>Descripción</label><input name="descripcion" value="${esc(p.descripcion || '')}" placeholder="Con papas y sarsa criolla"></div>
    <div style="display:flex;gap:12px">
      <div class="campo" style="flex:1"><label>Precio (S/)</label><input name="precio" inputmode="decimal" value="${p.precio === '' ? '' : Number(p.precio).toFixed(2)}" placeholder="20.00"></div>
      <div class="campo" style="flex:1"><label>Categoría</label><select name="categoria">${CATEGORIAS.map(c => `<option value="${c.id}" ${c.id === p.categoria ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div>
    </div>
    <div class="campo"><label>Foto (opcional)</label>
      <div style="display:flex;gap:12px;align-items:center">
        <div id="e-foto-vista">${fotoPlato(p)}</div>
        <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start">
          <label class="btn btn-sec" style="cursor:pointer">Subir foto<input type="file" id="e-archivo" accept="image/*" hidden></label>
          <button class="enlace enlace-rojo" type="button" id="e-quitar-foto">Quitar foto</button>
        </div>
      </div>
      <input name="imagen" value="${esc(p.imagen && !p.imagen.startsWith('data:') ? p.imagen : '')}" placeholder="…o pega un enlace: https://…/foto.jpg o img/foto.jpg" style="margin-top:8px">
    </div>
    <span style="font-size:13px;font-weight:600">El cliente puede elegir:</span>
    <label class="check-fila"><input type="checkbox" name="parte" ${op.parte ? 'checked' : ''}> Parte del pollo (pecho o pierna)</label>
    <label class="check-fila"><input type="checkbox" name="guarnicion" ${op.guarnicion ? 'checked' : ''}> Guarnición</label>
    <label class="check-fila"><input type="checkbox" name="cremas" ${op.cremas ? 'checked' : ''}> Cremas (hasta 3)</label>
    <label class="check-fila"><input type="checkbox" name="disponible" ${p.disponible ? 'checked' : ''}> Disponible hoy</label>
    <div class="botones"><button class="btn btn-sec" type="button" id="e-cancelar">Cancelar</button><button class="btn" type="submit">${nuevo ? 'Guardar plato' : 'Guardar cambios'}</button></div>
  </form>`;
  document.body.appendChild(fondo);
  const cerrar = () => fondo.remove();
  $('.cerrar-x', fondo).onclick = cerrar;
  $('#e-cancelar', fondo).onclick = cerrar;
  fondo.onclick = e => { if (e.target === fondo) cerrar(); };
  // Foto: se achica en el navegador y se guarda dentro del plato (no necesita plan de pago)
  let imagen = p.imagen || '';
  const verFoto = () => { $('#e-foto-vista', fondo).innerHTML = fotoPlato({ ...p, nombre: $('[name=nombre]', fondo).value || p.nombre || 'Plato', imagen }); };
  $('#e-archivo', fondo).onchange = async e => {
    const archivo = e.target.files[0]; if (!archivo) return;
    try { imagen = await achicarFoto(archivo); $('[name=imagen]', fondo).value = ''; verFoto(); aviso('Foto lista · pulsa Guardar'); }
    catch { aviso('No se pudo leer esa imagen', 'error'); }
  };
  $('#e-quitar-foto', fondo).onclick = () => { imagen = ''; $('[name=imagen]', fondo).value = ''; verFoto(); };
  $('[name=imagen]', fondo).oninput = e => { imagen = e.target.value.trim(); verFoto(); };
  $('form', fondo).onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const precio = Number(String(f.precio.value).replace(',', '.'));
    if (f.nombre.value.trim().length < 3) { aviso('Escribe el nombre del plato', 'error'); return; }
    if (!(precio > 0)) { aviso('Escribe un precio válido', 'error'); return; }
    const datos = {
      ...(nuevo ? {} : { id: p.id }),
      nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim(), precio: Math.round(precio * 100) / 100,
      categoria: f.categoria.value, imagen, disponible: f.disponible.checked,
      opciones: { parte: f.parte.checked, guarnicion: f.guarnicion.checked, cremas: f.cremas.checked },
      color: p.color || '#C08A3E',
      orden: nuevo ? productos.filter(x => x.categoria === f.categoria.value).length + 1 : p.orden
    };
    try { await guardarProducto(datos); cerrar(); tabAdmin = datos.categoria; aviso(nuevo ? datos.nombre + ' agregado · ya aparece en la carta' : 'Cambios guardados'); }
    catch (err) { aviso('Sin permiso para cambiar la carta', 'error'); }
  };
}

// Achica la foto a máx. 480 px y la convierte a JPEG liviano (~30–60 KB)
function achicarFoto(archivo, max = 480) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = mal;
    lector.onload = () => {
      const img = new Image();
      img.onerror = mal;
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.75));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

// ---------- MESAS Y QR ----------
function urlBase() { return location.href.replace(/caja\.html.*$/, ''); }
function pintarMesas() {
  const n = Number(localStorage.getItem('sapc_mesas') || NEGOCIO.mesas || 12);
  $('#n-mesas').value = n;
  $('#url-base').textContent = urlBase() + 'carta.html?mesa=N';
  let h = '';
  for (let i = 1; i <= n; i++) {
    const url = urlBase() + 'carta.html?mesa=' + i;
    h += `<div class="mesa-qr"><span class="marca">La Brasa</span><div class="qr">${qrSvg(url)}</div><b>MESA ${String(i).padStart(2, '0')}</b><small>Escanea y pide desde tu celular</small></div>`;
  }
  $('#mesas').innerHTML = h;
}
function qrSvg(texto) {
  if (!window.qrcode) return '<div class="vacio-col" style="height:100%;display:flex;align-items:center;justify-content:center">QR no disponible sin internet</div>';
  const q = window.qrcode(0, 'M');
  q.addData(texto); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
$('#n-mesas').onchange = () => { const v = Math.max(1, Math.min(99, Number($('#n-mesas').value) || 12)); localStorage.setItem('sapc_mesas', v); pintarMesas(); };
$('#btn-imprimir-qr').onclick = () => { document.body.classList.add('imprimir-qr'); window.print(); setTimeout(() => document.body.classList.remove('imprimir-qr'), 500); };

// ---------- INICIO: se ejecuta al final, cuando todo el código ya está cargado ----------
alCambiarSesion(u => {
  usuario = u;
  $('#v-login').classList.toggle('oculto', !!u);
  $('#v-panel').classList.toggle('oculto', !u);
  cancelar.forEach(f => f()); cancelar = [];
  if (!u) { conocidos = null; return; }
  $('#txt-usuario').textContent = u.email + ' · ' + (u.rol === 'admin' ? 'administrador' : 'cajero');
  $('#txt-modo').textContent = MODO === 'demo' ? 'Modo demo (este navegador)' : 'Conectado en tiempo real';
  $$('.solo-admin').forEach(b => b.classList.toggle('oculto', u.rol !== 'admin'));
  cancelar.push(escucharPedidos(lista => { pedidos = lista; detectarNuevos(); pintarTablero(); }, e => aviso('No se pudieron cargar los pedidos: ' + (e.message || e), 'error')));
  cancelar.push(escucharProductos(lista => { productos = lista; if (!$('#s-carta').classList.contains('oculto')) pintarCarta(); }));
  mostrar('pedidos');
});

