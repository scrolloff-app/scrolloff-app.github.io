(() => {
  'use strict';
  const I18N = window.SCROLLOFF_I18N;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Si GSAP no arriba (xarxa del cole, bloquejador…), la web funciona igual, sense moviment.
  const motion = !reduce && !!(window.gsap && window.ScrollTrigger);
  document.documentElement.classList.remove('no-js');

  // ---------- Idioma ----------
  const LANGS = ['ca', 'es', 'en'];
  function pickLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (LANGS.includes(fromUrl)) return fromUrl;
    try { const saved = localStorage.getItem('scrolloff.lang'); if (LANGS.includes(saved)) return saved; } catch (_) {}
    for (const l of navigator.languages || [navigator.language]) {
      const code = (l || '').slice(0, 2).toLowerCase();
      if (LANGS.includes(code)) return code;
    }
    return 'ca';
  }
  let lang = pickLang();
  const t = (key) => (I18N[lang] && I18N[lang][key] !== undefined ? I18N[lang][key] : I18N.ca[key]);
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const listeners = [];
  const onLang = (fn) => { listeners.push(fn); fn(); };

  // Parteix un text en paraules (cada una dins d'una màscara) per animar-les.
  function split(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w) => `<span class="w"><span class="wi">${esc(w)}</span></span>`).join(' ');
  }

  function applyLang() {
    document.documentElement.lang = lang;
    const publicUrl = `https://scrolloff-app.github.io/?lang=${lang}`;
    $('link[rel="canonical"]').href = publicUrl;
    $('meta[property="og:url"]').content = publicUrl;
    $$('[data-i18n]').forEach((el) => {
      const v = t(el.dataset.i18n);
      if (typeof v === 'string') el.textContent = v;
    });
    $$('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':');
        const v = t(key);
        if (typeof v === 'string') el.setAttribute(attr, v);
      });
    });
    $$('[data-i18n-alt]').forEach((el) => {
      const v = t(el.dataset.i18nAlt);
      if (typeof v === 'string') el.alt = v;
    });
    $$('[data-split], [data-scrub]').forEach(split);
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    listeners.forEach((fn) => fn());
  }
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.lang === lang) return;
    const anchor = $$('main > section, footer').find((el) => el.getBoundingClientRect().bottom > 120);
    const anchorTop = anchor?.getBoundingClientRect().top;
    lang = b.dataset.lang;
    try { localStorage.setItem('scrolloff.lang', lang); } catch (_) {}
    const next = new URL(location.href);
    next.searchParams.set('lang', lang);
    history.replaceState(null, '', next);
    applyLang();
    if (motion) ScrollTrigger.refresh();
    if (anchor && anchorTop !== undefined) {
      const shift = anchor.getBoundingClientRect().top - anchorTop;
      if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: 'instant' });
    }
  }));

  // iPhone invitation is shown once on this device. If storage is blocked, stay quiet.
  const invitation = $('[data-install-invite]');
  $('[data-install-dismiss]')?.addEventListener('click', () => { invitation.hidden = true; });
  requestAnimationFrame(() => {
    if (!invitation || !/iPhone/i.test(navigator.userAgent) || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
    try {
      if (localStorage.getItem('scrolloff.install.seen')) return;
      localStorage.setItem('scrolloff.install.seen', '1');
    } catch (_) { return; }
    invitation.hidden = false;
  });

  // ---------- Formulari: s'envia de veritat (Supabase), sense dependre del correu ----------
  // Clau pública (la mateixa que porta l'app): només pot inserir; les regles de la base
  // de dades no deixen llegir res i limiten els enviaments.
  const SB_URL = 'https://qaijwaowtenjuuxqabtq.supabase.co/rest/v1/feedback';
  const SB_KEY = 'sb_publishable_awxkvjC9sHhdO739ash_Sw_CfmD8nmB';
  const form = $('[data-join]'), msg = $('[data-join-msg]'), sendBtn = $('[data-join-btn]');
  const os = 'Android';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#join-email');
    const email = input.value.trim();
    if (!input.checkValidity() || !email) { input.reportValidity(); input.focus(); return; }
    const showDone = () => {
      $('[data-join-ok-sub]').textContent = fill(t('form.okSub'), { email });
      $('[data-join-body]').hidden = true; $('[data-join-done]').hidden = false;
    };
    if (form.website.value) { showDone(); return; } // camp trampa per a robots
    sendBtn.disabled = true; msg.className = 'form-msg sending'; msg.textContent = t('form.sending');
    try {
      const res = await fetch(SB_URL, {
        method: 'POST',
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ category: 'other', message: fill(t('form.msg'), { os }), contact_email: email, platform: 'web', locale: lang }),
      });
      if (!res.ok) throw new Error(String(res.status));
      msg.textContent = '';
      showDone();
    } catch (_) {
      msg.className = 'form-msg'; msg.textContent = t('form.err');
    } finally {
      sendBtn.disabled = false;
    }
  });


  // The intro animates only the mark. Content and download stay available.
  const intro = $('[data-logo-intro]'), skipIntro = $('[data-intro-skip]');
  const endIntro = () => { intro.classList.add('intro-complete'); skipIntro.hidden = true; };
  if (reduce) endIntro();
  else {
    skipIntro.hidden = false;
    skipIntro.addEventListener('click', endIntro);
    addEventListener('keydown', (event) => { if (event.key === 'Escape') endIntro(); });
    addEventListener('scroll', endIntro, { once: true, passive: true });
    setTimeout(endIntro, 1200);
  }

  // Native sticky positioning; the nearest visible feature selects the real screenshot.
  const steps = $$('[data-feature]'), shots = $$('[data-feature-shot]');
  const wide = matchMedia('(min-width: 601px)');
  let selected = -1;
  function selectFeature(index) {
    if (index === selected) return;
    selected = index;
    steps.forEach((step, i) => step.classList.toggle('is-current', i === index));
    shots.forEach((shot, i) => {
      shot.hidden = i !== index;
      shot.classList.toggle('on', i === index);
      if (i === index) shot.loading = 'eager';
    });
    if (motion && wide.matches) gsap.fromTo(shots[index], { opacity: .7, y: 8 }, { opacity: 1, y: 0, duration: .45, ease: 'power3.out', overwrite: true });
  }
  steps.forEach((step, index) => step.addEventListener('focusin', () => selectFeature(index)));
  const top = $('[data-top]'), track = $('[data-story-track]'), dot = $('[data-story-dot]');
  function updateScroll() {
    top.classList.toggle('scrolled', scrollY > 30);
    if (wide.matches) {
      const target = innerHeight * .52;
      const closest = steps.reduce((best, step, index) => {
        const rect = step.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - target);
        return distance < best.distance ? {index, distance} : best;
      }, {index: 0, distance: Infinity});
      selectFeature(closest.index);
    }
    const rect = track.getBoundingClientRect();
    const travel = Math.max(0, track.querySelector('.story-rail').clientHeight - dot.offsetHeight);
    const progress = Math.min(1, Math.max(0, (innerHeight * .6 - rect.top) / rect.height));
    dot.style.transform = 'translateY(' + (progress * travel).toFixed(1) + 'px)';
    const max = document.documentElement.scrollHeight - innerHeight;
    $('[data-progress]').style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scrollY / max) : 0) + ')';
  }
  let scrollQueued = false;
  const queueScroll = () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; updateScroll(); });
  };
  addEventListener('scroll', queueScroll, {passive: true});
  addEventListener('resize', queueScroll, {passive: true});
  onLang(queueScroll);
  applyLang();
  selectFeature(0);
  updateScroll();

  if (motion) {
    gsap.registerPlugin(ScrollTrigger);
    // Product fragments move slightly as the first screen leaves, never covering the text.
    gsap.to('[data-hero-pieces]', { y: -20, ease: 'none', scrollTrigger: {trigger: '.hero', start: 'top top', end: 'bottom top', scrub: .5} });
    $$('[data-split]').forEach((el) => {
      gsap.from($$('.wi', el), { y: 16, duration: .65, ease: 'power3.out', stagger: .06, scrollTrigger: { trigger: el, start: 'top 96%', once: true } });
    });
    $$('.feature-copy > p, .usage-detail, .story-chapter, .portrait-placeholder, .about-copy > p, .closing-phone').forEach((el) => {
      gsap.from(el, { y: 20, duration: .7, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 96%', once: true } });
    });
    document.fonts.ready.then(() => { ScrollTrigger.refresh(); queueScroll(); });
  }
})();
