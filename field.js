/* The intake field: 2,000 sheets, one month of resumes at Job Vista.
   Scroll moves them from a loose cloud, through a gate, into an ordered wall.
   One sheet stops at the gate. All motion is computed in the vertex shader. */
(function () {
  'use strict';
  var canvas = document.getElementById('field');
  var act = canvas && canvas.closest('section');
  if (!canvas) return;

  var gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
  if (!gl) return; // the poster stays

  var COUNT = 2000;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var VS = `#version 300 es
  in vec2 aCorner;
  in vec4 aSeed;
  in vec2 aSlot;
  in float aKind;      // 0 sheet, 1 held sheet, 2 gate bar
  in vec4 aBar;        // gate bar: x, y, half width, half height, relative to the gate
  uniform float uP, uT, uAsp;
  uniform vec3 uGate;
  uniform vec4 uWall;  // centre x, centre y, width, height
  uniform float uWallZ;
  uniform vec2 uCam;
  out vec2 vUv;
  out float vBlur, vFog, vPassed, vKind, vSeed;

  mat3 rot(vec3 a) {
    vec3 c = cos(a), s = sin(a);
    return mat3(c.y*c.z, c.y*s.z, -s.y,
      s.x*s.y*c.z - c.x*s.z, s.x*s.y*s.z + c.x*c.z, s.x*c.y,
      c.x*s.y*c.z + s.x*s.z, c.x*s.y*s.z - s.x*c.z, c.x*c.y);
  }

  void main() {
    vec3 pos; vec3 ang = vec3(0.); vec2 size = vec2(.5, .68); float passed = 0.;

    if (aKind > 1.5) {
      pos = uGate + vec3(aBar.xy, 0.);
      size = aBar.zw;
    } else if (aKind > .5) {
      vec3 a = uGate + vec3(uAsp >= 1. ? 9. : 3.2, uAsp >= 1. ? -5. : 6., 1.5);
      float t = smoothstep(.34, .66, uP);
      pos = mix(a + vec3(sin(uT*.2)*.2, cos(uT*.17)*.2, 0.), uGate, t);
      ang = (1. - t) * vec3(.5 + uT*.05, -.7, .3);
      ang.y += uCam.x * .35 * t; ang.x -= uCam.y * .25 * t;
      size = mix(vec2(.5, .68), vec2(.92, 1.27), t);
    } else {
      float st = aSeed.x * .6;
      float a = smoothstep(st + .03, st + .24, uP);
      float b = smoothstep(st + .16, st + .38, uP);
      float spread = 9.5 * max(uAsp, .55);
      vec3 cloud = vec3((aSeed.y - .5) * 2. * spread * 1.35, (aSeed.z - .5) * 15., -16. + aSeed.w * 18.);
      cloud.xy += vec2(sin(uT*.13 + aSeed.y*40.), cos(uT*.11 + aSeed.z*40.)) * (.25 + aSeed.w*.35);
      vec3 gate = uGate + vec3((aSeed.y - .5) * .9, (aSeed.z - .5) * 1.3, -.2);
      vec3 wall = vec3(uWall.xy + (aSlot - .5) * uWall.zw, uWallZ);
      pos = mix(mix(cloud, gate, a), wall, b);
      float k = aSeed.y * 37. + aSeed.z * 11.;
      ang = (1. - b) * vec3(k + uT*(.06 + aSeed.w*.1), k*1.7 + uT*.08, k*.6) * (1. - a*.9);
      size = mix(vec2(.36, .5), vec2(uWall.z / 130., uWall.w / 104.), b);
      passed = b;
    }

    vec3 local = rot(ang) * vec3(aCorner * size, 0.);
    vec3 w = pos + local;
    float camZ = 9. - uP * 1.1;
    vec3 cam = vec3(uCam * .55, camZ);
    vec3 v = w - cam;
    float f = 1.55;
    gl_Position = vec4(v.x * f / uAsp, v.y * f, 0., max(-v.z, .05));

    float depth = -v.z;
    vUv = aCorner * .5 + .5;
    vBlur = aKind > 1.5 ? .004 : aKind > .5 ? .006 : clamp(abs(depth - 10.) * .03, .012, .3);
    vFog = aKind > .5 ? 1. : mix(clamp(1.2 - depth / 22., .16, 1.), .85, passed);
    vPassed = passed; vKind = aKind; vSeed = aSeed.y;
  }`;

  var FS = `#version 300 es
  precision highp float;
  in vec2 vUv; in float vBlur, vFog, vPassed, vKind, vSeed;
  out vec4 o;

  float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }

  void main() {
    if (vKind > 1.5) { o = vec4(.478, .635, .969, 1.); return; }
    vec2 p = vUv - .5;
    float d = box(p, vec2(.5 - vBlur), .03);
    float a = 1. - smoothstep(-vBlur, vBlur * .5, d);
    if (a < .01) discard;

    vec3 paper = vKind > .5 ? vec3(.886, .78, .573) : mix(vec3(.105, .135, .215), vec3(.25, .4, .38), vPassed);
    vec3 ink = vKind > .5 ? vec3(.2, .17, .11) : vec3(.27, .38, .62);
    // lines of type on the sheet, softened with distance
    float rows = fract(vUv.y * 9.);
    float row = floor(vUv.y * 9.);
    float len = .45 + .5 * fract(sin(row * 12.9 + vSeed * 91.) * 437.5);
    float inRow = smoothstep(.32, .38, rows) * (1. - smoothstep(.62, .68, rows));
    float inCol = step(.12, vUv.x) * (1. - step(.12 + .76 * len, vUv.x));
    float top = step(.14, vUv.y) * (1. - step(.9, vUv.y));
    float t = inRow * inCol * top * (1. - smoothstep(.02, .1, vBlur)) * (1. - vPassed) * .75;
    vec3 c = mix(paper, ink, t);
    vec3 ground = vec3(.039, .055, .094);
    o = vec4(mix(ground, c, vFog), a * .94);
  }`;

  function shader(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  // A fixed seed, so every visitor and every poster sees the same field.
  var seed = 20241001;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

  var sheets = [];
  var cols = 50, rows = Math.ceil(COUNT / cols);
  for (var i = 0; i < COUNT; i++) sheets.push([rnd(), rnd(), rnd(), rnd()]);
  sheets.sort(function (a, b) { return a[3] - b[3]; }); // far sheets draw first

  var GATE_W = 1.3, GATE_H = 1.75, T = 0.022;
  var bars = [
    [0, GATE_H, GATE_W + T, T], [0, -GATE_H, GATE_W + T, T],
    [-GATE_W, 0, T, GATE_H], [GATE_W, 0, T, GATE_H]
  ];

  var total = COUNT + 1 + bars.length, n = 11;
  var data = new Float32Array(total * n), at = 0;
  sheets.forEach(function (s, idx) {
    var cx = idx % cols, cy = Math.floor(idx / cols);
    data.set([s[0], s[1], s[2], s[3], cx / (cols - 1), cy / (rows - 1), 0, 0, 0, 0, 0], at); at += n;
  });
  bars.forEach(function (b) { data.set([0, 0, 0, 0, 0, 0, 2, b[0], b[1], b[2], b[3]], at); at += n; });
  data.set([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], at); // the held sheet, drawn last

  var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  var quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'aCorner');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  [['aSeed', 4, 0], ['aSlot', 2, 4], ['aKind', 1, 6], ['aBar', 4, 7]].forEach(function (a) {
    var l = gl.getAttribLocation(prog, a[0]);
    if (l < 0) return;
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, a[1], gl.FLOAT, false, n * 4, a[2] * 4);
    gl.vertexAttribDivisor(l, 1);
  });

  var U = {};
  ['uP', 'uT', 'uAsp', 'uGate', 'uWall', 'uWallZ', 'uCam'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0.039, 0.055, 0.094, 1);

  var asp = 1;
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    asp = w / h;
    if (asp >= 1) {
      gl.uniform3f(U.uGate, 3.35 * Math.min(asp / 1.6, 1.25), 0.75, 0);
      gl.uniform4f(U.uWall, 5.45 * Math.min(asp / 1.6, 1.25), 1.2, 10.6, 9.6);
      gl.uniform1f(U.uWallZ, -5);
    } else {
      // Portrait: the gate sits above the type, the wall behind it.
      gl.uniform3f(U.uGate, 0, 3.0, 0);
      gl.uniform4f(U.uWall, 0, 4.9, 6.8, 6.4);
      gl.uniform1f(U.uWallZ, -5);
    }
    gl.uniform1f(U.uAsp, asp);
    dirty = true;
  }

  var dirty = true, visible = true, p = 0, cam = [0, 0], camTo = [0, 0], t0 = performance.now();

  function progress() {
    var r = act.getBoundingClientRect(), travel = r.height - innerHeight;
    return travel > 0 ? Math.min(1, Math.max(0, -r.top / travel)) : 0;
  }

  function draw(now) {
    gl.uniform1f(U.uP, p);
    gl.uniform1f(U.uT, reduce ? 40 : (now - t0) / 1000 + 40);
    gl.uniform2f(U.uCam, cam[0], cam[1]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    document.documentElement.classList.add('field-live');
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!visible) return;
    var target = progress();
    if (reduce) {
      if (target !== p || dirty) { p = target; dirty = false; draw(now); }
      return;
    }
    p += (target - p) * 0.12;
    cam[0] += (camTo[0] - cam[0]) * 0.05;
    cam[1] += (camTo[1] - cam[1]) * 0.05;
    draw(now);
  }

  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce) {
    addEventListener('pointermove', function (e) {
      camTo = [(e.clientX / innerWidth - .5) * 2, (.5 - e.clientY / innerHeight) * 2];
    }, { passive: true });
  }
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(canvas);
  addEventListener('resize', resize, { passive: true });
  resize();
  requestAnimationFrame(loop);
})();
