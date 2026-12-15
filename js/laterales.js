/* iStore Boedo: las columnas de productos de los costados (estilos en css/laterales.css).
   Se arman con los productos que ya están en la página (su foto, nombre y precio), así que un precio
   cambiado en el HTML cambia también acá. Son decoración (aria-hidden): el mismo contenido está en la
   página. Un clic en una lleva al producto. Solo se arman en pantallas de 1280px o más. */
(() => {
  const wide = matchMedia('(min-width: 1280px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ars = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // la versión más chica de cada foto (la primera del srcset)
  const small = img => (img.getAttribute('srcset') || '').split(',')[0].trim().split(/\s+/)[0] || img.getAttribute('src');

  let built = false;
  function build() {
    if (built) return;
    built = true;
    // las fotos de los combos: el momento de los combos las saca de cada capítulo para su escenario,
    // pero siempre en el mismo orden que los capítulos
    const comboPics = [...document.querySelectorAll('#combos .mo-ph__pic img')];
    const comboEls = [...document.querySelectorAll('#combos .mo-ph__ch')];
    const items = [...document.querySelectorAll('.prod')].map(el => {
      const img = el.querySelector('img') || comboPics[comboEls.indexOf(el)];
      const was = el.querySelector('.combo-price s');
      return { el, name: el.dataset.name, price: +el.dataset.price, src: img && small(img),
               save: was ? (+was.textContent.replace(/\D/g, '') - +el.dataset.price) : 0, combo: el.matches('.mo-ph__ch') };
    }).filter(i => i.src);
    const singles = items.filter(i => !i.combo);
    const combos = items.filter(i => i.combo);
    // izquierda: los productos sueltos; derecha: los combos intercalados con cuatro productos
    const extra = singles.filter((_, k) => k % 2 === 0).slice(0, 4);
    const right = combos.flatMap((c, k) => extra[k] ? [c, extra[k]] : [c]);

    const rail = (list, side) => {
      const box = document.createElement('div');
      box.className = `rail rail--${side}`;
      box.setAttribute('aria-hidden', 'true');
      const track = document.createElement('div');
      track.className = 'rail__track';
      [...list, ...list].forEach(i => {
        const it = document.createElement('div');
        it.className = 'rail__item';
        it.title = i.name;
        const img = new Image();
        img.src = i.src; img.alt = ''; img.decoding = 'async';
        const price = document.createElement('span');
        price.className = 'rail__price';
        price.textContent = ars(i.price);
        it.append(img, price);
        if (i.save > 0) {
          const s = document.createElement('span');
          s.className = 'rail__save';
          s.textContent = `−${ars(i.save)}`;
          it.append(s);
        }
        it.addEventListener('click', () => go(i));
        track.append(it);
      });
      box.append(track);
      document.body.append(box);
    };
    rail(singles, 'left');
    rail(right, 'right');

    // el botón para frenar el movimiento
    if (!reduce) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rails-toggle';
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', 'Pausar el movimiento de los costados');
      b.innerHTML = '<svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>'
                  + '<svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11a.8.8 0 0 0 1.2.7l9-5.5a.8.8 0 0 0 0-1.4l-9-5.5A.8.8 0 0 0 4 2.5Z"/></svg>';
      b.addEventListener('click', () => {
        const on = document.documentElement.classList.toggle('rails-paused');
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', on ? 'Reanudar el movimiento de los costados' : 'Pausar el movimiento de los costados');
      });
      document.body.append(b);
    }
    show();
  }

  // un clic lleva al producto (a los combos, a su sección) y lo marca un momento
  function go(i) {
    const to = i.combo ? document.getElementById('combos') : i.el;
    if (window.iStoreGlide) window.iStoreGlide(to, i.combo ? 0 : Math.max(0, (innerHeight - to.offsetHeight) / 2));
    else to.scrollIntoView({ block: i.combo ? 'start' : 'center' });
    if (!i.combo) { i.el.classList.remove('is-ping'); void i.el.offsetWidth; i.el.classList.add('is-ping'); }
  }

  // aparecen cuando la portada ya quedó atrás
  const hero = document.querySelector('.hero');
  function show() {
    const past = !hero || hero.getBoundingClientRect().bottom < innerHeight * 0.45;
    document.documentElement.classList.toggle('rails-on', past);
  }
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (built) show(); }); } }, { passive: true });

  if (wide.matches) build();
  wide.addEventListener('change', e => { if (e.matches) build(); });
})();
