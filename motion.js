/* motion.js : reveals, earned moments, count-ups and the phone sticky bar.
   Vanilla, no network. The inline head script sets html.js, the day count
   and a 3s failsafe (html.m-off) in case this file never runs. */
(function () {
  'use strict';
  var d = document, html = d.documentElement, w = window;
  w.mOK = 1;

  var reduce = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in w;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  if (!hasIO) { html.classList.add('m-off'); }

  /* ---------- Earned-moment hooks (scene name -> on enter) ---------- */
  var scenes = {};
  function onScene(name, fn) { scenes[name] = fn; }

  /* ---------- Scroll reveals ---------- */
  var pending = $$('[data-m],[data-m-stagger],[data-m-scene],[data-m-count]');
  $$('[data-m-stagger]').forEach(function (g) {
    var kids = g.children;
    for (var i = 0; i < kids.length; i++) kids[i].style.setProperty('--m-i', i);
  });

  function reveal(el) {
    if (el.__mIn) return;
    el.__mIn = 1;
    el.classList.add('is-in');
    var s = el.getAttribute('data-m-scene');
    if (s && scenes[s]) scenes[s](el);
    if (el.hasAttribute('data-m-count')) countUp(el);
    var i = pending.indexOf(el);
    if (i > -1) pending.splice(i, 1);
  }
  function revealAll() { pending.slice().forEach(reveal); }

  if (!hasIO || reduce) {
    revealAll();
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting || e.boundingClientRect.bottom < 0) { reveal(e.target); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
    pending.forEach(function (el) { io.observe(el); });

    /* Fast-scroll safety: anything already above the fold line gets revealed
       when scrolling settles, even if the observer skipped it. */
    var t, sweep = function () {
      var vh = w.innerHeight;
      pending.slice().forEach(function (el) {
        if (el.getBoundingClientRect().top < vh) reveal(el);
      });
    };
    w.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(sweep, 120); }, { passive: true });
    /* Failsafe if the observer never reports: sweep once after load settles. */
    setTimeout(sweep, 1500);
    w.addEventListener('pagehide', revealAll);
  }

  /* ---------- Count-up: text in HTML is the final value, always restored ---------- */
  function countUp(el) {
    var finalText = el.textContent;
    var m = finalText.match(/(\d+(?:\.\d+)?)/);
    if (!m || reduce) return;
    var to = parseFloat(m[1]);
    var fromAttr = el.getAttribute('data-m-count');
    var from = fromAttr === '' || fromAttr === null || isNaN(+fromAttr) ? 0 : +fromAttr;
    var pre = finalText.slice(0, m.index), post = finalText.slice(m.index + m[1].length);
    var dec = (m[1].split('.')[1] || '').length;
    var dur = +el.getAttribute('data-m-dur') || 900;
    var delay = +el.getAttribute('data-m-delay') || 0;
    /* Lock the box to the final width so changing digits never move neighbours. */
    var r = el.getBoundingClientRect();
    if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block';
    el.style.minWidth = r.width + 'px';
    el.style.fontVariantNumeric = 'tabular-nums';
    el.setAttribute('aria-label', finalText.trim());
    var start;
    function frame(now) {
      if (!start) start = now;
      var p = Math.min(1, (now - start) / dur);
      var e = 1 - Math.pow(1 - p, 4);
      var v = from + (to - from) * e;
      el.textContent = p < 1 ? pre + v.toFixed(dec) + post : finalText;
      if (p < 1) requestAnimationFrame(frame);
      else el.removeAttribute('aria-label');
    }
    el.textContent = pre + from.toFixed(dec) + post;
    setTimeout(function () { requestAnimationFrame(frame); }, delay);
  }

  /* ---------- Creature float: start after entrance, pause off-screen ---------- */
  var creature = d.querySelector('.hero-creature');
  if (creature && !reduce) {
    setTimeout(function () { creature.classList.add('m-float'); }, 900);
    if (hasIO) {
      new IntersectionObserver(function (es) {
        creature.classList.toggle('m-paused', !es[0].isIntersecting);
      }).observe(creature);
    }
  }

  /* ---------- Phone sticky bar ----------
     Shown only after the top button pair has scrolled above the viewport,
     and hidden while any in-page button pair or the closing box is on screen. */
  var bar = d.querySelector('.mobile-sticky');
  var heroCta = d.querySelector('[data-m-hero-cta]') || d.querySelector('.hero .btn-row');
  if (bar && heroCta && hasIO) {
    var zones = $$('.btn-row, .closing-box, [data-m-cta-zone]').filter(function (z) {
      return !bar.contains(z) && z !== heroCta && !z.contains(heroCta) && !heroCta.contains(z);
    });
    var heroPassed = false, inView = new Set(), shown = null;
    var update = function () {
      var show = heroPassed && inView.size === 0;
      if (show === shown) return;
      shown = show;
      bar.classList.toggle('is-shown', show);
      if (show) bar.removeAttribute('inert'); else bar.setAttribute('inert', '');
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    };
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      heroPassed = !e.isIntersecting && e.boundingClientRect.bottom <= 0;
      update();
    }).observe(heroCta);
    var zio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target); });
      update();
    });
    zones.forEach(function (z) { zio.observe(z); });
    update();
  }

  /* ---------- Earned moments ---------- */

  /* (a) Payment timeline: "30 DAYS" counts 0 -> 30 in step with the line
     drawing from Today to Day 30 (both 160ms delay, ~800ms). */
  onScene('timeline', function (el) {
    var days = el.querySelector('.cash-timeline__days');
    if (days) { days.setAttribute('data-m-delay', 160); days.setAttribute('data-m-dur', 820); countUp(days); }
  });

  /* (b) Five become one: each role starts pushed away from the group centre
     (and alternately up/down), so they visibly gather; CSS does the move. */
  $$('[data-m-scene="five"]').forEach(function (el) {
    var roles = $$('[data-m-role]', el);
    if (!roles.length || reduce) return;
    var box = el.getBoundingClientRect(), cx = box.left + box.width / 2;
    var list = roles[0].parentNode.getBoundingClientRect(), cy = list.top + list.height / 2;
    roles.forEach(function (r, i) {
      var b = r.getBoundingClientRect();
      var dx = ((b.left + b.width / 2) - cx) * 0.45;
      var dy = ((b.top + b.height / 2) - cy) * 0.6 + (i % 2 ? 14 : -14);
      r.style.setProperty('--m-i', i);
      r.style.setProperty('--m-dx', dx.toFixed(1) + 'px');
      r.style.setProperty('--m-dy', dy.toFixed(1) + 'px');
    });
  });

  /* Day count: re-check at local midnight if the tab stays open. */
  var strip = d.querySelector('[data-m-strip]');
  if (strip) {
    var now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(function () { if (w.mDays) w.mDays(); }, next - now + 1000);
  }
})();
