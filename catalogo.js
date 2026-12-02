(async function () {
  BV.contacto();
  const lista = document.getElementById('lista');
  const conteo = document.getElementById('conteo');
  const buscar = document.getElementById('buscar');
  const soloDisp = document.getElementById('solo-disp');
  const soloMed = document.getElementById('solo-med');
  const botones = Array.from(document.querySelectorAll('.segmento'));
  let tipo = '';
  let todas = [];

  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function pintar() {
    const q = norm(buscar.value.trim());
    const res = todas.filter((p) =>
      (!tipo || p.tipo === tipo) &&
      (!soloDisp.checked || p.disponible) &&
      (!soloMed.checked || p.medicinal) &&
      (!q || norm(p.nombre + ' ' + p.cientifico + ' ' + p.nombre_alt).includes(q)));
    const destacada = res.find((p) => p.destacada);
    const resto = res.filter((p) => p !== destacada);
    lista.innerHTML = res.length
      ? (destacada ? BV.tarjetaDestacada(destacada) : '') + resto.map(BV.tarjeta).join('')
      : '<p class="vacio" style="grid-column:1/-1">No hay especies con esos filtros.</p>';
    BV.completarFotos(lista);
    conteo.textContent = res.length + (res.length === 1 ? ' especie' : ' especies');
  }

  botones.forEach((b) => b.addEventListener('click', () => {
    tipo = b.dataset.tipo;
    botones.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    pintar();
  }));
  [buscar, soloDisp, soloMed].forEach((el) => el.addEventListener('input', pintar));

  try {
    todas = await BV.especies();
    // Disponibles primero, luego por orden
    todas.sort((a, b) => (b.disponible - a.disponible) || ((a.orden || 0) - (b.orden || 0)));
    pintar();
  } catch (e) {
    console.error(e);
    lista.innerHTML = '<p class="vacio">No pudimos cargar el catálogo. Intenta de nuevo más tarde.</p>';
  }
})();
