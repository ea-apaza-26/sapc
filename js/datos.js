// SAPC · capa de datos
// Usa Firebase (Firestore + Authentication) si config.js tiene los datos del proyecto.
// Si no, usa el MODO DEMO: guarda todo en este navegador y sincroniza entre pestañas.
import { firebaseConfig } from './config.js';
import { CARTA_INICIAL } from './comun.js';

const configurado = firebaseConfig && firebaseConfig.apiKey && !/PEGA_AQUI/.test(firebaseConfig.apiKey) && firebaseConfig.projectId && !/PEGA_AQUI/.test(firebaseConfig.projectId);
const forzarDemo = new URLSearchParams(location.search).has('demo');
export const MODO = configurado && !forzarDemo ? 'firebase' : 'demo';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
let fb = null; // { db, auth, fs, au }

async function firebase() {
  if (fb) return fb;
  const app = await import(SDK + 'firebase-app.js');
  const fs = await import(SDK + 'firebase-firestore.js');
  const au = await import(SDK + 'firebase-auth.js');
  const a = app.initializeApp(firebaseConfig);
  fb = { db: fs.getFirestore(a), auth: au.getAuth(a), fs, au };
  return fb;
}

// ---------------- MODO DEMO ----------------
const LS = { productos: 'sapc_productos', pedidos: 'sapc_pedidos', contador: 'sapc_contador', sesion: 'sapc_sesion' };
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('sapc') : null;
const oyentesDemo = new Set();
function leer(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function escribir(k, v) { localStorage.setItem(k, JSON.stringify(v)); avisarCambio(); }
function avisarCambio() { if (canal) canal.postMessage('cambio'); oyentesDemo.forEach(f => f()); }
if (canal) canal.onmessage = () => oyentesDemo.forEach(f => f());
window.addEventListener('storage', () => oyentesDemo.forEach(f => f()));
function escucharDemo(fn) { fn(); oyentesDemo.add(fn); return () => oyentesDemo.delete(fn); }
const USUARIOS_DEMO = { 'admin@labrasa.pe': { pass: 'admin123', rol: 'admin', nombre: 'Administrador' }, 'caja@labrasa.pe': { pass: 'caja123', rol: 'cajero', nombre: 'Cajero' } };
if (MODO === 'demo' && !localStorage.getItem(LS.productos)) localStorage.setItem(LS.productos, JSON.stringify(CARTA_INICIAL));

const ordenar = arr => arr.sort((a, b) => (a.categoria > b.categoria ? 1 : a.categoria < b.categoria ? -1 : (a.orden || 0) - (b.orden || 0)));

// ---------------- PRODUCTOS (carta) ----------------
export function escucharProductos(cb, onError) {
  if (MODO === 'demo') return escucharDemo(() => cb(ordenar(leer(LS.productos, []))));
  let cancelar = () => {};
  firebase().then(({ db, fs }) => {
    cancelar = fs.onSnapshot(fs.collection(db, 'productos'), snap => cb(ordenar(snap.docs.map(d => ({ id: d.id, ...d.data() })))), e => onError && onError(e));
  }).catch(e => onError && onError(e));
  return () => cancelar();
}

export async function guardarProducto(p) {
  const datos = { ...p };
  if (!datos.id) datos.id = String(datos.nombre || 'plato').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36);
  if (MODO === 'demo') {
    const lista = leer(LS.productos, []);
    const i = lista.findIndex(x => x.id === datos.id);
    if (i >= 0) lista[i] = { ...lista[i], ...datos }; else lista.push(datos);
    escribir(LS.productos, lista);
    return datos.id;
  }
  const { db, fs } = await firebase();
  const { id, ...resto } = datos;
  await fs.setDoc(fs.doc(db, 'productos', id), resto, { merge: true });
  return id;
}

export async function cargarCartaInicial() {
  if (MODO === 'demo') { escribir(LS.productos, CARTA_INICIAL); return; }
  const { db, fs } = await firebase();
  const lote = fs.writeBatch(db);
  CARTA_INICIAL.forEach(({ id, ...resto }) => lote.set(fs.doc(db, 'productos', id), resto));
  await lote.commit();
}

// ---------------- PEDIDOS ----------------
export async function crearPedido(pedido) {
  const base = { ...pedido, estado: 'nuevo', creado: Date.now(), actualizado: Date.now() };
  if (MODO === 'demo') {
    const n = leer(LS.contador, 0) + 1;
    localStorage.setItem(LS.contador, JSON.stringify(n));
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const lista = leer(LS.pedidos, []);
    lista.push({ id, codigo: n, ...base });
    escribir(LS.pedidos, lista);
    return { id, codigo: n };
  }
  const { db, fs } = await firebase();
  const refContador = fs.doc(db, 'contadores', 'pedidos');
  const nuevo = fs.doc(fs.collection(db, 'pedidos'));
  const codigo = await fs.runTransaction(db, async tx => {
    const c = await tx.get(refContador);
    const n = c.exists() ? (c.data().n || 0) + 1 : 1;
    if (c.exists()) tx.update(refContador, { n }); else tx.set(refContador, { n });
    tx.set(nuevo, { codigo: n, ...base });
    return n;
  });
  return { id: nuevo.id, codigo };
}

export function escucharPedido(id, cb, onError) {
  if (MODO === 'demo') return escucharDemo(() => cb(leer(LS.pedidos, []).find(p => p.id === id) || null));
  let cancelar = () => {};
  firebase().then(({ db, fs }) => {
    cancelar = fs.onSnapshot(fs.doc(db, 'pedidos', id), d => cb(d.exists() ? { id: d.id, ...d.data() } : null), e => onError && onError(e));
  }).catch(e => onError && onError(e));
  return () => cancelar();
}

// Pedidos de las últimas 24 horas, para la caja
export function escucharPedidos(cb, onError) {
  const desde = () => Date.now() - 24 * 3600 * 1000;
  if (MODO === 'demo') return escucharDemo(() => cb(leer(LS.pedidos, []).filter(p => p.creado >= desde())));
  let cancelar = () => {};
  firebase().then(({ db, fs }) => {
    const q = fs.query(fs.collection(db, 'pedidos'), fs.where('creado', '>=', desde()));
    cancelar = fs.onSnapshot(q, snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))), e => onError && onError(e));
  }).catch(e => onError && onError(e));
  return () => cancelar();
}

export async function cambiarEstado(id, estado) {
  if (MODO === 'demo') {
    const lista = leer(LS.pedidos, []);
    const p = lista.find(x => x.id === id);
    if (p) { p.estado = estado; p.actualizado = Date.now(); p['t_' + estado] = Date.now(); escribir(LS.pedidos, lista); }
    return;
  }
  const { db, fs } = await firebase();
  await fs.updateDoc(fs.doc(db, 'pedidos', id), { estado, actualizado: Date.now(), ['t_' + estado]: Date.now() });
}

export async function actualizarPedido(id, campos) {
  if (MODO === 'demo') {
    const lista = leer(LS.pedidos, []);
    const p = lista.find(x => x.id === id);
    if (p) { Object.assign(p, campos, { actualizado: Date.now() }); escribir(LS.pedidos, lista); }
    return;
  }
  const { db, fs } = await firebase();
  await fs.updateDoc(fs.doc(db, 'pedidos', id), { ...campos, actualizado: Date.now() });
}

// ---------------- SESIÓN DEL PERSONAL ----------------
export async function iniciarSesion(email, clave) {
  email = String(email || '').trim().toLowerCase();
  if (MODO === 'demo') {
    const u = USUARIOS_DEMO[email];
    if (!u || u.pass !== clave) throw new Error('Usuario o contraseña incorrectos');
    const sesion = { email, rol: u.rol, nombre: u.nombre };
    localStorage.setItem(LS.sesion, JSON.stringify(sesion));
    avisarCambio();
    return sesion;
  }
  const { auth, au, db, fs } = await firebase();
  let cred;
  try { cred = await au.signInWithEmailAndPassword(auth, email, clave); }
  catch (e) { throw new Error('Usuario o contraseña incorrectos'); }
  // Solo entra quien tiene un rol asignado en la colección "usuarios"
  let ok = false;
  try { const d = await fs.getDoc(fs.doc(db, 'usuarios', cred.user.uid)); ok = d.exists() && ['admin', 'cajero'].includes(d.data().rol); } catch (e) {}
  if (!ok) { await au.signOut(auth); throw new Error('Esta cuenta no tiene acceso a la caja'); }
}

export async function cerrarSesion() {
  if (MODO === 'demo') { localStorage.removeItem(LS.sesion); avisarCambio(); return; }
  const { auth, au } = await firebase();
  await au.signOut(auth);
}

// cb(usuario | null) — usuario = { email, rol: 'admin' | 'cajero' }
export function alCambiarSesion(cb) {
  if (MODO === 'demo') {
    let ultima;
    return escucharDemo(() => { const s = localStorage.getItem(LS.sesion) || ''; if (s !== ultima) { ultima = s; cb(leer(LS.sesion, null)); } });
  }
  let cancelar = () => {};
  firebase().then(({ auth, au, db, fs }) => {
    cancelar = au.onAuthStateChanged(auth, async user => {
      if (!user) return cb(null);
      let rol = null;
      try { const d = await fs.getDoc(fs.doc(db, 'usuarios', user.uid)); if (d.exists()) rol = d.data().rol; } catch (e) {}
      if (!['admin', 'cajero'].includes(rol)) { await au.signOut(auth); return; }
      cb({ email: user.email, rol, uid: user.uid });
    });
  }).catch(() => cb(null));
  return () => cancelar();
}
