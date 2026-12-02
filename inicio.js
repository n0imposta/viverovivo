(async function () {
  BV.contacto();
  const cont = document.getElementById('destacadas');
  try {
    const todas = await BV.especies();
    const n = document.getElementById('n-especies');
    if (n && todas.length) n.textContent = todas.length + ' especies';
    const insignia = todas.find((p) => p.destacada) || null;
    const resto = todas.filter((p) => p !== insignia && p.disponible).slice(0, 4);
    cont.innerHTML = (insignia ? BV.tarjetaDestacada(insignia) : '') + resto.map(BV.tarjeta).join('');
    BV.completarFotos(cont);
  } catch (e) {
    console.error(e);
    cont.innerHTML = '<p class="vacio">No pudimos cargar el catálogo. <a href="/catalogo">Intenta aquí</a>.</p>';
  }
})();
