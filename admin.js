// Panel de administración — Vivero Bosque Vivo
// Sin base de datos: lee y escribe data/plantas.json y data/ejemplares.json en GitHub.
// Vercel vuelve a desplegar el sitio automáticamente con cada cambio publicado.
(function () {
  const esc = BV.esc;
  const cfg = BV.cfg;
  const $ = (id) => document.getElementById(id);
  const vistas = ['vista-login', 'vista-panel'];
  const mostrar = (id) => vistas.forEach((v) => $(v).classList.toggle('oculto', v !== id));
  const CLAVE = 'bv_admin_github';

  let gh = null;          // { repo, token, rama, carpeta }
  let local = false;      // true cuando corre con server.js en el PC
  let especies = [];
  let ejemplares = [];
  let sha = { plantas: null, ejemplares: null };
  let pendiente = false;
  let editando = null;

  function aviso(msg, error) {
    const a = $('aviso');
    a.textContent = msg;
    a.classList.toggle('error', !!error);
    a.classList.remove('oculto');
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.classList.add('oculto'), error ? 7000 : 3500);
  }

  function marcarPendiente(v) {
    pendiente = v;
    $('pendientes').classList.toggle('oculto', !v);
    try { if (v) localStorage.setItem('bv_borrador', JSON.stringify({ especies, ejemplares })); else localStorage.removeItem('bv_borrador'); } catch (e) { /* sin almacenamiento */ }
  }
  window.addEventListener('beforeunload', (e) => { if (pendiente) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- GitHub ----------
  const ruta = (archivo) => (gh.carpeta ? gh.carpeta.replace(/^\/+|\/+$/g, '') + '/' : '') + archivo;
  async function api(metodo, camino, cuerpo) {
    const r = await fetch('https://api.github.com/repos/' + gh.repo + camino, {
      method: metodo,
      headers: { Authorization: 'Bearer ' + gh.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    const datos = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((datos && datos.message) || ('Error ' + r.status)); e.status = r.status; throw e; }
    return datos;
  }
  const b64aTexto = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
  function bytesAb64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const textoAb64 = (t) => bytesAb64(new TextEncoder().encode(t));

  async function leerJSON(archivo) {
    try {
      const d = await api('GET', '/contents/' + ruta(archivo) + '?ref=' + encodeURIComponent(gh.rama));
      return { datos: JSON.parse(b64aTexto(d.content)), sha: d.sha };
    } catch (e) {
      if (e.status === 404) return { datos: [], sha: null };
      throw e;
    }
  }
  async function escribir(archivo, b64, mensaje, shaActual) {
    const d = await api('PUT', '/contents/' + ruta(archivo), {
      message: mensaje, content: b64, branch: gh.rama, ...(shaActual ? { sha: shaActual } : {})
    });
    return d.content.sha;
  }

  // ---------- Sesión ----------
  function guardado() {
    try { return JSON.parse(sessionStorage.getItem(CLAVE) || localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; }
  }
  async function iniciar() {
    try {
      const r = await fetch('/api/estado', { cache: 'no-store' });
      if (r.ok) {
        const est = await r.json();
        if (est.local) {
          local = true;
          ['campo-repo', 'campo-token', 'campo-recordar'].forEach((id) => $(id).classList.add('oculto'));
          $('campo-clave').classList.remove('oculto');
          $('login-intro').textContent = 'Servidor local: los cambios se guardan en este computador y se ven al instante en el sitio.';
          $('descargar').classList.remove('oculto');
          if (est.sesion) { try { await entrar(); return; } catch (e) { /* */ } }
          if (!est.configurado) mostrarErrorLogin('Falta crear la contraseña: en la carpeta del sitio ejecuta "node server.js clave".');
          else mostrar('vista-login');
          return;
        }
      }
    } catch (e) { /* sin servidor local: modo GitHub */ }
    $('l-repo').value = cfg.GITHUB_REPO || '';
    const g = guardado();
    if (g && g.token) {
      gh = g;
      try { await entrar(); return; } catch (e) { cerrarSesion(); mostrarErrorLogin(e.message); return; }
    }
    mostrar('vista-login');
  }

  async function entrar() {
    if (local) {
      $('usuario-correo').textContent = 'Servidor local';
      $('usuario').classList.remove('oculto');
      mostrar('vista-panel');
      return cargar();
    }
    const repo = await api('GET', '');
    if (!repo.permissions || !repo.permissions.push) throw new Error('El token no tiene permiso de escritura en ' + gh.repo + '.');
    $('usuario-correo').textContent = gh.repo;
    $('usuario').classList.remove('oculto');
    mostrar('vista-panel');
    await cargar();
  }

  function mostrarErrorLogin(msg) {
    mostrar('vista-login');
    const e = $('login-error');
    e.textContent = msg;
    e.classList.remove('oculto');
  }

  function cerrarSesion() {
    gh = null;
    try { sessionStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE); } catch (e) { /* */ }
    $('usuario').classList.add('oculto');
    mostrar('vista-login');
  }

  $('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (local) {
      const clave = $('l-clave').value;
      if (!clave) return mostrarErrorLogin('Escribe la contraseña.');
      $('btn-login').disabled = true;
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return mostrarErrorLogin(d.error || 'No se pudo ingresar.');
        $('l-clave').value = '';
        $('login-error').classList.add('oculto');
        await entrar();
      } catch (e) { mostrarErrorLogin('No se pudo conectar con el servidor.'); }
      finally { $('btn-login').disabled = false; }
      return;
    }
    const repo = $('l-repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/+$/g, '');
    const token = $('l-token').value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return mostrarErrorLogin('Escribe el repositorio como usuario/repositorio.');
    if (token.length < 20) return mostrarErrorLogin('Pega tu token de GitHub.');
    gh = { repo, token, rama: cfg.GITHUB_BRANCH || 'main', carpeta: cfg.GITHUB_CARPETA || '' };
    $('btn-login').disabled = true;
    try {
      await entrar();
      $('login-error').classList.add('oculto');
      $('l-token').value = '';
      const almacen = $('l-recordar').checked ? localStorage : sessionStorage;
      try { almacen.setItem(CLAVE, JSON.stringify(gh)); } catch (e) { /* */ }
    } catch (e) {
      gh = null;
      mostrarErrorLogin(e.status === 401 ? 'Token inválido o vencido.' : e.status === 404 ? 'No se encontró el repositorio o el token no tiene acceso a él.' : e.message);
    } finally { $('btn-login').disabled = false; }
  });

  $('salir').addEventListener('click', () => {
    if (pendiente && !confirm('Tienes cambios sin publicar. ¿Salir igual?')) return;
    marcarPendiente(false);
    if (local) fetch('/api/logout', { method: 'POST' }).catch(() => {});
    cerrarSesion();
  });

  // ---------- Carga y publicación ----------
  async function leerLocal(archivo) {
    const r = await fetch('/' + archivo, { cache: 'no-store' });
    return { datos: r.ok ? await r.json() : [], sha: null };
  }
  async function cargar() {
    const leer = local ? leerLocal : leerJSON;
    const [p, e] = await Promise.all([leer('data/plantas.json'), leer('data/ejemplares.json')]);
    especies = p.datos; ejemplares = e.datos;
    sha = { plantas: p.sha, ejemplares: e.sha };
    let borrador = null;
    try { borrador = JSON.parse(localStorage.getItem('bv_borrador') || 'null'); } catch (err) { /* */ }
    if (borrador && confirm('Hay cambios sin publicar de una sesión anterior. ¿Recuperarlos?')) {
      especies = borrador.especies; ejemplares = borrador.ejemplares; marcarPendiente(true);
    } else marcarPendiente(false);
    refrescar();
  }

  function ordenar() { especies.sort((a, b) => ((a.orden || 0) - (b.orden || 0)) || a.nombre.localeCompare(b.nombre, 'es')); }
  function refrescar() {
    ordenar();
    pintarEspecies();
    const opciones = especies.map((p) => '<option value="' + esc(p.slug) + '">' + esc(p.nombre) + '</option>').join('');
    const f = $('ej-filtro').value;
    $('lote-especie').innerHTML = opciones;
    $('ej-filtro').innerHTML = '<option value="">Todas las especies</option>' + opciones;
    $('ej-filtro').value = f;
    pintarEjemplares();
  }

  $('publicar').addEventListener('click', async () => {
    if (!pendiente) return aviso('No hay cambios por publicar.');
    const b = $('publicar');
    b.disabled = true; b.textContent = 'Publicando…';
    try {
      if (local) {
        const r = await fetch('/api/datos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ especies, ejemplares }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) { cerrarSesion(); throw new Error('La sesión expiró. Ingresa de nuevo (tus cambios quedan como borrador).'); }
        if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
        marcarPendiente(false);
        aviso('¡Guardado! Los cambios ya se ven en el sitio.');
        return;
      }
      sha.plantas = await escribir('data/plantas.json', textoAb64(JSON.stringify(especies, null, 1) + '\n'), 'Panel: actualiza catálogo de especies', sha.plantas);
      sha.ejemplares = await escribir('data/ejemplares.json', textoAb64(JSON.stringify(ejemplares, null, 1) + '\n'), 'Panel: actualiza ejemplares', sha.ejemplares);
      marcarPendiente(false);
      aviso('¡Publicado! El sitio se actualiza en menos de un minuto.');
    } catch (e) {
      aviso(e.status === 409 || e.status === 422
        ? 'Alguien más cambió los datos. Recarga la página para traer la última versión (tus cambios quedan guardados como borrador).'
        : 'No se pudo publicar: ' + e.message, true);
    } finally { b.disabled = false; b.textContent = 'Publicar cambios'; }
  });

  $('descargar').addEventListener('click', () => {
    [['plantas.json', especies], ['ejemplares.json', ejemplares]].forEach(([n, d]) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1) + '\n'], { type: 'application/json' }));
      a.download = n; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  });

  // ---------- Pestañas ----------
  document.querySelectorAll('.adm-tab').forEach((t) => t.addEventListener('click', () => {
    document.querySelectorAll('.adm-tab').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    $('tab-especies').classList.toggle('oculto', t.dataset.tab !== 'especies');
    $('tab-ejemplares').classList.toggle('oculto', t.dataset.tab !== 'ejemplares');
  }));

  // ---------- Especies ----------
  function pintarEspecies() {
    const q = $('esp-buscar').value.trim().toLowerCase();
    const lista = especies.filter((p) => !q || (p.nombre + ' ' + p.cientifico).toLowerCase().includes(q));
    $('esp-conteo').textContent = especies.length + ' especies · ' + especies.filter((p) => p.disponible).length + ' disponibles';
    $('esp-filas').innerHTML = lista.map((p) =>
      '<tr><td><div class="nom">' + esc(p.nombre) + (p.destacada ? ' ★' : '') + '</div><div class="cientifico">' + esc(p.cientifico) + '</div></td>' +
      '<td>' + esc(p.tipo) + '</td>' +
      '<td><span class="estado' + (p.disponible ? '' : ' no') + '">' + (p.disponible ? 'Disponible' : 'Próximamente') + '</span></td>' +
      '<td>' + (BV.precio(p.precio) || '—') + '</td><td>' + esc(p.orden) + '</td>' +
      '<td><div class="adm-acc"><a class="btn btn-sm btn-borde" href="/especie/' + encodeURIComponent(p.slug) + '" target="_blank" rel="noopener">Ver</a>' +
      '<button type="button" class="btn btn-sm btn-verde" data-editar="' + esc(p.slug) + '">Editar</button></div></td></tr>').join('') ||
      '<tr><td colspan="6" class="muted">Sin resultados.</td></tr>';
  }
  $('esp-buscar').addEventListener('input', pintarEspecies);
  $('esp-filas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-editar]');
    if (b) abrirEditor(especies.find((p) => p.slug === b.dataset.editar));
  });
  $('esp-nueva').addEventListener('click', () => abrirEditor(null));

  const form = $('form-especie');
  const dlg = $('dlg-especie');
  const CAMPOS_TEXTO = ['nombre', 'slug', 'cientifico', 'nombre_alt', 'tipo', 'estado_conservacion', 'descripcion', 'foto', 'luz', 'riego', 'sustrato', 'manejo', 'clima', 'preparacion', 'precaucion'];
  const CAMPOS_BOOL = ['disponible', 'destacada', 'medicinal'];
  let fotoLocal = null; // vista previa de una foto recién subida (aún no desplegada)

  function slugify(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ñ/g, 'n')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  }
  function previewFoto() {
    const u = fotoLocal || BV.urlSegura(form.foto.value);
    $('foto-prev').innerHTML = u ? '<img src="' + esc(u) + '" alt="Vista previa">' : '';
  }

  function abrirEditor(p) {
    editando = p;
    fotoLocal = null;
    form.reset();
    $('esp-error').classList.add('oculto');
    $('dlg-titulo').textContent = p ? 'Editar: ' + p.nombre : 'Nueva especie';
    CAMPOS_TEXTO.forEach((c) => { form[c].value = p ? (p[c] || '') : (c === 'tipo' ? 'Árbol' : ''); });
    CAMPOS_BOOL.forEach((c) => { form[c].checked = p ? !!p[c] : false; });
    form.precio.value = p && p.precio != null ? p.precio : '';
    form.orden.value = p ? p.orden : 100;
    form.usos.value = p ? (p.usos || []).join('\n') : '';
    form.slug.dataset.manual = p ? '1' : '';
    $('esp-borrar').classList.toggle('oculto', !p);
    $('esp-ver').classList.toggle('oculto', !p);
    if (p) $('esp-ver').href = '/especie/' + encodeURIComponent(p.slug);
    previewFoto();
    dlg.showModal();
  }

  form.nombre.addEventListener('input', () => { if (!form.slug.dataset.manual) form.slug.value = slugify(form.nombre.value); });
  form.slug.addEventListener('input', () => { form.slug.dataset.manual = '1'; });
  form.foto.addEventListener('input', () => { fotoLocal = null; previewFoto(); });
  dlg.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => dlg.close()));

  $('f-foto-archivo').addEventListener('change', async (ev) => {
    const archivo = ev.target.files[0];
    if (!archivo) return;
    const tipos = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    if (!tipos[archivo.type]) return aviso('Formato no permitido. Usa JPG, PNG o WebP.', true);
    if (archivo.size > 3 * 1024 * 1024) return aviso('La imagen supera 3 MB. Redúcela antes de subirla.', true);
    const nombre = (slugify(form.nombre.value || 'especie') || 'especie') + '-' + Date.now() + '.' + tipos[archivo.type];
    aviso('Subiendo foto…');
    if (local) {
      try {
        const r = await fetch('/api/foto', { method: 'POST', headers: { 'Content-Type': archivo.type, 'X-Nombre': slugify(form.nombre.value || 'especie') }, body: archivo });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
        form.foto.value = d.url; fotoLocal = null; previewFoto();
        aviso('Foto subida. Recuerda guardar la especie y publicar.');
      } catch (e) { aviso('No se pudo subir la foto: ' + e.message, true); }
      return;
    }
    try {
      const bytes = new Uint8Array(await archivo.arrayBuffer());
      await escribir('assets/img/fotos/' + nombre, bytesAb64(bytes), 'Panel: sube foto ' + nombre, null);
      form.foto.value = '/assets/img/fotos/' + nombre;
      fotoLocal = URL.createObjectURL(archivo);
      previewFoto();
      aviso('Foto subida. Se verá en el sitio después de publicar y desplegar.');
    } catch (e) { aviso('No se pudo subir la foto: ' + e.message, true); }
  });

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const err = $('esp-error');
    const datos = {};
    CAMPOS_TEXTO.forEach((c) => { datos[c] = form[c].value.trim(); });
    CAMPOS_BOOL.forEach((c) => { datos[c] = form[c].checked; });
    datos.precio = form.precio.value === '' ? null : Math.max(0, parseInt(form.precio.value, 10) || 0);
    datos.orden = parseInt(form.orden.value, 10) || 100;
    datos.usos = form.usos.value.split('\n').map((s) => s.trim()).filter(Boolean);
    datos.foto = datos.foto ? (BV.urlSegura(datos.foto) || null) : null;
    const fallo = (m) => { err.textContent = m; err.classList.remove('oculto'); };
    if (!datos.nombre) return fallo('El nombre es obligatorio.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(datos.slug)) return fallo('El identificador solo admite minúsculas, números y guiones.');
    if (especies.some((p) => p.slug === datos.slug && p !== editando)) return fallo('Ya existe una especie con ese identificador.');

    if (editando) {
      const anterior = editando.slug;
      Object.assign(editando, datos);
      if (anterior !== datos.slug) ejemplares.forEach((e) => { if (e.especie_slug === anterior) e.especie_slug = datos.slug; });
    } else {
      especies.push(datos);
    }
    if (datos.destacada) especies.forEach((p) => { if (p.slug !== datos.slug) p.destacada = false; });
    dlg.close();
    marcarPendiente(true);
    refrescar();
    aviso('Especie guardada. Pulsa "Publicar cambios" para subirla al sitio.');
  });

  $('esp-borrar').addEventListener('click', () => {
    if (!editando) return;
    if (ejemplares.some((e) => e.especie_slug === editando.slug)) return aviso('No se puede eliminar: tiene ejemplares registrados. Márcala como no disponible.', true);
    if (!confirm('¿Eliminar "' + editando.nombre + '"?')) return;
    especies = especies.filter((p) => p !== editando);
    dlg.close();
    marcarPendiente(true);
    refrescar();
    aviso('Especie eliminada. Pulsa "Publicar cambios" para aplicarlo.');
  });

  // ---------- Ejemplares y QR ----------
  const baseUrl = () => (cfg.SITE_URL || location.origin).replace(/\/+$/, '');
  const urlEjemplar = (codigo) => baseUrl() + '/arbol/' + encodeURIComponent(codigo);
  function qr(texto) { const q = qrcode(0, 'M'); q.addData(texto); q.make(); return q; }
  const nombreDe = (slug) => (especies.find((p) => p.slug === slug) || {}).nombre || slug;
  const ESTADOS = ['En vivero', 'Reservado', 'Vendido', 'Plantado', 'Baja'];

  function pintarEjemplares() {
    const f = $('ej-filtro').value;
    const lista = ejemplares.filter((e) => !f || e.especie_slug === f).slice().sort((a, b) => b.codigo.localeCompare(a.codigo));
    $('ej-todos').checked = false;
    $('ej-filas').innerHTML = lista.map((e) =>
      '<tr><td><input type="checkbox" class="ej-sel" value="' + esc(e.codigo) + '" aria-label="Seleccionar ' + esc(e.codigo) + '"></td>' +
      '<td class="qr">' + qr(urlEjemplar(e.codigo)).createSvgTag({ cellSize: 3, margin: 2, scalable: true }) + '</td>' +
      '<td class="nom">' + esc(e.codigo) + '</td><td>' + esc(nombreDe(e.especie_slug)) + '</td>' +
      '<td>' + (BV.fecha(e.fecha_propagacion) || '—') + '</td>' +
      '<td><label class="sr-only" for="est-' + esc(e.codigo) + '">Estado</label><select class="buscador" style="min-height:38px;flex:none" id="est-' + esc(e.codigo) + '" data-estado="' + esc(e.codigo) + '">' +
        ESTADOS.map((s) => '<option' + (s === e.estado ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></td>' +
      '<td><div class="adm-acc"><a class="btn btn-sm btn-borde" href="/arbol/' + encodeURIComponent(e.codigo) + '" target="_blank" rel="noopener">Ficha</a>' +
      '<button type="button" class="btn btn-sm btn-borde" data-png="' + esc(e.codigo) + '">Descargar QR</button></div></td></tr>').join('') ||
      '<tr><td colspan="7" class="muted">Aún no hay ejemplares registrados.</td></tr>';
  }
  $('ej-filtro').addEventListener('change', pintarEjemplares);
  $('ej-todos').addEventListener('change', (ev) => document.querySelectorAll('.ej-sel').forEach((c) => { c.checked = ev.target.checked; }));

  $('ej-filas').addEventListener('change', (ev) => {
    const s = ev.target.closest('[data-estado]');
    if (!s) return;
    const e = ejemplares.find((x) => x.codigo === s.dataset.estado);
    if (e) { e.estado = s.value; marcarPendiente(true); aviso('Estado cambiado. Recuerda publicar.'); }
  });

  $('ej-filas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-png]');
    if (!b) return;
    const a = document.createElement('a');
    a.href = qr(urlEjemplar(b.dataset.png)).createDataURL(10, 4);
    a.download = 'QR-' + b.dataset.png + '.gif';
    a.click();
  });

  $('form-lote').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const slug = $('lote-especie').value;
    const cant = Math.min(200, Math.max(1, parseInt($('lote-cant').value, 10) || 1));
    if (!slug) return aviso('Elige una especie.', true);
    const max = ejemplares.reduce((m, e) => Math.max(m, parseInt(String(e.codigo).slice(3), 10) || 0), 0);
    const nuevos = [];
    for (let i = 1; i <= cant; i++) {
      nuevos.push({ codigo: 'BV-' + String(max + i).padStart(4, '0'), especie_slug: slug,
        fecha_propagacion: $('lote-fecha').value || null, estado: $('lote-estado').value, notas: '' });
    }
    ejemplares.push(...nuevos);
    marcarPendiente(true);
    pintarEjemplares();
    aviso(cant + (cant === 1 ? ' ejemplar creado: ' : ' ejemplares creados: ') + nuevos[0].codigo + (cant > 1 ? ' a ' + nuevos[cant - 1].codigo : '') + '. Publica para activar sus QR.');
  });

  $('ej-imprimir').addEventListener('click', () => {
    const sel = Array.from(document.querySelectorAll('.ej-sel:checked')).map((c) => c.value);
    if (!sel.length) return aviso('Selecciona al menos un ejemplar.', true);
    $('etiquetas').innerHTML = sel.map((codigo) => {
      const e = ejemplares.find((x) => x.codigo === codigo);
      const p = especies.find((x) => x.slug === e.especie_slug) || {};
      return '<div class="etiqueta">' + qr(urlEjemplar(codigo)).createSvgTag({ cellSize: 4, margin: 2, scalable: true }) +
        '<div><b>' + esc(p.nombre || e.especie_slug) + '</b><i>' + esc(p.cientifico || '') + '</i>' +
        '<span>' + esc(codigo) + '</span><small>Escanéame para ver mis cuidados · Vivero Bosque Vivo</small></div></div>';
    }).join('');
    document.body.classList.add('imprimiendo');
    window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('imprimiendo'));

  iniciar();
})();
