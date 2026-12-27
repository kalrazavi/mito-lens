// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
// The 3D body: one WebGL canvas, drawn only when something moves. The body mesh is MakeHuman's (CC0); the organs are our own.
// Regions keep the extension's flat coordinates (view f/b, dx, y); toFig and fromFig translate between those and the 3D body.
(function () {
  const HY = [[8,178],[22,167.5],[35,155],[41,150],[47,143.5],[62,129],[82,107],[104,88],[138,48.5],[146,38],[172,7],[184,0]], LEG = [[0,13.7],[46,13.8],[60,11.9],[80,9.4],[92,9]];
  const lerpT = (t, x, a, b) => { const up = t[0][a] < t.at(-1)[a], q = up ? t : [...t].reverse(); if (x <= q[0][a]) return q[0][b]; for (let i = 1; i < q.length; i++) if (x <= q[i][a]) return q[i - 1][b] + (q[i][b] - q[i - 1][b]) * (x - q[i - 1][a]) / (q[i][a] - q[i - 1][a]); return q.at(-1)[b]; };
  const kx = (h, dx) => (h < 84 && Math.abs(dx) < 24 ? lerpT(LEG, h, 0, 1) / 10 : .95);
  const toFig = (x, h, v) => ({ v, dx: (v === 'f' ? x : -x) / kx(h, x), y: lerpT(HY, h, 1, 0) });
  const COLS = { brain: [.93,.62,.68], lungs: [.86,.5,.5], heart: [1,.2,.2], liver: [.62,.24,.2], stomach: [.88,.62,.45], kidneys: [.8,.27,.25], gut: [.88,.58,.5], thyroid: [1,.55,.5], bones: [.86,.9,.88] };
  let gl, cv, P = {}, M = {}, V, N, F, fig, hot, hotBuf, W = 0, H = 0, dpr = 1, raf = 0, last = 0, t = 0, dirty = true, slow = 0;
  const cam = { yaw: -.5, pitch: .04, zoom: 1, cy: 90, cx: 0 }, goal = { yaw: 0, pitch: .04, zoom: 1, cy: 90, cx: 0 };
  const S = { inside: true, spot: null, hover: null, on: false, shift: 0, anchors: {}, col: [1, .2, .1] };

  const VS = `#version 300 es
  in vec3 p; in vec3 n; in vec4 c; uniform mat4 mvp; uniform mat3 rot; out vec3 vN; out vec3 vP; out vec4 vC; void main(){ vN=rot*n; vP=p; vC=c; gl_Position=mvp*vec4(p,1.); }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vN; in vec3 vP; in vec4 vC; uniform vec4 col; uniform float body, time, on; uniform vec4 spot, hov; uniform vec3 lampc; out vec4 o;
  void main(){ vec3 n=normalize(vN); float f=1.-abs(n.z); float key=max(dot(n,normalize(vec3(-.45,.55,.7))),0.), fill=max(dot(n,normalize(vec3(.8,.1,.3))),0.), top=max(n.y,0.);
    if(body<.5){ vec3 c=col.rgb*(.22+.75*key+.2*fill)+vec3(.1,.3,.36)*pow(f,2.); o=vec4(c,1.); return; }
    vec3 base=mix(vec3(.05,.17,.23),vec3(.62,.86,.93),pow(.1+.68*key+.2*fill+.12*top,1.25));
    float rim=pow(f,2.4); vec3 c=base+vec3(.25,.85,1.)*rim*.95; float a=mix(col.a+.3*key*step(col.a,.9),1.,smoothstep(.2,.9,f));
    c=mix(c,vC.rgb,vC.a*.75); a=max(a,vC.a*.7);
    float d=distance(vP,spot.xyz), r=spot.w; if(r>0.){ float s=smoothstep(r,r*.35,d); vec3 lamp=lampc; float edge=smoothstep(1.1,.2,abs(d-r));
      c=mix(c,lamp*(.55+.7*key)+vec3(.35,.08,.02),s*(.32+.5*on)); c+=vec3(1.,.42,.3)*edge*(.5+.5*on);
      if(on>.5){ float w=fract((d-time*26.)/16.); float ring=smoothstep(.0,.12,w)*smoothstep(.42,.12,w)*smoothstep(r*3.4,r*.6,d); c+=vec3(1.,.62,.2)*ring*.8; a=max(a,ring*.8); }
      a=max(a,max(s*.86,edge*.9)); }
    d=distance(vP,hov.xyz); r=hov.w; if(r>0.){ float s=smoothstep(r,0.,d), e=smoothstep(.9,.1,abs(d-r)); c+=vec3(1.,.3,.2)*(s*.4+e*.7); a=max(a,max(s*.6,e*.8)); }
    o=vec4(c,a); }`;
  const CV = `#version 300 es
  in vec3 p; in vec3 n; uniform mat4 mvp; out vec2 q; void main(){ q=n.xy; gl_Position=mvp*vec4(p,1.); }`;
  const CF = `#version 300 es
  precision highp float; in vec2 q; uniform float on,time; uniform vec3 lampc; out vec4 o; void main(){ float a=(1.-q.x)*.1+pow(1.-q.x,3.)*.32; a*=.75+.25*sin(q.x*30.+time*7.); o=vec4(lampc*a*on,a*on*.4); }`;

  const prog = (v, f, at) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } at.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  const buf = (d, k = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(k, b); gl.bufferData(k, d, use); return b; };
  function normals(v, f) { const n = new Float32Array(v.length); for (let i = 0; i < f.length; i += 3) { const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, x = v[b] - v[a], y = v[b + 1] - v[a + 1], z = v[b + 2] - v[a + 2], X = v[c] - v[a], Y = v[c + 1] - v[a + 1], Z = v[c + 2] - v[a + 2], nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; } } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }
  function vao(v, n, f, color) { const a = gl.createVertexArray(); gl.bindVertexArray(a); buf(v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); buf(n); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); if (color) { hotBuf = buf(color, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 0, 0); } buf(f, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { a, n: f.length }; }

  // --- camera: model turned by yaw and pitch, looked at from D cm away ---
  const D = 620, FOV = 2 * Math.atan(104 / D);
  function mats(c) { const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), R = [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];       // columns
    const f = 1 / Math.tan(FOV / 2) * c.zoom * Math.min(1, W / H / .62), as = W / H, n = 200, fr = 1100, z = (fr + n) / (n - fr), w = 2 * fr * n / (n - fr), T = [-(R[0] * c.cx + R[3] * c.cy), -(R[1] * c.cx + R[4] * c.cy), -(R[2] * c.cx + R[5] * c.cy) - D];
    const m = new Float32Array(16); for (let j = 0; j < 4; j++) { const x = j < 3 ? R[j * 3] : T[0], y = j < 3 ? R[j * 3 + 1] : T[1], q = j < 3 ? R[j * 3 + 2] : T[2]; m[j * 4] = x * f / as - q * S.shift; m[j * 4 + 1] = y * f; m[j * 4 + 2] = q * z + (j === 3 ? w : 0); m[j * 4 + 3] = -q; } return { m, R: new Float32Array(R), T, f, as }; }
  function ray(px, py) { const { R, T, f, as } = mats(cam), d = [((px / W * 2 - 1) - S.shift) * as / f, (1 - py / H * 2) / f, -1], back = (x, y, z) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z]; return cast(back(-T[0], -T[1], -T[2]), back(...d)); }
  function cast(o, d) { let best = 1e9, hit = -1, [ox, oy, oz] = o, [dx, dy, dz] = d;
    for (let i = 0; i < F.length; i += 3) { const a = F[i] * 3, b = F[i + 1] * 3, c = F[i + 2] * 3, ax = V[a], ay = V[a + 1], az = V[a + 2], e1x = V[b] - ax, e1y = V[b + 1] - ay, e1z = V[b + 2] - az, e2x = V[c] - ax, e2y = V[c + 1] - ay, e2z = V[c + 2] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det < 1e-9) continue; const tx = ox - ax, ty = oy - ay, tz = oz - az, u = tx * px + ty * py + tz * pz; if (u < 0 || u > det) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = dx * qx + dy * qy + dz * qz; if (v < 0 || u + v > det) continue; const k = (e2x * qx + e2y * qy + e2z * qz) / det; if (k > 0 && k < best) { best = k; hit = i; } }
    if (hit < 0) return null; const n = [0, 1, 2].map((k) => N[F[hit] * 3 + k] + N[F[hit + 1] * 3 + k] + N[F[hit + 2] * 3 + k]), l = Math.hypot(...n); return { p: [ox + dx * best, oy + dy * best, oz + dz * best], n: n.map((x) => x / l) }; }
  function anchor([v, dx, y]) { const h = Math.max(2.5, Math.min(176, lerpT(HY, y, 0, 1))), s = v === 'f' ? 1 : -1; for (let q = 1; q > .3; q -= .06) { const x = s * dx * kx(h, dx) * q, r = cast([x, h, s * 99], [0, 0, -s]); if (r) return r; } return { p: [0, h, s * 8], n: [0, 0, s] }; }

  function cone() { if (!S.spot || !S.on) return; const { p, n } = S.spot, L = S.spot.cm, q = p.map((x, i) => x + n[i] * L), u = Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let a = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]]; const l = Math.hypot(...a); a = a.map((x) => x / l); const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], v = [], m = [], f = [], K = 40;
    for (let i = 0; i <= K; i++) { const c = Math.cos(i / K * 6.2832), s = Math.sin(i / K * 6.2832); for (const [o, r, e] of [[q, 6, 0], [p, S.spot.r, 1]]) { v.push(...o.map((x, k) => x + (a[k] * c + b[k] * s) * r)); m.push(e, i / K, 0); } if (i < K) f.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    if (M.cone) gl.deleteVertexArray(M.cone.a); M.cone = vao(new Float32Array(v), new Float32Array(m), new Uint32Array(f)); }

  // the organs and bones only change when the view does: draw them once, keep the picture, stamp it under the skin
  let kept = null;
  function organs(a, draw) { gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.uniform1f(a.u.body, 0); gl.vertexAttrib4f(2, 0, 0, 0, 0); for (const k in COLS) { gl.uniform4f(a.u.col, ...COLS[k], 1); draw(M[k]); } gl.enable(gl.CULL_FACE); }
  function keep(a, draw) { const w = cv.width, h = cv.height, key = [w, h, S.shift, cam.yaw, cam.pitch, cam.zoom, cam.cy, cam.cx].join(); if (kept?.key === key) return;
    if (!kept || kept.w !== w || kept.h !== h) { if (kept) { gl.deleteFramebuffer(kept.f); gl.deleteFramebuffer(kept.o); gl.deleteRenderbuffer(kept.c); gl.deleteRenderbuffer(kept.d); gl.deleteTexture(kept.t); }
      const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = (fmt, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
      kept = { w, h, f: gl.createFramebuffer(), o: gl.createFramebuffer(), t: gl.createTexture() }; gl.bindFramebuffer(gl.FRAMEBUFFER, kept.f); kept.c = rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); kept.d = rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
      gl.bindTexture(gl.TEXTURE_2D, kept.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, kept.o); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kept.t, 0); }
    kept.key = key; gl.bindFramebuffer(gl.FRAMEBUFFER, kept.f); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); organs(a, draw); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, kept.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, kept.o); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  function render(moving) {
    const { m, R } = mats(cam), a = P.main; gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.useProgram(a.p);
    gl.uniformMatrix4fv(a.u.mvp, false, m); gl.uniformMatrix3fv(a.u.rot, false, R); gl.uniform1f(a.u.time, t % 1000); gl.uniform1f(a.u.on, S.on ? 1 : 0); gl.uniform3f(a.u.lampc, ...S.col); const s = S.spot, h = S.hover; gl.uniform4f(a.u.spot, ...(s ? [...s.p, s.r] : [0, 0, 0, 0])); gl.uniform4f(a.u.hov, ...(h ? [...h.p, h.r] : [0, 0, 0, 0]));
    const draw = (o) => { gl.bindVertexArray(o.a); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0); };
    if (S.inside) { if (moving) organs(a, draw); else { keep(a, draw); gl.useProgram(P.pic.p); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, kept.t); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.useProgram(a.p); } }
    gl.uniform1f(a.u.body, 1); gl.uniform4f(a.u.col, 1, 1, 1, S.inside ? .34 : 1); gl.colorMask(false, false, false, false); if (S.inside) gl.clear(gl.DEPTH_BUFFER_BIT); draw(M.body); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); draw(M.body);
    if (S.on && M.cone) { gl.useProgram(P.cone.p); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); gl.uniformMatrix4fv(P.cone.u.mvp, false, m); gl.uniform1f(P.cone.u.on, 1); gl.uniform3f(P.cone.u.lampc, ...S.col); gl.uniform1f(P.cone.u.time, t % 1000); draw(M.cone); }
    gl.bindVertexArray(null);
  }
  function loop(now) { raf = 0; if (document.hidden || !W) return; const dt = Math.min(.12, (now - last) / 1000 || .016); last = now; if (now < hold) return go(); let far = 0; const k = 1 - Math.exp(-dt * (drag ? 30 : 10)); for (const q in goal) { const d = goal[q] - cam[q]; if (Math.abs(d) > (q[0] === 'c' ? .02 : .0004)) { cam[q] += d * k; far = 1; } else cam[q] = goal[q]; }
    const live = S.on; if (live) t += dt; if (far || dirty || live) { dirty = false; render(far); slow = slow * .95 + (dt > .03 ? .05 : 0); if (slow > .6 && dpr > 1) { dpr = Math.max(1, dpr * .75); slow = 0; size(true); } go(); } }
  const go = () => { if (!raf) raf = requestAnimationFrame(loop); }, touch = () => { dirty = true; if (!raf) last = performance.now(); go(); };
  const size = (force) => { const w = cv.clientWidth, h = cv.clientHeight; if (!w || (!force && w === W && h === H)) return; W = w; H = h; cv.width = w * dpr; cv.height = h * dpr; touch(); };
  let drag = null, hold = 0; const map = new Map();

  window.Avatar = {
    async init(canvas, on) {
      cv = canvas; dpr = Math.min(1.5, devicePixelRatio || 1); gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: 'default' }); if (!gl) throw Error('no WebGL');
      const b = await (await fetch('body.bin')).arrayBuffer(), hl = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))); let o = 4 + hl;
      P.main = prog(VS, FS, ['p', 'n', 'c']); P.cone = prog(CV, CF, ['p', 'n']); P.pic = prog(`#version 300 es
  void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }`, `#version 300 es
  precision highp float; uniform sampler2D pic; out vec4 o; void main(){ o=texelFetch(pic,ivec2(gl_FragCoord.xy),0); }`, []);
      for (const [k, nv, nf] of head) { const v = Float32Array.from(new Int16Array(b, o, nv * 3), (x) => x / 100); o += Math.ceil(nv * 6 / 4) * 4; const f = new Uint32Array(b, o, nf * 3); o += nf * 12; const n = normals(v, f); if (k === 'body') { V = v; N = n; F = f; hot = new Uint8Array(nv * 4); } M[k] = vao(v, n, f, k === 'body' ? hot : null); }
      fig = Array.from({ length: V.length / 3 }, (_, i) => { const z = N[i * 3 + 2]; return [toFig(V[i * 3], V[i * 3 + 1], 'f'), toFig(V[i * 3], V[i * 3 + 1], 'b'), z]; });
      new ResizeObserver(() => size()).observe(cv); size(); document.addEventListener('visibilitychange', () => document.hidden || touch());
      cv.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, yaw: goal.yaw, pitch: goal.pitch, moved: false }; cv.setPointerCapture(e.pointerId); };
      let mv = null; cv.onpointermove = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; if (drag.moved) { goal.yaw = drag.yaw + dx * .009; goal.pitch = Math.max(-.5, Math.min(.6, drag.pitch + dy * .005)); on.hover(null); touch(); } return; }
        if (!mv) requestAnimationFrame(() => { const q = mv; mv = null; const h = ray(q[0], q[1]); on.hover(h && { ...h, ...toFig(h.p[0], h.p[1], h.n[2] >= 0 ? 'f' : 'b') }, q[0], q[1]); }); mv = [x, y]; };
      cv.onpointerup = (e) => { const d = drag; drag = null; if (d && !d.moved) { const r = cv.getBoundingClientRect(), h = ray(e.clientX - r.left, e.clientY - r.top); on.click(h && { ...h, ...toFig(h.p[0], h.p[1], h.n[2] >= 0 ? 'f' : 'b') }); } };
      cv.onpointerleave = () => on.hover(null);
      cv.onwheel = (e) => { e.preventDefault(); goal.zoom = Math.max(.8, Math.min(4, goal.zoom * Math.exp(-e.deltaY * .0022))); if (goal.zoom <= 1) goal.cy = 90, goal.cx = 0; touch(); };
    },
    hit(spots, q) { let best = null, score = 1.4; if (q) for (const [id, s] of Object.entries(spots)) { if (id === 'extra') continue; for (const [v, dx, y, rx, ry] of s.z) { if (v !== q.v) continue; const d = Math.hypot((q.dx - dx) / rx, (q.y - y) / ry), k = d <= 1 ? d * .5 + rx * ry / 400 : d; if (d <= 1.4 && k < score) { score = k; best = id; } } } return best; },
    // colour the regions: paint(id) gives [r, g, b, strength] or null. Only runs when something changed.
    zones(spots, paint) { hot.fill(0); for (const [id, s] of Object.entries(spots)) { const c = paint(id); if (!c || id === 'extra') continue; const key = JSON.stringify(s.z); let e = map.get(key);
        if (!e) { e = []; for (const [v, dx, y, rx, ry] of s.z) for (let i = 0; i < fig.length; i++) { const q = fig[i][v === 'f' ? 0 : 1], z = v === 'f' ? fig[i][2] : -fig[i][2]; if (z < -.05) continue; const d = Math.hypot((q.dx - dx) / rx, (q.y - y) / ry); if (d < 1.25) e.push([i * 4, Math.min(1, (1.25 - d) / .35) * Math.min(1, (z + .05) * 4) * 255]); } map.set(key, e); }
        for (const [k, w] of e) { const a = w * c[3]; if (a > hot[k + 3]) { hot[k] = c[0] * 255; hot[k + 1] = c[1] * 255; hot[k + 2] = c[2] * 255; hot[k + 3] = a; } } } gl.bindBuffer(gl.ARRAY_BUFFER, hotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hot); touch(); },
    lamp(zone, r, cm, on, mode) { S.col = { red: [1, .2, .1], both: [1, .16, .2], nir: [.78, .16, .62] }[mode] || [1, .2, .1]; const k = zone.join(), a = S.anchors[k] ||= anchor(zone); S.spot = { ...a, r, cm }; S.on = on; cone(); touch(); },
    hover(h, r) { S.hover = h && { p: h.p, r }; touch(); },
    look(zone) { const a = S.anchors[zone.join()] ||= anchor(zone), y = Math.atan2(-a.n[0], a.n[2]) , base = zone[0] === 'b' ? Math.PI : 0, want = base + (zone[0] === 'b' ? -1 : 1) * Math.max(-.55, Math.min(.55, (zone[0] === 'b' ? -1 : 1) * (Math.atan2(Math.sin(y - base), Math.cos(y - base)) * .5))) + .32; goal.yaw = want + Math.round((goal.yaw - want) / 6.2832) * 6.2832; goal.pitch = zone[2] < 20 ? .3 : .04; goal.zoom = 1.3; goal.cy = 90 + (a.p[1] - 90) * .42; goal.cx = 0; touch(); },
    whole() { goal.zoom = 1; goal.cy = 90; goal.pitch = .04; touch(); }, turn() { goal.yaw += Math.PI; touch(); },
    rest(ms) { hold = performance.now() + ms; go(); }, inside(b) { S.inside = b; touch(); }, shift(x) { S.shift = x; touch(); },
    screen(zone) { const { p } = S.anchors[zone.join()] ||= anchor(zone), { m } = mats(cam), q = [0, 1, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return [(q[0] / q[2] + 1) / 2 * W, (1 - q[1] / q[2]) / 2 * H]; },
  };
})();
