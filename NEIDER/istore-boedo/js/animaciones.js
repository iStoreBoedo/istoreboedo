/* iStore Boedo: la capa de animación de la página (sobre la del kit, assets/motion).
   Idea: "sacar un producto del estante". Todo se acomoda con un ease-out corto, nada rebota.
   - Con movimiento: fotos que se abren como la tapa de una caja y textos que se acomodan cada vez que
     entran en pantalla (bajando o subiendo), la línea de los pasos, el producto que vuela al pedido.
   - Con "reducir movimiento" del sistema: nada se desplaza; solo cambios de color (los pasos, la cuenta).
   - Sin JS o al imprimir: todo se ve quieto y completo. Lo que recibe el foco del teclado aparece al instante.
   Se usa la Web Animations API: así el estilo de reposo nunca esconde nada y el CSS del kit no la pisa. */
(() => {
  const html = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (html.dataset.motion === 'off') return;
  html.classList.add(reduce ? 'anim-soft' : 'anim-full');

  const EASE = 'cubic-bezier(.2,.7,.2,1)';
  const play = (el, frames, opts) => el.animate(frames, { duration: 650, easing: EASE, fill: 'backwards', ...opts });

  /* ---------- la barra: vidrio al bajar y una línea de progreso ---------- */
  const nav = document.querySelector('.nav');
  if (nav) {
    const bar = document.createElement('span');
    bar.className = 'nav__progress';
    bar.setAttribute('aria-hidden', 'true');
    nav.append(bar);
    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
      nav.classList.toggle('is-scrolled', y > 8);
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
  }

  /* ---------- lo que entra en pantalla, cada vez, bajando o subiendo ----------
     Fuera de la pantalla todo está quieto en su lugar. Cuando un bloque se acerca al borde (80px antes de
     asomar) arranca su entrada desde ese lado: al bajar, el texto sube a su lugar y las fotos se abren
     hacia abajo; al subir, al revés. Cuando sale entero, se corta lo que quedaba y queda listo para la
     próxima. Con "reducir movimiento" nada se mueve. dir: 1 = viene de abajo, -1 = viene de arriba. */
  const reveals = new Map();   // bloque -> { run(demora, dir), reset() }
  const each = (el, fn) => [el, ...el.querySelectorAll('*')].forEach(n => n.getAnimations().forEach(a => { if (a.effect?.getComputedTiming().iterations === 1) fn(a); }));

  const radius = el => getComputedStyle(el).borderTopLeftRadius || '0px';
  const lid = (box, dir) => dir > 0 ? `inset(16% 0% 0% 0% round ${radius(box)})` : `inset(0% 0% 16% 0% round ${radius(box)})`;
  // una foto en su marco: se abre como una tapa mientras la foto se acomoda
  const photoRun = (box, delay, dir) => {
    play(box, [{ clipPath: lid(box, dir) }, { clipPath: `inset(0% 0% 0% 0% round ${radius(box)})` }], { duration: 900, delay });
    const img = box.querySelector('img');
    if (img) play(img, [{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 1200, delay });
  };
  // un bloque de texto: se corre 18px a su lugar; un título, un poco más lento y desde más lejos
  const rise = (el, delay, dir) => play(el, [{ transform: `translateY(${18 * dir}px)` }, { transform: 'none' }], { delay });
  const title = (el, delay, dir) => play(el, [{ transform: `translateY(${0.4 * dir}em)` }, { transform: 'none' }], { duration: 900, delay });

  // los títulos de sección y su línea
  document.querySelectorAll('main > section:not(.hero) h2, .closing h2').forEach(h => {
    reveals.set(h, { run: (d, dir) => title(h, d, dir) });
    const p = h.nextElementSibling;
    if (p && p.matches('p')) reveals.set(p, { run: (d, dir) => rise(p, d + 140, dir) });
  });

  // las tarjetas de producto: la foto se abre y después se acomoda el texto (al subir, de abajo hacia arriba)
  const card = (el, media) => {
    const text = [...el.children].filter(c => c !== media);
    reveals.set(el, {
      run: (d, dir) => {
        if (media) photoRun(media, d, dir);
        (dir > 0 ? text : [...text].reverse()).forEach((c, i) => rise(c, d + 160 + i * 50, dir));
      },
    });
  };
  document.querySelectorAll('.tile.prod').forEach(el => card(el, el.querySelector('.tile__media')));
  // los combos: con pantalla de 600px o más los mueve su propio momento (photo-chapters); si no, como tarjetas
  if (innerHeight < 600) document.querySelectorAll('#combos .mo-ph__ch').forEach(el => card(el, el.querySelector('.mo-ph__pic')));

  // envíos: la foto, los pasos uno por uno y la línea que los une (al subir, del 4 al 1)
  const envPic = document.querySelector('#envios img')?.parentElement;
  if (envPic) reveals.set(envPic, { run: (d, dir) => photoRun(envPic, d, dir) });
  const steps = document.querySelector('#envios .steps');
  if (steps) {
    const items = [...steps.children].filter(li => li.matches('li'));
    const nums = items.map(li => li.querySelector('.step-num')).filter(Boolean);
    let line = null;
    if (nums.length > 1) {
      line = document.createElement('span');
      line.className = 'steps__line';
      line.setAttribute('aria-hidden', 'true');
      steps.append(line);
      // del centro del 1 al centro del último, medida en el layout (offsetTop: una animación en curso no la corre)
      const off = (el, k) => { let v = 0; while (el && el !== steps) { v += el[k]; el = el.offsetParent; } return v; };
      const place = () => {
        const a = nums[0], b = nums[nums.length - 1];
        line.style.left = `${off(a, 'offsetLeft') + a.offsetWidth / 2 - 1}px`;
        line.style.top = `${off(a, 'offsetTop') + a.offsetHeight / 2}px`;
        line.style.height = `${off(b, 'offsetTop') - off(a, 'offsetTop')}px`;
      };
      place();
      new ResizeObserver(place).observe(steps);
      document.fonts?.ready.then(place);
    }
    // en reposo los números están llenos y la línea completa
    let timers = [];
    const reset = () => { timers.forEach(clearTimeout); timers = []; nums.forEach(n => n.classList.add('is-on')); };
    reset();
    reveals.set(steps, {
      run: (d, dir) => {
        const gap = 260;
        nums.forEach(n => n.classList.remove('is-on'));
        (dir > 0 ? items : [...items].reverse()).forEach((li, i) => rise(li, d + i * gap, dir));
        (dir > 0 ? nums : [...nums].reverse()).forEach((n, i) => timers.push(setTimeout(() => {
          n.classList.add('is-on');
          n.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.12)', offset: .6 }, { transform: 'scale(1)' }], { duration: 380, easing: EASE });
        }, d + 200 + i * gap)));
        if (line) {
          line.style.transformOrigin = dir > 0 ? '50% 0' : '50% 100%';
          play(line, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: gap * (nums.length - 1), delay: d + 200, easing: 'linear' });
        }
      },
      reset,
    });
  }

  // preguntas y contacto
  document.querySelectorAll('.faq__item, .faq-contact > *').forEach(el => reveals.set(el, { run: (d, dir) => rise(el, d, dir) }));
  // el botón final de WhatsApp no se mueve: es la acción principal y queda quieto

  if (!reduce) {
    // Se revisa en cada cuadro de scroll. Un salto (una recarga a mitad de página, más de una pantalla en
    // un cuadro) no anima: lo que queda a la vista ya está en su lugar. El foco del teclado tampoco espera.
    const M = 80;
    const near = r => r.top < innerHeight + M && r.bottom > -M;
    const state = new Map();
    for (const el of reveals.keys()) state.set(el, near(el.getBoundingClientRect()));
    const settle = el => { each(el, a => a.finish()); reveals.get(el).reset?.(); };
    let lastY = scrollY;
    const check = () => {
      const jumped = Math.abs(scrollY - lastY) > innerHeight * 0.9;
      lastY = scrollY;
      const focus = document.activeElement;
      const hits = [];
      for (const [el, wasNear] of state) {
        const r = el.getBoundingClientRect();
        const isNear = near(r);
        if (isNear === wasNear) continue;
        state.set(el, isNear);
        if (!isNear) { each(el, a => a.cancel()); reveals.get(el).reset?.(); }   // salió: queda en reposo
        else if (!jumped && !el.contains(focus)) hits.push([el, r, r.top > innerHeight / 2 ? 1 : -1]);
      }
      // en el orden en que aparecen: de arriba hacia abajo al bajar, al revés al subir
      hits.sort((a, b) => a[2] * ((a[1].top - b[1].top) || (a[1].left - b[1].left)))
        .forEach(([el, , dir], i) => reveals.get(el).run(Math.min(i, 5) * 90, dir));
    };
    let queued = false;
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; check(); }); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('focusin', e => { for (const el of state.keys()) if (el.contains(e.target)) settle(el); });
    addEventListener('beforeprint', () => { for (const el of state.keys()) settle(el); });
  }

  /* ---------- los links del menú (y todo link a una parte de la página): un viaje suave hasta ahí ----------
     Un desplazamiento propio (no el del navegador, que no se mueve en todos): arranca y llega despacio,
     dura entre 0,5 y 1,2 s según la distancia, recalcula el destino en cada cuadro (por si algo carga en el
     camino) y se corta si la persona usa la rueda, el dedo o el teclado. El foco pasa al destino, como en un
     salto normal; "Ir al contenido" salta al instante. Con "reducir movimiento", salta. */
  let glideRaf = 0, glideEnd = 0;
  const glideTo = (el, gap = 0) => {
    cancelAnimationFrame(glideRaf); clearTimeout(glideEnd);
    const goal = () => Math.max(0, Math.min(el.getBoundingClientRect().top + scrollY - gap, document.documentElement.scrollHeight - innerHeight));
    const from = scrollY, d0 = goal() - from;
    if (reduce || Math.abs(d0) < 2) { scrollTo(0, goal()); return; }
    const dur = Math.min(1200, 500 + Math.abs(d0) * 0.1);
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const stop = () => { cancelAnimationFrame(glideRaf); clearTimeout(glideEnd); ['wheel', 'touchstart', 'keydown'].forEach(t => removeEventListener(t, stop)); };
    // si el navegador saltea cuadros (una pestaña en segundo plano), igual termina en el lugar exacto
    glideEnd = setTimeout(() => { stop(); scrollTo(0, goal()); }, dur + 120);
    ['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, stop, { passive: true }));
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      scrollTo(0, from + (goal() - from) * ease(k));
      if (k < 1) glideRaf = requestAnimationFrame(step); else stop();
    };
    glideRaf = requestAnimationFrame(step);
  };
  window.iStoreGlide = glideTo;   // las columnas de los costados y el carrito viajan igual
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.matches('.skip-link')) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    const to = id ? document.getElementById(id) : null;
    if (!to) return;
    e.preventDefault();
    const nav = document.querySelector('.nav');
    // una sección arranca justo en su borde; algo dentro de una sección, debajo de la barra con aire
    glideTo(to, to.matches('main > section, footer') ? 0 : (nav ? nav.offsetHeight : 0) + 24);
    if (history.pushState) history.pushState(null, '', '#' + id);
    if (!to.hasAttribute('tabindex') && !to.matches('a, button, input, select, textarea')) to.setAttribute('tabindex', '-1');
    to.focus({ preventScroll: true });
  });

  /* ---------- agregar al pedido: la foto vuela hasta "Mi pedido" ---------- */
  const bump = () => document.querySelectorAll('[data-pedido-count], [data-pedido-open] .ic-cart').forEach(b => {
    b.getAnimations().forEach(a => a.cancel());
    reduce ? b.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 400 })
      : b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)', offset: .4 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  });
  const target = () => [...document.querySelectorAll('[data-pedido-open] .ic-cart')].find(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(b).visibility !== 'hidden';
  });
  // la foto de cada producto; la de un combo, donde la haya dejado el momento de los combos
  const comboPics = [...document.querySelectorAll('#combos .mo-ph__pic img')];
  const comboEls = [...document.querySelectorAll('#combos .mo-ph__ch')];
  const photoOf = prod => prod.querySelector('img') || comboPics[comboEls.indexOf(prod)];
  const onScreen = r => r.width > 0 && Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) > r.height * 0.4;
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-add]');
    const prod = btn?.closest('.prod');
    if (!prod) return;
    const img = photoOf(prod);
    const to = target();
    if (reduce || !img || !to) { bump(); return; }
    // sale de la foto si se ve; si la foto quedó fuera de la pantalla, del botón
    const ir = img.getBoundingClientRect();
    const a = onScreen(ir) ? ir : btn.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const size = Math.max(56, Math.min(140, a.width, onScreen(ir) ? a.height : 96));
    const x0 = a.left + a.width / 2 - size / 2, y0 = a.top + a.height / 2 - size / 2;
    const dx = b.left + b.width / 2 - (x0 + size / 2), dy = b.top + b.height / 2 - (y0 + size / 2);
    // vuela una copia de la foto ya decodificada (no un fondo nuevo), así nunca arranca como un cuadrado vacío
    const fly = document.createElement('div');
    fly.className = 'fly';
    fly.setAttribute('aria-hidden', 'true');
    const pic = new Image();
    pic.alt = '';
    pic.src = img.currentSrc || img.src;
    fly.append(pic);
    Object.assign(fly.style, { left: `${x0}px`, top: `${y0}px`, width: `${size}px`, height: `${size}px` });
    const lift = Math.min(120, Math.abs(dy) * 0.35 + 40);
    const go = () => {
      document.body.append(fly);
      fly.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1, borderRadius: '18px' },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - lift}px) scale(.5)`, opacity: 1, borderRadius: '30%', offset: .55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.14)`, opacity: .4, borderRadius: '50%' },
      ], { duration: 760, easing: 'cubic-bezier(.55,0,.25,1)' }).finished.then(() => { fly.remove(); bump(); }, () => fly.remove());
    };
    // espera la foto lista, como mucho 150 ms
    let went = false;
    const once = () => { if (!went) { went = true; go(); } };
    (pic.decode ? pic.decode() : Promise.resolve()).then(once, once);
    setTimeout(once, 150);
  });
})();
