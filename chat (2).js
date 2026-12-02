// Asistente "Pregúntale al bosque": responde preguntas sobre los árboles del vivero.
// Usa IA (/api/chat) si está configurada; si no, responde con la información del catálogo.
(function () {
  const esc = BV.esc;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const historial = [];
  let plantas = [];
  let modoIA = null; // null = sin probar, true/false

  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'chat-boton';
  boton.setAttribute('aria-expanded', 'false');
  boton.setAttribute('aria-controls', 'chat-panel');
  boton.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>Pregúntale al bosque';

  const panel = document.createElement('section');
  panel.className = 'chat-panel oculto';
  panel.id = 'chat-panel';
  panel.setAttribute('aria-label', 'Asistente de árboles nativos');
  panel.innerHTML =
    '<div class="chat-cab"><div><b>Asistente Bosque Vivo</b><span>Cuidados, especies y usos de árboles nativos</span></div>' +
    '<button type="button" class="chat-cerrar" aria-label="Cerrar asistente">×</button></div>' +
    '<div class="chat-msgs" id="chat-msgs" aria-live="polite"></div>' +
    '<div class="chat-sug" id="chat-sug"></div>' +
    '<form class="chat-form" id="chat-form"><label class="sr-only" for="chat-input">Tu pregunta</label>' +
    '<input id="chat-input" maxlength="500" autocomplete="off" placeholder="Ej: ¿Cómo riego mi ciprés?"><button type="submit">Enviar</button></form>' +
    '<p class="chat-aviso">Respuestas orientativas. Para usos medicinales consulta a un profesional de la salud.</p>';
  document.body.appendChild(panel);
  document.body.appendChild(boton);

  const msgs = panel.querySelector('#chat-msgs');
  const input = panel.querySelector('#chat-input');
  const sug = panel.querySelector('#chat-sug');

  // Convierte texto plano a HTML seguro, enlazando rutas /especie/<slug>
  function formato(t) {
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|\s)(\/especie\/[a-z0-9-]+)/g, '$1<a href="$2">ver ficha</a>');
  }
  function agregar(texto, quien) {
    const d = document.createElement('div');
    d.className = 'msg ' + (quien === 'yo' ? 'msg-yo' : 'msg-bot');
    d.innerHTML = quien === 'yo' ? esc(texto) : formato(texto);
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  }
  function sugerencias(lista) {
    sug.innerHTML = lista.map((s) => '<button type="button">' + esc(s) + '</button>').join('');
  }
  sug.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) preguntar(b.textContent); });

  let abierto = false;
  async function abrir(v) {
    abierto = v;
    panel.classList.toggle('oculto', !v);
    boton.setAttribute('aria-expanded', String(v));
    if (v) {
      if (!plantas.length) { try { plantas = await BV.especies(); } catch (e) { /* */ } }
      if (!msgs.children.length) {
        agregar('¡Hola! Soy el asistente del Vivero Bosque Vivo 🌲\nPregúntame cómo cuidar un árbol, qué especie conviene para tu jardín, sus usos tradicionales o qué tenemos disponible.', 'bot');
        sugerencias(['¿Cómo cuido el ciprés de la cordillera?', '¿Qué árboles hay disponibles?', '¿Cuáles son medicinales?', 'Árboles para sombra']);
      }
      input.focus();
    }
  }
  boton.addEventListener('click', () => abrir(!abierto));
  panel.querySelector('.chat-cerrar').addEventListener('click', () => { abrir(false); boton.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto) { abrir(false); boton.focus(); } });

  panel.querySelector('#chat-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const t = input.value.trim();
    if (t) preguntar(t);
  });

  async function preguntar(texto) {
    input.value = '';
    sug.innerHTML = '';
    agregar(texto, 'yo');
    const pensando = agregar('Pensando…', 'bot');
    let respuesta = null;
    if (modoIA !== false) {
      try {
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensaje: texto, historial }) });
        if (r.ok) { respuesta = (await r.json()).respuesta; modoIA = true; }
        else if (r.status === 404 || r.status === 405 || r.status === 501) modoIA = false;
        else { const d = await r.json().catch(() => ({})); respuesta = d.error || null; }
      } catch (e) { modoIA = false; }
    }
    if (!respuesta) respuesta = responderLocal(texto);
    pensando.innerHTML = formato(respuesta);
    historial.push({ rol: 'usuario', texto }, { rol: 'asistente', texto: respuesta });
    if (historial.length > 12) historial.splice(0, historial.length - 12);
    msgs.scrollTop = msgs.scrollHeight;
  }

  // ---------- Motor local basado en el catálogo ----------
  function buscarEspecie(q) {
    let mejor = null, largo = 0;
    plantas.forEach((p) => {
      [p.nombre, p.cientifico, p.nombre_alt].concat(String(p.nombre_alt || '').split(',')).forEach((n) => {
        const x = norm(n).trim();
        if (x.length > 3 && q.includes(x) && x.length > largo) { mejor = p; largo = x.length; }
      });
    });
    if (!mejor) {
      // coincidencia por palabra (ej: "cipres", "coihue")
      const palabras = q.split(/[^a-z0-9ñ]+/).filter((w) => w.length > 3);
      plantas.forEach((p) => { if (!mejor && palabras.some((w) => norm(p.nombre).split(' ')[0] === w)) mejor = p; });
    }
    return mejor;
  }
  const tiene = (q, ...ks) => ks.some((k) => q.includes(k));
  const lista = (arr, n) => arr.slice(0, n || 12).map((p) => '• ' + p.nombre + ' /especie/' + p.slug).join('\n');

  function responderLocal(texto) {
    const q = norm(texto);
    const p = buscarEspecie(q);
    const wa = BV.cfg.WHATSAPP ? ' Escríbenos por WhatsApp desde la sección Contacto.' : ' Escríbenos desde la sección Contacto.';

    if (tiene(q, 'hola', 'buenas', 'buenos dias') && q.length < 20) return '¡Hola! ¿Sobre qué árbol quieres saber? Puedo contarte sus cuidados, origen, usos o si está disponible.';
    if (tiene(q, 'direccion', 'donde estan', 'ubicacion', 'ubicados', 'visitar', 'como llego')) return 'Estamos en Segundo Corral S/N, comuna de Cochamó, Región de Los Lagos.' + wa;
    if (tiene(q, 'qr', 'codigo', 'etiqueta', 'escanear', 'escaneo')) return 'Cada árbol del vivero lleva un código QR único. Al escanearlo ves su ficha: cuidados, propiedades y la historia de ese árbol. Puedes contarnos cómo crece desde la misma ficha y lo sumamos a su historia.';

    if (p) {
      const L = [];
      if (tiene(q, 'riego', 'regar', 'riega', 'agua')) L.push('**Riego:** ' + p.riego);
      if (tiene(q, 'luz', 'sol', 'sombra')) L.push('**Luz:** ' + p.luz);
      if (tiene(q, 'tierra', 'sustrato', 'suelo', 'maceta', 'trasplant')) L.push('**Sustrato:** ' + p.sustrato);
      if (tiene(q, 'poda', 'podar', 'manejo', 'cortar')) L.push('**Manejo:** ' + p.manejo);
      if (tiene(q, 'clima', 'frio', 'helada', 'nieve', 'calor', 'viento')) L.push('**Clima:** ' + p.clima);
      if (tiene(q, 'medicin', 'propiedad', 'uso', 'sirve', 'infusion', 'te ', 'remedio')) {
        L.push((p.medicinal ? '**Usos tradicionales:** ' : '**Usos:** ') + (p.usos || []).join(' '));
        if (p.preparacion) L.push('**Preparación tradicional:** ' + p.preparacion);
        if (p.precaucion) L.push('**Precaución:** ' + p.precaucion);
      }
      if (tiene(q, 'alto', 'altura', 'tamano', 'grande', 'crece', 'crecimiento', 'rapido', 'lento')) L.push('**Tamaño:** ' + (p.altura || 'sin dato') + (p.crecimiento ? '\n**Crecimiento:** ' + p.crecimiento : ''));
      if (tiene(q, 'origen', 'nativo', 'de donde', 'distribucion', 'donde crece')) L.push('**Origen:** ' + p.origen);
      if (tiene(q, 'flor', 'fruto', 'semilla', 'cono')) L.push('**Flores y frutos:** ' + p.floracion);
      if (tiene(q, 'amenaz', 'peligro', 'conservacion', 'extincion', 'proteg')) L.push(p.estado_conservacion ? '**Estado de conservación:** ' + p.estado_conservacion + '.' : 'No tenemos registrada una categoría de amenaza para esta especie.');
      if (tiene(q, 'precio', 'cuesta', 'valor', 'comprar', 'venden', 'disponible', 'stock', 'hay')) L.push(p.disponible ? 'Está **disponible** en el vivero' + (p.precio ? ' a ' + BV.precio(p.precio) : '') + '.' + wa : 'Todavía no está disponible: la estamos propagando.' + wa);
      if (!L.length) {
        L.push('**' + p.nombre + '** (' + p.cientifico + '). ' + p.descripcion);
        L.push('**Luz:** ' + p.luz + '\n**Riego:** ' + p.riego);
        if (p.curiosidad) L.push('¿Sabías que…? ' + p.curiosidad);
      }
      L.push('Ficha completa: /especie/' + p.slug);
      return L.join('\n\n');
    }

    if (tiene(q, 'medicin', 'remedio', 'propiedades')) return 'Especies con usos medicinales tradicionales:\n' + lista(plantas.filter((x) => x.medicinal)) + '\n\nRecuerda consultar a un profesional de la salud antes de usarlas.';
    if (tiene(q, 'disponible', 'venden', 'stock', 'comprar', 'precio', 'catalogo')) {
      const d = plantas.filter((x) => x.disponible);
      return (d.length ? 'Hoy tenemos disponibles:\n' + lista(d) : 'Por ahora estamos propagando nuevas plantas.') + '\n\nPrecios y reservas:' + wa;
    }
    if (tiene(q, 'sombra')) return 'Para lugares con sombra o semisombra:\n' + lista(plantas.filter((x) => /sombra/i.test(x.luz))) ;
    if (tiene(q, 'sol ', 'pleno sol', 'mucho sol', 'soleado')) return 'Para lugares con pleno sol:\n' + lista(plantas.filter((x) => /pleno sol/i.test(x.luz)));
    if (tiene(q, 'frio', 'helada', 'nieve', 'altura', 'montana')) return 'Especies muy resistentes al frío:\n' + lista(plantas.filter((x) => /fr[ií]o|helada|nieve/i.test(x.clima)));
    if (tiene(q, 'pajaro', 'aves', 'picaflor', 'abeja', 'polinizador', 'fauna')) return 'Especies que atraen aves y polinizadores:\n' + lista(plantas.filter((x) => /picaflor|abeja|aves|mel[ií]fer/i.test([x.fauna, x.usos && x.usos.join(' ')].join(' '))));
    if (tiene(q, 'seco', 'sequia', 'poca agua')) return 'Especies que toleran períodos secos:\n' + lista(plantas.filter((x) => /seco|sequ[ií]a/i.test(x.riego + ' ' + x.clima)));
    if (tiene(q, 'humedo', 'mucha agua', 'pantano', 'lluvia')) return 'Especies para suelos húmedos:\n' + lista(plantas.filter((x) => /h[uú]med|anegad|pantan/i.test(x.riego + ' ' + x.sustrato)));
    if (tiene(q, 'amenaz', 'peligro', 'conservacion', 'extincion')) return 'Especies con problemas de conservación:\n' + lista(plantas.filter((x) => x.estado_conservacion));
    if (tiene(q, 'helecho')) return 'Helechos del catálogo:\n' + lista(plantas.filter((x) => x.tipo === 'Helecho'));
    if (tiene(q, 'arbusto', 'cerco', 'seto')) return 'Arbustos y especies para cercos vivos:\n' + lista(plantas.filter((x) => x.tipo === 'Arbusto' || /cerco|seto/i.test(x.manejo + (x.usos || []).join(' '))));
    if (tiene(q, 'gracias')) return '¡De nada! Que tu árbol crezca fuerte 🌱';
    return 'No estoy seguro de entender. Puedes preguntarme por una especie (por ejemplo “¿cómo riego el coihue?”), o por árboles para sombra, para el frío, medicinales o disponibles.' + wa;
  }
})();
