/* Hover sounds: soft singing-bowl and chime tones on the menu, logo and buttons.
   Synthesized in the browser, no audio files. Mouse only. Browsers keep audio
   silent until the first click or key press on a page, so nothing plays before that.
   Visitors switch it with the small Sound control this script adds ("Sound: on" at the bottom of the footer);
   their choice is remembered. DEFAULT_ON decides what a new visitor gets.
   Tune: VOLUME is the overall level, MAP decides which element gets which voice. */
(function () {
  'use strict';

  var DEFAULT_ON = true;
  var VOLUME = 0.06;                 // overall level, 0 to 1. Keep it low.
  var GAP = 90;                      // shortest time between two sounds, ms
  // G major pentatonic: every note sounds good over every other, so tails can blend
  var SCALE = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
  var DEEP = 196.0;

  // First match wins. voice: bowl (pitch by position), deep, strike, chime
  var MAP = [
    { sel: '.nav__link', voice: 'bowl' },
    { sel: '.nav__dropdown-link', voice: 'chime', level: 0.8 },
    { sel: '.nav__brand', voice: 'deep' },
    { sel: '.btn, .nav__cta, .btn-submit, .inquiry-form-card__button, .newsletter-strip__btn', voice: 'strike' }
  ];

  // Where the Sound control goes: first spot found on the page wins
  var TOGGLE = {
    icon: false,
    spots: [{ sel: '.footer__bottom', cls: 'footer__credit', before: '.footer__credit:last-child',
              css: '.hs-toggle.footer__credit{font-size:0.78rem}.hs-toggle:hover{color:#fff}' }]
  };

  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !window.matchMedia) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var enabled = DEFAULT_ON;
  try {
    var saved = localStorage.getItem('hoverSound');
    if (saved === 'on') enabled = true;
    if (saved === 'off') enabled = false;
  } catch (e) {}

  var ALL = MAP.map(function (m) { return m.sel; }).join(', ');
  var ctx = null, out = null;
  var live = 0, lastPlay = 0, lastScroll = 0, lastEl = null;

  function unlock() {
    if (!enabled) return;
    if (!ctx) {
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = 0.3;
      out = ctx.createGain();
      out.gain.value = VOLUME;
      out.connect(lp); lp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  // one sine partial: quick swell in, exponential ring out, optional pitch glide
  function partial(freq, peak, attack, ring, glideTo) {
    var t = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + ring * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + ring);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + attack + ring + 0.05);
    live++;
    o.onended = function () { live--; o.disconnect(); g.disconnect(); };
  }

  var voices = {
    // crystal singing bowl: two sines a hair apart give the slow shimmer,
    // plus a faint high overtone that fades first
    bowl: function (f, level) {
      partial(f, 0.55 * level, 0.035, 1.7);
      partial(f * 1.004, 0.4 * level, 0.035, 1.5);
      partial(f * 2.76, 0.07 * level, 0.01, 0.5);
    },
    // the big low bowl, for the logo
    deep: function (f, level) {
      partial(DEEP, 0.6 * level, 0.06, 2.2);
      partial(DEEP * 1.006, 0.45 * level, 0.06, 2.0);
      partial(DEEP * 2, 0.22 * level, 0.04, 1.4);
      partial(DEEP * 3, 0.06 * level, 0.02, 0.7);
    },
    // a bowl tapped with a soft mallet: root and fifth together, for buttons
    strike: function (f, level) {
      partial(293.66, 0.55 * level, 0.02, 1.5);
      partial(293.66 * 1.005, 0.35 * level, 0.02, 1.3);
      partial(440.0, 0.22 * level, 0.02, 1.1);
      partial(293.66 * 2.76, 0.06 * level, 0.008, 0.35);
    },
    // small wind-chime note, two octaves up, short
    chime: function (f, level) {
      partial(f * 2, 0.42 * level, 0.006, 0.7);
      partial(f * 2 * 2.41, 0.06 * level, 0.004, 0.22);
    }
  };

  function position(el, m) {
    var list = el.closest('ul, nav, div');
    if (!list) return 0;
    var items = list.querySelectorAll(m.sel);
    for (var i = 0; i < items.length; i++) if (items[i] === el) return i;
    return 0;
  }

  function onOver(e) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (e.pointerType && e.pointerType !== 'mouse') return;
    var el = e.target.closest ? e.target.closest(ALL) : null;
    if (!el) { lastEl = null; return; }
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;   // moving inside the same item
    var now = performance.now();
    if (now - lastScroll < 180) return;                            // page moving under a still cursor
    if (now - lastPlay < GAP) return;
    if (el === lastEl && now - lastPlay < GAP * 8) return;
    if (live > 24) return;
    for (var i = 0; i < MAP.length; i++) {
      var m = MAP[i];
      if (!el.matches(m.sel)) continue;
      voices[m.voice](SCALE[position(el, m) % SCALE.length], m.level || 1);
      lastPlay = now; lastEl = el;
      return;
    }
  }

  function scrolled() { lastScroll = performance.now(); }

  /* ---- the Sound on/off control ---- */
  var ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18 7a7 7 0 0 1 0 10"/></svg>';
  var ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  var btn = null;

  function paint() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.title = enabled ? 'Turn hover sounds off' : 'Turn hover sounds on';
    if (TOGGLE.icon) {
      btn.innerHTML = enabled ? ICON_ON : ICON_OFF;
      btn.setAttribute('aria-label', 'Sound');
    } else {
      btn.textContent = enabled ? 'Sound: on' : 'Sound: off';
    }
  }

  function toggle() {
    enabled = !enabled;
    try { localStorage.setItem('hoverSound', enabled ? 'on' : 'off'); } catch (e) {}
    paint();
    if (enabled) {
      unlock();                                   // the click itself lets audio start
      if (ctx) voices[MAP[0].voice](SCALE[2], 1); // one note to confirm
    }
  }

  function mount() {
    for (var i = 0; i < TOGGLE.spots.length; i++) {
      var spot = TOGGLE.spots[i];
      var host = document.querySelector(spot.sel);
      if (!host) continue;
      var css = document.createElement('style');
      css.textContent = '.hs-toggle{background:none;border:0;padding:0;margin:0;font:inherit;cursor:pointer;' +
        'display:inline-flex;align-items:center;line-height:inherit;-webkit-appearance:none;appearance:none}' +
        '.hs-toggle svg{width:1.15em;height:1.15em;display:block}' +
        '.hs-toggle:focus-visible{outline:2px solid currentColor;outline-offset:4px;border-radius:2px}' +
        (spot.css || '');
      document.head.appendChild(css);
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hs-toggle' + (spot.cls ? ' ' + spot.cls : '');
      btn.addEventListener('click', toggle);
      paint();
      var before = spot.before ? host.querySelector(spot.before) : null;
      if (before) host.insertBefore(btn, before);
      else {
        if (spot.sep) host.appendChild(document.createTextNode(spot.sep));
        host.appendChild(btn);
      }
      return;
    }
  }

  ['pointerdown', 'keydown', 'touchend'].forEach(function (type) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  });
  window.addEventListener('scroll', scrolled, { capture: true, passive: true });
  window.addEventListener('wheel', scrolled, { capture: true, passive: true });
  document.addEventListener('pointerover', onOver, { passive: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
