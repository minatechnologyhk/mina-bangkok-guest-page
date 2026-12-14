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
    if (!reduce && el.getAttribute('data-m-scene') === 'five') {
      setTimeout(function () { el.classList.add('is-one'); }, 340);
    }
    if (el.hasAttribute('data-m-count')) countUp(el);
    var i = pending.indexOf(el);
    if (i > -1) pending.splice(i, 1);
  }
  /* Count-ups start the moment their first pixel enters, so the final
     value is not seen first and then reset. */
  function isEarned(el) { return el.hasAttribute('data-m-count'); }
  function revealAll() { pending.slice().forEach(reveal); }

  if (!hasIO || reduce) {
    revealAll();
  } else {
    var mk = function (margin) {
      var o = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting || e.boundingClientRect.bottom < 0) { reveal(e.target); o.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px ' + margin + ' 0px', threshold: 0 });
      return o;
    };
    var ioQuiet = mk('-8%'), ioEarned = mk('0%');
    pending.forEach(function (el) {
      (isEarned(el) ? ioEarned : ioQuiet).observe(el);
    });

    /* Fast-scroll safety: anything already above the fold line gets revealed
       when scrolling settles, even if the observer skipped it. */
    var t, sweep = function () {
      var vh = w.innerHeight;
      pending.slice().forEach(function (el) {
        var lim = isEarned(el) ? 1 : 0.92;
        if (el.getBoundingClientRect().top < vh * lim) reveal(el);
      });
    };
    w.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(sweep, 120); }, { passive: true });
    /* Failsafe if the observer never reports: sweep once after load settles. */
    setTimeout(sweep, 1500);
    w.addEventListener('pagehide', revealAll);
  }

  /* ---------- Count-up: text in HTML is the final value ----------
     Short (450ms) so no in-between number can be read as a claim. The moving
     digits are aria-hidden; screen readers get the final text from .m-sr. */
  function countUp(el) {
    var num = el.__mNum;
    if (!num) return;
    var finalText = el.__mFinal, m = finalText.match(/(\d+(?:\.\d+)?)/);
    var to = parseFloat(m[1]), pre = finalText.slice(0, m.index), post = finalText.slice(m.index + m[1].length);
    var dur = +el.getAttribute('data-m-dur') || 450, start;
    el.style.minWidth = el.getBoundingClientRect().width + 'px';
    function frame(now) {
      if (!start) start = now;
      var p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3);
      num.textContent = p < 1 ? pre + Math.round(to * e) + post : finalText;
      if (p < 1) requestAnimationFrame(frame);
    }
    num.textContent = pre + '0' + post;
    requestAnimationFrame(frame);
  }
  if (!reduce) {
    $$('[data-m-count]').forEach(function (el) {
      var t = el.textContent;
      if (!/\d/.test(t) || el.children.length) return;
      el.textContent = '';
      var num = d.createElement('span'), sr = d.createElement('span');
      num.setAttribute('aria-hidden', 'true'); num.textContent = t;
      sr.className = 'm-sr'; sr.textContent = t;
      el.appendChild(num); el.appendChild(sr);
      el.__mNum = num; el.__mFinal = t;
    });
  }

  /* ---------- Hero artwork: creature hovers, clouds drift (after the entrance) ----------
     Starts once the entrance has landed. Paused while the artwork is off screen. */
  var creature = d.querySelector('.hero-creature');
  if (creature && !reduce) {
    setTimeout(function () { creature.classList.add('m-float'); }, 900);
    if ('IntersectionObserver' in w) {
      new IntersectionObserver(function (es) {
        creature.classList.toggle('m-rest', !es[es.length - 1].isIntersecting);
      }).observe(creature);
    }
  }

  /* ---------- Phone sticky bar ----------
     Visible whenever no in-page button pair (#hero-ctas, any .btn-row, the
     closing box) is at least 60% on screen; hidden while one is. Decided
     synchronously at start-up so a short viewport (390x664 in-app browsers)
     gets the bar from the first frames with no slide-in. */
  var bar = d.querySelector('.mobile-sticky');
  if (bar && hasIO) {
    var zones = $$('[data-m-hero-cta], .btn-row, .closing-box, [data-m-cta-zone]').filter(function (z) {
      return !bar.contains(z);
    });
    var shown = null;
    /* A pair counts as on screen when 60% of it is visible and its WhatsApp
       button is fully visible, so there is never a moment with no whole
       WhatsApp button, and never two stacked. */
    var onScreen = function (z) {
      var vh = w.innerHeight, r = z.getBoundingClientRect();
      var vis = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if (vis < 0.6 * Math.min(r.height, vh) - 0.5) return false;
      var b = z.querySelector('.btn-primary');
      if (!b) return true;
      var br = b.getBoundingClientRect();
      return br.top >= -0.5 && br.bottom <= vh + 0.5;
    };
    var update = function (instant) {
      var show = !zones.some(onScreen);
      if (show === shown) return;
      shown = show;
      if (instant) bar.classList.add('m-instant');
      bar.classList.toggle('is-shown', show);
      if (show) bar.removeAttribute('inert'); else bar.setAttribute('inert', '');
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
      if (instant) requestAnimationFrame(function () { requestAnimationFrame(function () { bar.classList.remove('m-instant'); }); });
    };
    update(true);
    var th = []; for (var k = 0; k <= 20; k++) th.push(k / 20);
    var zio = new IntersectionObserver(function () { update(false); }, { threshold: th });
    zones.forEach(function (z) {
      zio.observe(z);
      var b = z.querySelector('.btn-primary');
      if (b) zio.observe(b);
    });
    w.addEventListener('resize', function () { update(false); }, { passive: true });
  }

  /* ---------- Earned moments ---------- */

  /* (a) Payment timeline and rate pair: CSS only; figures never hidden. */

  /* (b) Five become one: each role starts pushed away from the group centre
     (and alternately up/down), so they visibly gather; CSS does the move. */
  $$('[data-m-scene="five"]').forEach(function (el) {
    var roles = $$('[data-m-role]', el);
    if (!roles.length || reduce) return;
    var list = roles[0].parentNode.getBoundingClientRect();
    var cx = list.left + list.width / 2, cy = list.top + list.height / 2;
    roles.forEach(function (r, i) {
      var b = r.getBoundingClientRect();
      var dx = Math.max(-16, -b.left + 2, Math.min(16, w.innerWidth - b.right - 2, ((b.left + b.width / 2) - cx) * 0.2));
      var dy = Math.max(-18, Math.min(18, ((b.top + b.height / 2) - cy) * 0.5)) + (i % 2 ? 8 : -8);
      r.style.setProperty('--m-i', i);
      r.style.setProperty('--m-dx', dx.toFixed(1) + 'px');
      r.style.setProperty('--m-dy', dy.toFixed(1) + 'px');
    });
  });

  /* ---------- c1 pictures: ruler cell order, calendar "today" ---------- */
  $$('.ruler > i').forEach(function (c, i) { c.style.setProperty('--c', i); });
  var cal = d.querySelector('.cal');
  if (cal) {
    var td = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var iso = td.getFullYear() + '-' + p2(td.getMonth() + 1) + '-' + p2(td.getDate()), hit = false;
    $$('.cal__d', cal).forEach(function (c) {
      var v = c.getAttribute('data-d');
      if (v < iso) c.classList.add('is-past');
      else if (v === iso) { c.classList.add('is-today'); hit = true; }
    });
    if (hit) cal.classList.add('has-today');
  }

  /* Day count: re-check at local midnight if the tab stays open. */
  var strip = d.querySelector('[data-m-strip]');
  if (strip) {
    var now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(function () { if (w.mDays) w.mDays(); }, next - now + 1000);
  }
})();
