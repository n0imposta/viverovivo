#!/usr/bin/env node
// Servidor local de Vivero Bosque Vivo (sin dependencias, Node 18+).
// - Sirve el sitio con las mismas rutas que Vercel (/catalogo, /especie/<slug>, /arbol/<codigo>, /admin).
// - Guarda los datos en plantas.json y ejemplares.json, y las fotos en fotos/ de esta carpeta.
// - El panel /admin entra con una contraseña local (crear con: node server.js clave).
'use strict';
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const nucleo = require('./api/_nucleo.js');

const RAIZ = __dirname;
const PUERTO = parseInt(process.env.PORT || '8080', 10);
const ARCHIVO_CLAVE = path.join(RAIZ, 'admin-clave.json');
const DATOS = { plantas: path.join(RAIZ, 'plantas.json'), ejemplares: path.join(RAIZ, 'ejemplares.json') };
const FOTOS = path.join(RAIZ, 'fotos');
const REPORTES = path.join(RAIZ, 'reportes.json');
const PRIVADOS = new Set(['server.js', 'admin-clave.json', 'iniciar.bat', 'iniciar.ps1', 'README.md', 'vercel.json', '.vercelignore', 'url-publica.txt', '.gitignore', 'iniciar.bat', 'reportes.json']);

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://upload.wikimedia.org; connect-src 'self' https://api.github.com https://es.wikipedia.org https://en.wikipedia.org https://commons.wikimedia.org; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

// ---------- Contraseña ----------
function hash(clave, sal) { return crypto.scryptSync(clave, sal, 64).toString('hex'); }
function leerClave() { try { return JSON.parse(fs.readFileSync(ARCHIVO_CLAVE, 'utf8')); } catch (e) { return null; } }

if (process.argv[2] === 'clave') {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question('Nueva contraseña del panel (mínimo 10 caracteres): ', (c1) => {
    rl.question('Repítela: ', (c2) => {
      rl.close();
      if (c1 !== c2) { console.error('Las contraseñas no coinciden.'); process.exit(1); }
      if (c1.length < 10) { console.error('Debe tener al menos 10 caracteres.'); process.exit(1); }
      const sal = crypto.randomBytes(16).toString('hex');
      fs.writeFileSync(ARCHIVO_CLAVE, JSON.stringify({ sal, hash: hash(c1, sal) }), { mode: 0o600 });
      console.log('Contraseña guardada en admin-clave.json');
    });
  });
  return;
}

// ---------- Sesiones ----------
const sesiones = new Map(); // token -> vence (ms)
const DURACION = 8 * 60 * 60 * 1000;
const intentos = new Map(); // ip -> { n, hasta }

function cookie(req, nombre) {
  const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(nombre + '='));
  return m ? decodeURIComponent(m.slice(nombre.length + 1)) : '';
}
function autenticado(req) {
  const t = cookie(req, 'bv_sesion');
  const v = t && sesiones.get(t);
  if (!v) return false;
  if (v < Date.now()) { sesiones.delete(t); return false; }
  return true;
}
const ipDe = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const esHttps = (req) => req.headers['x-forwarded-proto'] === 'https';

// ---------- Utilidades ----------
function enviar(res, estado, cuerpo, tipo, extra) {
  res.writeHead(estado, Object.assign({
    'Content-Type': tipo || 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': CSP, 'X-Frame-Options': 'DENY'
  }, extra || {}));
  res.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}
function leerCuerpo(req, limite) {
  return new Promise((ok, mal) => {
    const partes = []; let total = 0;
    req.on('data', (c) => { total += c.length; if (total > limite) { mal(Object.assign(new Error('Demasiado grande'), { estado: 413 })); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', mal);
  });
}
async function escribirAtomico(destino, contenido) {
  const tmp = destino + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  await fsp.writeFile(tmp, contenido);
  await fsp.rename(tmp, destino);
}
const mismoOrigen = (req) => {
  const o = req.headers.origin;
  return !o || o === (esHttps(req) ? 'https://' : 'http://') + req.headers.host;
};

// ---------- Validación de datos ----------
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CODIGO = /^BV-[0-9]{4,}$/;
const txt = (v, max) => String(v == null ? '' : v).slice(0, max);
function validarEspecies(lista) {
  if (!Array.isArray(lista) || lista.length > 2000) throw new Error('Lista de especies inválida');
  const vistos = new Set();
  return lista.map((p) => {
    if (!p || !SLUG.test(p.slug) || vistos.has(p.slug)) throw new Error('Identificador inválido o repetido: ' + (p && p.slug));
    vistos.add(p.slug);
    if (!txt(p.nombre, 120).trim()) throw new Error('Especie sin nombre: ' + p.slug);
    const foto = p.foto ? txt(p.foto, 500) : null;
    if (foto && !/^\/(?!\/)[\w\-./]+$/.test(foto) && !/^https:\/\//.test(foto)) throw new Error('URL de foto inválida en ' + p.slug);
    return {
      slug: p.slug, nombre: txt(p.nombre, 120), nombre_alt: txt(p.nombre_alt, 120), cientifico: txt(p.cientifico, 120),
      tipo: ['Árbol', 'Arbusto', 'Helecho', 'Otra'].includes(p.tipo) ? p.tipo : 'Otra',
      estado_conservacion: txt(p.estado_conservacion, 160), destacada: !!p.destacada, disponible: !!p.disponible,
      precio: p.precio == null || p.precio === '' ? null : Math.max(0, parseInt(p.precio, 10) || 0),
      descripcion: txt(p.descripcion, 1200), luz: txt(p.luz, 400), riego: txt(p.riego, 400), sustrato: txt(p.sustrato, 400),
      manejo: txt(p.manejo, 400), clima: txt(p.clima, 400),
      usos: Array.isArray(p.usos) ? p.usos.slice(0, 30).map((u) => txt(u, 300)) : [],
      medicinal: !!p.medicinal, preparacion: txt(p.preparacion, 600), precaucion: txt(p.precaucion, 600),
      foto, foto_credito: txt(p.foto_credito, 200), foto_enlace: /^https:\/\//.test(p.foto_enlace || '') ? txt(p.foto_enlace, 500) : '',
      origen: txt(p.origen, 600), altura: txt(p.altura, 200), crecimiento: txt(p.crecimiento, 200), floracion: txt(p.floracion, 400),
      fauna: txt(p.fauna, 400), curiosidad: txt(p.curiosidad, 400), orden: parseInt(p.orden, 10) || 100
    };
  });
}
function validarEjemplares(lista, slugs) {
  if (!Array.isArray(lista) || lista.length > 50000) throw new Error('Lista de ejemplares inválida');
  const vistos = new Set();
  return lista.map((e) => {
    if (!e || !CODIGO.test(e.codigo) || vistos.has(e.codigo)) throw new Error('Código inválido o repetido: ' + (e && e.codigo));
    if (!slugs.has(e.especie_slug)) throw new Error('El ejemplar ' + e.codigo + ' apunta a una especie que no existe');
    vistos.add(e.codigo);
    return {
      codigo: e.codigo, especie_slug: e.especie_slug,
      fecha_propagacion: /^\d{4}-\d{2}-\d{2}$/.test(e.fecha_propagacion || '') ? e.fecha_propagacion : null,
      estado: ['En vivero', 'Reservado', 'Vendido', 'Plantado', 'Baja'].includes(e.estado) ? e.estado : 'En vivero',
      custodio: txt(e.custodio, 60), ubicacion: txt(e.ubicacion, 120),
      fecha_entrega: /^\d{4}-\d{2}-\d{2}$/.test(e.fecha_entrega || '') ? e.fecha_entrega : null,
      seguimiento: Array.isArray(e.seguimiento) ? e.seguimiento.slice(0, 500).map((s) => ({
        fecha: /^\d{4}-\d{2}-\d{2}$/.test(s.fecha || '') ? s.fecha : null, titulo: txt(s.titulo, 120), texto: txt(s.texto, 800),
        altura_cm: s.altura_cm == null || s.altura_cm === '' ? null : Math.max(0, parseInt(s.altura_cm, 10) || 0),
        salud: nucleo.SALUDES.includes(s.salud) ? s.salud : '',
        foto: s.foto && (/^\/(?!\/)[\w\-./]+$/.test(s.foto) || /^https:\/\//.test(s.foto)) ? txt(s.foto, 500) : null,
        autor: s.autor === 'comunidad' ? 'comunidad' : 'vivero'
      })) : []
    };
  });
}

// ---------- API ----------
async function api(req, res, ruta) {
  if (req.method !== 'GET' && !mismoOrigen(req)) return enviar(res, 403, { error: 'Origen no permitido' });

  if (ruta === '/api/estado' && req.method === 'GET') {
    return enviar(res, 200, { local: true, configurado: !!leerClave(), sesion: autenticado(req) }, null, { 'Cache-Control': 'no-store' });
  }

  if (ruta === '/api/login' && req.method === 'POST') {
    const ip = ipDe(req);
    const i = intentos.get(ip);
    if (i && i.n >= 5 && i.hasta > Date.now()) return enviar(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
    const conf = leerClave();
    if (!conf) return enviar(res, 503, { error: 'Falta crear la contraseña: ejecuta "node server.js clave".' });
    let clave = '';
    try { clave = String(JSON.parse((await leerCuerpo(req, 2048)).toString('utf8')).clave || ''); } catch (e) { /* */ }
    const a = Buffer.from(hash(clave, conf.sal), 'hex');
    const b = Buffer.from(conf.hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      const n = (i && i.hasta > Date.now() ? i.n : 0) + 1;
      intentos.set(ip, { n, hasta: Date.now() + 15 * 60 * 1000 });
      return enviar(res, 401, { error: 'Contraseña incorrecta.' });
    }
    intentos.delete(ip);
    const t = crypto.randomBytes(32).toString('hex');
    sesiones.set(t, Date.now() + DURACION);
    return enviar(res, 200, { ok: true }, null, {
      'Set-Cookie': 'bv_sesion=' + t + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + DURACION / 1000 + (esHttps(req) ? '; Secure' : '')
    });
  }

  if (ruta === '/api/logout' && req.method === 'POST') {
    sesiones.delete(cookie(req, 'bv_sesion'));
    return enviar(res, 200, { ok: true }, null, { 'Set-Cookie': 'bv_sesion=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }

  if (ruta === '/api/reporte' && req.method === 'POST') {
    if (!nucleo.limitar('rep:' + ipDe(req), 5, 60 * 60 * 1000)) return enviar(res, 429, { error: 'Demasiados reportes. Intenta más tarde.' });
    let cuerpo = null;
    try { cuerpo = JSON.parse((await leerCuerpo(req, 8192)).toString('utf8')); } catch (e) { /* */ }
    const v = nucleo.validarReporte(cuerpo);
    if (v.trampa) return enviar(res, 200, { ok: true });
    if (v.error) return enviar(res, 400, { error: v.error });
    const ejs = JSON.parse(await fsp.readFile(DATOS.ejemplares, 'utf8').catch(() => '[]'));
    if (!ejs.some((e) => e.codigo === v.ok.codigo)) return enviar(res, 404, { error: 'Ese árbol no está registrado.' });
    const lista = JSON.parse(await fsp.readFile(REPORTES, 'utf8').catch(() => '[]'));
    if (lista.length > 2000) return enviar(res, 503, { error: 'Hay demasiados reportes pendientes.' });
    lista.push(Object.assign({ id: crypto.randomBytes(6).toString('hex') }, v.ok));
    await escribirAtomico(REPORTES, JSON.stringify(lista, null, 1));
    return enviar(res, 200, { ok: true });
  }

  if (ruta === '/api/chat' && req.method === 'POST') {
    if (!process.env.ANTHROPIC_API_KEY) return enviar(res, 501, { error: 'Asistente IA no configurado' });
    if (!nucleo.limitar('chat:' + ipDe(req), 20, 10 * 60 * 1000)) return enviar(res, 429, { error: 'Muchas preguntas seguidas. Espera unos minutos.' });
    let cuerpo = null;
    try { cuerpo = JSON.parse((await leerCuerpo(req, 16384)).toString('utf8')); } catch (e) { /* */ }
    const mensaje = cuerpo && typeof cuerpo.mensaje === 'string' ? cuerpo.mensaje.trim() : '';
    if (!mensaje || mensaje.length > 500) return enviar(res, 400, { error: 'Escribe una pregunta de hasta 500 caracteres.' });
    try {
      const plantas = JSON.parse(await fsp.readFile(DATOS.plantas, 'utf8'));
      return enviar(res, 200, { respuesta: await nucleo.responderIA(plantas, mensaje, cuerpo.historial, process.env.ANTHROPIC_API_KEY) });
    } catch (e) { return enviar(res, 502, { error: 'El asistente no está disponible en este momento.' }); }
  }

  if (!autenticado(req)) return enviar(res, 401, { error: 'Sesión no válida' });

  if (ruta === '/api/reportes' && req.method === 'GET') {
    return enviar(res, 200, JSON.parse(await fsp.readFile(REPORTES, 'utf8').catch(() => '[]')), null, { 'Cache-Control': 'no-store' });
  }

  if (ruta === '/api/reportes/resolver' && req.method === 'POST') {
    let cuerpo = {};
    try { cuerpo = JSON.parse((await leerCuerpo(req, 2048)).toString('utf8')); } catch (e) { /* */ }
    const lista = JSON.parse(await fsp.readFile(REPORTES, 'utf8').catch(() => '[]'));
    const r = lista.find((x) => x.id === cuerpo.id);
    if (!r) return enviar(res, 404, { error: 'Reporte no encontrado' });
    if (cuerpo.accion === 'aprobar') {
      const ejs = JSON.parse(await fsp.readFile(DATOS.ejemplares, 'utf8'));
      const e = ejs.find((x) => x.codigo === r.codigo);
      if (!e) return enviar(res, 404, { error: 'El ejemplar ya no existe' });
      e.seguimiento = Array.isArray(e.seguimiento) ? e.seguimiento : [];
      e.seguimiento.push({ fecha: r.fecha, titulo: 'Reporte de ' + r.alias, texto: r.texto, altura_cm: r.altura_cm, salud: r.salud, autor: 'comunidad' });
      await escribirAtomico(DATOS.ejemplares, JSON.stringify(ejs, null, 1) + '\n');
    }
    await escribirAtomico(REPORTES, JSON.stringify(lista.filter((x) => x !== r), null, 1));
    return enviar(res, 200, { ok: true });
  }

  if (!autenticado(req)) return enviar(res, 401, { error: 'Sesión no válida' });

  if (ruta === '/api/datos' && req.method === 'PUT') {
    let cuerpo;
    try { cuerpo = JSON.parse((await leerCuerpo(req, 5 * 1024 * 1024)).toString('utf8')); } catch (e) { return enviar(res, 400, { error: 'JSON inválido' }); }
    try {
      const especies = validarEspecies(cuerpo.especies);
      const ejemplares = validarEjemplares(cuerpo.ejemplares || [], new Set(especies.map((p) => p.slug)));
      await escribirAtomico(DATOS.plantas, JSON.stringify(especies, null, 1) + '\n');
      await escribirAtomico(DATOS.ejemplares, JSON.stringify(ejemplares, null, 1) + '\n');
      return enviar(res, 200, { ok: true });
    } catch (e) { return enviar(res, 400, { error: e.message }); }
  }

  if (ruta === '/api/foto' && req.method === 'POST') {
    const tipo = req.headers['content-type'];
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[tipo];
    if (!ext) return enviar(res, 415, { error: 'Formato no permitido' });
    let datos;
    try { datos = await leerCuerpo(req, 3 * 1024 * 1024); } catch (e) { return enviar(res, e.estado || 400, { error: 'La imagen supera 3 MB' }); }
    const firmas = { jpg: [0xFF, 0xD8, 0xFF], png: [0x89, 0x50, 0x4E, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };
    if (!firmas[ext].every((b, i) => datos[i] === b)) return enviar(res, 400, { error: 'El archivo no es una imagen válida' });
    const base = String(req.headers['x-nombre'] || 'foto').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'foto';
    const nombre = base + '-' + Date.now() + '.' + ext;
    await fsp.mkdir(FOTOS, { recursive: true });
    await fsp.writeFile(path.join(FOTOS, nombre), datos);
    return enviar(res, 200, { url: '/fotos/' + nombre });
  }

  return enviar(res, 404, { error: 'No encontrado' });
}

// ---------- Archivos estáticos ----------
async function estatico(req, res, ruta) {
  if (ruta.startsWith('/especie/') || ruta.startsWith('/arbol/')) ruta = '/planta.html';
  else if (ruta === '/') ruta = '/index.html';
  else if (ruta === '/admin/') ruta = '/admin.html';
  else if (!path.extname(ruta)) ruta += '.html';

  const archivo = path.normalize(path.join(RAIZ, ruta));
  const rel = path.relative(RAIZ, archivo);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).some((s) => s.startsWith('.')) || rel.split(path.sep)[0] === 'api' || PRIVADOS.has(rel) || rel.endsWith('.tmp')) {
    return no404(res);
  }
  try {
    const st = await fsp.stat(archivo);
    if (!st.isFile()) return no404(res);
    const ext = path.extname(archivo).toLowerCase();
    const extra = {};
    if (rel.startsWith('admin')) { extra['Cache-Control'] = 'no-store'; extra['X-Robots-Tag'] = 'noindex, nofollow'; }
    else if (ext === '.json') extra['Cache-Control'] = 'no-cache';
    else if (['.jpg', '.jpeg', '.png', '.webp', '.svg'].includes(ext)) extra['Cache-Control'] = 'public, max-age=86400';
    enviar(res, 200, await fsp.readFile(archivo), TIPOS[ext] || 'application/octet-stream', extra);
  } catch (e) { no404(res); }
}
async function no404(res) {
  let html = 'No encontrado';
  try { html = await fsp.readFile(path.join(RAIZ, '404.html')); } catch (e) { /* */ }
  enviar(res, 404, html, 'text/html; charset=utf-8');
}

http.createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta.startsWith('/api/')) return await api(req, res, ruta);
    if (req.method !== 'GET' && req.method !== 'HEAD') return enviar(res, 405, { error: 'Método no permitido' });
    return await estatico(req, res, ruta);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) enviar(res, 500, { error: 'Error interno' });
  }
}).listen(PUERTO, '127.0.0.1', () => {
  console.log('Vivero Bosque Vivo funcionando en http://localhost:' + PUERTO);
  if (!leerClave()) console.log('AVISO: falta la contraseña del panel. Ejecuta: node server.js clave');
});
