/* iStore Boedo: el pedido. Los productos se leen del HTML (data-id, data-name, data-price en cada .prod,
   su foto y, en los combos, el precio tachado para el ahorro), así que para cambiar un precio alcanza con
   editar el HTML. El pedido y los datos de entrega se guardan en el navegador; el pedido se manda armado
   como mensaje de WhatsApp. */
(() => {
  const WHATSAPP = '5491178175842';
  const KEY = 'istore-boedo-pedido';
  const KEY_DATOS = 'istore-boedo-datos';
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.getElementById('pedido');
  const $ = s => dialog.querySelector(s);
  const list = $('[data-pedido-list]'), empty = $('[data-pedido-empty]'), items = $('[data-pedido-items]');
  const form = $('[data-pedido-form]'), foot = $('[data-pedido-foot]'), totalEl = $('[data-pedido-total]');
  const saveRow = $('[data-pedido-saverow]'), saveEl = $('[data-pedido-save]'), unitsEl = $('[data-pedido-units]');
  const undoBar = $('[data-pedido-undo]'), sugg = $('[data-pedido-sugg]'), submit = $('[data-pedido-submit]');

  // $1.700 y $34.000: el punto de miles siempre, también con cuatro cifras
  const ars = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const svg = p => `<svg class="ic-line" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = {
    minus: svg('<path d="M5 12h14"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>'),
    cartPlus: svg('<path d="M4 19a2 2 0 1 0 4 0 2 2 0 0 0-4 0"/><path d="M12.5 17H6V3H4"/><path d="m6 5 14 1-.86 6.02M16.5 13H6"/><path d="M16 19h6M19 16v6"/>'),
  };

  /* ---------- el catálogo, leído de la página ---------- */
  const small = img => (img.getAttribute('srcset') || '').split(',')[0].trim().split(/\s+/)[0] || img.getAttribute('src');
  // las fotos de los combos: el momento de los combos las mueve a su escenario, siempre en el mismo orden
  const comboPics = [...document.querySelectorAll('#combos .mo-ph__pic img')];
  const comboEls = [...document.querySelectorAll('#combos .mo-ph__ch')];
  const catalog = new Map();
  document.querySelectorAll('.prod').forEach(el => {
    const img = el.querySelector('img') || comboPics[comboEls.indexOf(el)];
    const was = el.querySelector('.combo-price s');
    catalog.set(el.dataset.id, {
      el, name: el.dataset.name, price: Number(el.dataset.price), img: img ? small(img) : '',
      save: was ? Math.max(0, Number(was.textContent.replace(/\D/g, '')) - Number(el.dataset.price)) : 0,
    });
  });
  const thumb = id => { const c = catalog.get(id); return `<span class="pedido__thumb">${c?.img ? `<img src="${c.img}" alt="" width="64" height="64" loading="lazy">` : ''}</span>`; };

  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY)) || []; } catch { cart = []; }
  // el precio y el nombre siempre los de la página, aunque el pedido guardado sea de antes de un cambio
  cart = cart.filter(i => i && catalog.has(i.id) && i.qty > 0).map(i => ({ ...i, name: catalog.get(i.id).name, price: catalog.get(i.id).price }));
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {} };
  const units = () => cart.reduce((a, i) => a + i.qty, 0);
  const total = () => cart.reduce((a, i) => a + i.qty * i.price, 0);
  const saving = () => cart.reduce((a, i) => a + i.qty * (catalog.get(i.id)?.save || 0), 0);

  // el total cuenta hasta el número nuevo (450 ms); con "reducir movimiento", o con el panel cerrado, cambia de una
  let shown = null, raf = 0;
  function countTo(to) {
    cancelAnimationFrame(raf);
    const from = shown ?? to;
    shown = to;
    if (from === to || !dialog.open || reduce()) { totalEl.textContent = ars(to); return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - k, 3);
      totalEl.textContent = ars(from + (to - from) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  /* ---------- dibujar ---------- */
  function row(item) {
    const c = catalog.get(item.id);
    const li = document.createElement('li');
    li.dataset.id = item.id;
    li.innerHTML = `${thumb(item.id)}
      <div class="pedido__info"><p class="pedido__name"></p><p class="pedido__unit">${ars(item.price)} c/u${c?.save ? ` · <span class="pedido__ahorro">ahorrás ${ars(c.save)}</span>` : ''}</p></div>
      <button type="button" class="pedido__remove" data-remove>${I.trash}</button>
      <div class="pedido__qty" role="group">
        <button type="button" data-step="-1">${I.minus}</button>
        <output aria-live="polite">${item.qty}</output>
        <button type="button" data-step="1">${I.plus}</button>
      </div>
      <strong class="pedido__sub">${ars(item.qty * item.price)}</strong>`;
    li.querySelector('.pedido__name').textContent = item.name;
    li.querySelector('[data-remove]').setAttribute('aria-label', `Quitar ${item.name}`);
    li.querySelector('.pedido__qty').setAttribute('aria-label', `Cantidad de ${item.name}`);
    li.querySelector('[data-step="-1"]').setAttribute('aria-label', `Uno menos de ${item.name}`);
    li.querySelector('[data-step="1"]').setAttribute('aria-label', `Uno más de ${item.name}`);
    return li;
  }

  let flash = null;   // el producto recién sumado o cambiado, que se marca un momento
  function render() {
    // el foco del teclado sigue en el mismo control después de redibujar
    const a = document.activeElement;
    let keep = null;
    if (a && list.contains(a)) {
      const li = a.closest('li');
      keep = { id: li.dataset.id, idx: [...list.children].indexOf(li),
        sel: a.matches('[data-step="1"]') ? '[data-step="1"]' : a.matches('[data-step="-1"]') ? '[data-step="-1"]' : '[data-remove]' };
    }
    const n = units(), has = cart.length > 0;
    document.querySelectorAll('[data-pedido-count]').forEach(el => { el.textContent = n; el.classList.toggle('is-empty', n === 0); });
    empty.hidden = has; items.hidden = !has; form.hidden = !has; foot.hidden = !has;
    unitsEl.textContent = has ? `${n} ${n === 1 ? 'producto' : 'productos'}` : '';
    const s = saving();
    saveRow.hidden = s === 0;
    saveEl.textContent = '−' + ars(s);
    countTo(total());
    list.replaceChildren(...cart.map(row));
    if (keep) {
      const li = list.querySelector(`li[data-id="${CSS.escape(keep.id)}"]`);
      const to = li ? li.querySelector(keep.sel)
        : !undoBar.hidden ? undoBar.querySelector('[data-undo]')
        : list.children[Math.min(keep.idx, list.children.length - 1)]?.querySelector('[data-remove]') || $('.pedido__close');
      to?.focus();
    }
    if (flash && dialog.open && !reduce()) {
      const li = list.querySelector(`li[data-id="${CSS.escape(flash)}"]`);
      li?.animate([{ boxShadow: '0 0 0 2px var(--action)' }, { boxShadow: '0 0 0 2px transparent' }], { duration: 900, easing: 'ease-out' });
      li?.querySelector('.pedido__sub')?.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    flash = null;
  }

  function add(id) {
    const c = catalog.get(id);
    if (!c) return;
    const found = cart.find(i => i.id === id);
    if (found) found.qty += 1; else cart.push({ id, name: c.name, price: c.price, qty: 1 });
    flash = id;
    hideUndo();
    store(); render();
  }

  /* ---------- quitar un producto o vaciar el pedido, siempre con deshacer ---------- */
  let undo = null, undoT = 0;
  function hideUndo() { clearTimeout(undoT); undo = null; undoBar.hidden = true; }
  function offerUndo(text, restore) {
    undo = restore;
    undoBar.querySelector('[data-undo-text]').textContent = text;
    undoBar.hidden = false;
    clearTimeout(undoT);
    undoT = setTimeout(() => { const f = undoBar.contains(document.activeElement); hideUndo(); if (f) $('.pedido__close').focus(); }, 7000);
  }
  function remove(item) {
    const idx = cart.indexOf(item);
    cart.splice(idx, 1);
    const back = { ...item, qty: Math.max(1, item.qty) };
    offerUndo(`Quitaste ${item.name}.`, () => { cart.splice(Math.min(idx, cart.length), 0, back); return back.id; });
  }
  $('[data-pedido-clear]').addEventListener('click', () => {
    if (!cart.length) return;
    const all = cart.map(i => ({ ...i })), n = units();
    cart = [];
    offerUndo(`Vaciaste el pedido (${n} ${n === 1 ? 'producto' : 'productos'}).`, () => { cart = all; return all[0].id; });
    store(); render();
    undoBar.querySelector('[data-undo]').focus();
  });
  undoBar.querySelector('[data-undo]').addEventListener('click', () => {
    if (!undo) return;
    const id = undo();
    flash = id;
    hideUndo(); store(); render();
    list.querySelector(`li[data-id="${CSS.escape(id)}"] [data-remove]`)?.focus();
  });

  list.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    const item = cart.find(i => i.id === li.dataset.id); if (!item) return;
    const step = e.target.closest('[data-step]');
    if (step) { item.qty += Number(step.dataset.step); flash = item.id; }
    if (e.target.closest('[data-remove]') || item.qty < 1) remove(item);
    store(); render();
  });

  /* ---------- vacío: tres productos para empezar ---------- */
  const SUGG = ['combo-carga', 'airpods-pro-2', 'templado-clear'];
  sugg.replaceChildren(...SUGG.filter(id => catalog.has(id)).map(id => {
    const c = catalog.get(id);
    const li = document.createElement('li');
    li.innerHTML = `${thumb(id)}<span><span class="pedido__sname"></span><span class="pedido__sprice">${ars(c.price)}</span></span>
      <button type="button" class="pedido__sadd" data-sugg="${id}">${I.cartPlus}<span>Agregar</span></button>`;
    li.querySelector('.pedido__sname').textContent = c.name;
    li.querySelector('button').setAttribute('aria-label', `Agregar ${c.name} al pedido`);
    return li;
  }));
  sugg.addEventListener('click', e => {
    const b = e.target.closest('[data-sugg]'); if (!b) return;
    add(b.dataset.sugg);
    list.querySelector(`li[data-id="${CSS.escape(b.dataset.sugg)}"] [data-step="1"]`)?.focus();
  });
  $('[data-pedido-browse]').addEventListener('click', () => {
    close().then(() => { const to = document.getElementById('productos'); if (!to) return; if (window.iStoreGlide) window.iStoreGlide(to); else to.scrollIntoView(); });
  });

  /* ---------- "Agregar al pedido" en el catálogo: suma y el botón lo confirma por un momento ---------- */
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const prod = btn.closest('.prod');
    if (!prod) return;
    add(prod.dataset.id);
    const label = btn.dataset.label || (btn.dataset.label = btn.innerHTML);
    btn.innerHTML = 'Agregado<span class="add-more"> al pedido</span>';
    btn.setAttribute('data-added', '');
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.innerHTML = label; btn.removeAttribute('data-added'); }, 1600);
    // el salto de la cuenta y el vuelo de la foto los hace js/animaciones.js
  });

  /* ---------- abrir y cerrar: el panel entra desde la derecha y sale por el mismo lado ---------- */
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  function open() {
    if (dialog.open) return;
    dialog.showModal();
    if (reduce()) return;
    dialog.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 420, easing: EASE });
    dialog.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, pseudoElement: '::backdrop' });
    [...list.children].forEach((li, i) => li.animate([{ transform: 'translateX(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 420, delay: 120 + i * 50, easing: EASE, fill: 'backwards' }));
  }
  let closing = null;
  function close() {
    if (!dialog.open) return Promise.resolve();
    if (closing) return closing;
    const done = () => { dialog.close(); dialog.getAnimations({ subtree: true }).forEach(a => a.cancel()); closing = null; hideUndo(); };
    if (reduce()) { done(); return Promise.resolve(); }
    dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, pseudoElement: '::backdrop', fill: 'forwards' });
    closing = dialog.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: 260, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' })
      .finished.then(done, done);
    return closing;
  }
  document.querySelectorAll('[data-pedido-open]').forEach(b => b.addEventListener('click', open));
  $('[data-pedido-close]').addEventListener('click', () => close());
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });

  // "Pedir por WhatsApp": sin productos abre WhatsApp directo; con productos abre el pedido para revisarlo
  document.querySelectorAll('[data-pedido-send]').forEach(a => a.addEventListener('click', e => {
    if (!cart.length) return;
    e.preventDefault();
    open();
  }));

  /* ---------- los datos de entrega: se recuerdan para la próxima ---------- */
  const fields = { nombre: form.querySelector('#p-nombre'), zona: form.querySelector('#p-zona'), detalle: form.querySelector('#p-detalle') };
  const radios = [...form.querySelectorAll('input[name="entrega"]')];
  let datos = {};
  try { datos = JSON.parse(localStorage.getItem(KEY_DATOS)) || {}; } catch { datos = {}; }
  Object.entries(fields).forEach(([k, f]) => { if (datos[k]) f.value = datos[k]; });
  radios.forEach(r => { r.checked = r.value === datos.entrega; });
  const keepDatos = () => {
    datos = { nombre: fields.nombre.value, zona: fields.zona.value, detalle: fields.detalle.value, entrega: radios.find(r => r.checked)?.value || '' };
    try { localStorage.setItem(KEY_DATOS, JSON.stringify(datos)); } catch {}
  };
  form.addEventListener('input', e => {
    keepDatos();
    const f = e.target;
    if (f.name === 'entrega') { radios.forEach(r => r.setAttribute('aria-invalid', 'false')); form.querySelector('#p-entrega-err').hidden = true; return; }
    if (f.getAttribute('aria-invalid') === 'true' && f.value.trim()) {
      f.setAttribute('aria-invalid', 'false');
      const err = form.querySelector('#' + f.id + '-err'); if (err) err.hidden = true;
    }
  });

  // errores bajo cada campo, revisados al enviar; el primero que falta toma el foco
  form.addEventListener('submit', e => {
    e.preventDefault();
    let first = null;
    [fields.nombre, fields.zona].forEach(f => {
      const bad = !f.value.trim();
      f.setAttribute('aria-invalid', bad ? 'true' : 'false');
      form.querySelector('#' + f.id + '-err').hidden = !bad;
      if (bad && !first) first = f;
    });
    const chosen = radios.find(r => r.checked);
    radios.forEach(r => r.setAttribute('aria-invalid', chosen ? 'false' : 'true'));
    form.querySelector('#p-entrega-err').hidden = !!chosen;
    if (!chosen && !first) first = radios[0];
    if (first) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: 'center', behavior: reduce() ? 'auto' : 'smooth' }); return; }
    if (!cart.length) return;
    const lines = cart.map(i => `• ${i.qty}x ${i.name}: ${ars(i.qty * i.price)}`);
    const s = saving();
    const msg = [
      'Hola iStore Boedo, quiero hacer este pedido:', '',
      '*Mis datos*', `Nombre: ${fields.nombre.value.trim()}`, `Zona: ${fields.zona.value.trim()}`, '',
      '*Entrega*', chosen.value, `Detalles: ${fields.detalle.value.trim() || 'sin detalles'}`, '',
      '*Productos*', ...lines, '',
      ...(s ? [`Ahorro con combos: ${ars(s)}`] : []),
      `*Total estimado: ${ars(total())}*`, '',
      '¿Me confirman stock y costo de entrega?'
    ].join('\n');
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    const label = submit.querySelector('span');
    label.textContent = 'Abrimos WhatsApp con tu pedido';
    clearTimeout(submit._t);
    submit._t = setTimeout(() => { label.textContent = 'Enviar pedido por WhatsApp'; }, 2600);
  });

  // dólar blue de referencia (dolarapi.com), en la línea de precios del catálogo
  const dolar = document.querySelector('[data-dolar]');
  if (dolar) fetch('https://dolarapi.com/v1/dolares/blue')
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d && d.venta) dolar.textContent = `Dólar blue de referencia: ${ars(Math.round(d.venta))}.`; })
    .catch(() => {});

  render();
})();
