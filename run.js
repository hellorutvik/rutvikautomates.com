/* Page behaviour: the agent showcase, the WhatsApp requirement form and the bottom bar.
   The agent scenes are CSS animations; this file only decides which scene plays. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- agents --
  // Scroll through the pinned section picks the scene; each scene replays while it stays in view.
  var SCENE_LOOP_MS = 11000;
  var COUNT_MS = 1400;
  var act = document.querySelector('.agents');
  var scenes = act ? Array.prototype.slice.call(act.querySelectorAll('.scene')) : [];
  var buttons = act ? Array.prototype.slice.call(act.querySelectorAll('#agent-list button')) : [];
  var flows = act ? Array.prototype.slice.call(act.querySelectorAll('.flow')) : [];
  var current = -1, loopTimer = null;

  function progress() {
    var r = act.getBoundingClientRect(), travel = r.height - innerHeight;
    return travel > 0 ? Math.max(0, Math.min(0.999, -r.top / travel)) : 0;
  }

  function formatCount(el, value) {
    var target = parseFloat(el.dataset.count);
    var decimals = String(el.dataset.count).indexOf('.') >= 0 ? 1 : 0;
    el.textContent = (el.dataset.prefix || '') + value.toFixed(decimals) + (el.dataset.suffix || '');
    return target;
  }

  // Numbers count up from zero once their row has appeared.
  function runCounters(scene) {
    scene.querySelectorAll('[data-count]').forEach(function (el) {
      var target = parseFloat(el.dataset.count);
      if (reduce) { formatCount(el, target); return; }
      formatCount(el, 0);
      var delay = (parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0) * 1000;
      setTimeout(function () {
        var start = performance.now();
        (function step(now) {
          var t = Math.min(1, (now - start) / COUNT_MS);
          formatCount(el, target * (1 - Math.pow(1 - t, 3)));
          if (t < 1 && scene.classList.contains('on')) requestAnimationFrame(step);
          else formatCount(el, target);
        })(start);
      }, delay);
    });
  }

  // Removing and re-adding the class restarts every CSS animation in the scene.
  function play(scene) {
    scene.classList.remove('on');
    void scene.offsetWidth;
    scene.classList.add('on');
    runCounters(scene);
  }

  function show(i) {
    if (i === current) return;
    current = i;
    var scene = scenes[i];
    scenes.forEach(function (s, k) { if (k !== i) s.classList.remove('on'); });
    flows.forEach(function (fl, k) { fl.classList.toggle('on', k === i); });
    play(scene);
    $('win-title').textContent = scene.dataset.title;
    $('agent-tools').textContent = scene.dataset.tools;
    $('agent-win').setAttribute('aria-label', scene.dataset.label);
    buttons.forEach(function (b, k) {
      if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    clearInterval(loopTimer);
    if (!reduce) loopTimer = setInterval(function () { play(scenes[current]); }, SCENE_LOOP_MS);
  }

  if (act) {
    // A click scrolls to the middle of that scene's share of the pinned section.
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.i), travel = act.offsetHeight - innerHeight;
        var top = act.getBoundingClientRect().top + scrollY;
        scrollTo({ top: top + travel * (i + 0.5) / scenes.length, behavior: reduce ? 'auto' : 'smooth' });
        show(i);
      });
    });
    addEventListener('scroll', function () { show(Math.floor(progress() * scenes.length)); }, { passive: true });
    show(0);
  }

  // ------------------------------------------------------------------ form --
  // The requirement goes out as a WhatsApp message the visitor sends themselves.
  // The Upwork page (/work) has no form, so this part checks for it.
  var form = $('wa-form');
  var direct = $('wa-direct'), WA_NUMBER = direct ? direct.getAttribute('href').split('/').pop() : '';

  function requirementText() {
    var f = new FormData(form);
    var needs = f.getAll('need');
    var lines = ['Hi Rutvik, I found you on rutvikautomates.com.'];
    if (needs.length) lines.push('I want to automate: ' + needs.join(', ') + '.');
    [['Name', 'name'], ['Business', 'biz'], ['Tools we use', 'tools'], ['Start', 'when'], ['Details', 'details']].forEach(function (pair) {
      var v = String(f.get(pair[1]) || '').trim();
      if (v) lines.push(pair[0] + ': ' + v);
    });
    return { text: lines.join('\n'), ok: needs.length > 0 || String(f.get('details') || '').trim().length > 0 };
  }

  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var req = requirementText(), err = $('wa-error');
    err.hidden = req.ok;
    if (!req.ok) { form.querySelector('input[name=need]').focus(); return; }
    var url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(req.text);
    var win = window.open(url, '_blank', 'noopener');
    if (!win) location.href = url;
  });

  // ------------------------------------------------------------ bottom bar --
  // Sections behind you are done, the one you're in is current.
  var stageSecs = Array.prototype.slice.call(document.querySelectorAll('[data-stage]'));
  var order = ['Home', 'Services', 'Work', 'Pricing', 'Reviews', 'FAQ', 'About', 'Contact'];
  var links = Array.prototype.slice.call(document.querySelectorAll('#stages a'));
  var currentEl = $('current'), menu = $('menu'), lastStage = null;

  function updateBar() {
    var mid = innerHeight * 0.5, name = 'Home';
    stageSecs.forEach(function (s) { if (s.getBoundingClientRect().top <= mid) name = s.dataset.stage; });
    if (name === lastStage) return;
    lastStage = name;
    var idx = order.indexOf(name);
    links.forEach(function (a) {
      var i = order.indexOf(a.dataset.go);
      a.classList.toggle('done', i < idx);
      if (i === idx) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    currentEl.textContent = name === 'Home' ? 'Menu' : name;
  }
  addEventListener('scroll', updateBar, { passive: true });
  menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') menu.open = false; });

  // Heights are final once the engine has mounted.
  addEventListener('load', function () { lastStage = null; updateBar(); });
  addEventListener('resize', function () { lastStage = null; updateBar(); }, { passive: true });
})();
