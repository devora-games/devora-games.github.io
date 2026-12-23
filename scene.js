// (c) 2026 DevOra Game Studio. All rights reserved. See LICENSE.txt.
// The desktop 3D scene. Loaded only on computers (see app.js), so phones never download it.
import * as THREE from './lib/three.module.min.js';

const V3 = THREE.Vector3, PI = Math.PI, INK = '#170b26';
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = t => t * t * (3 - 2 * t), ease = (dt, k) => 1 - Math.exp(-dt * k);

/* One entry per section, in page order.
   world: index of the mini-world in focus, turn: where the orbit stands, p: point looked at, v/d: camera direction and distance,
   w: width that has to fit, x/y: how far the subject sits from the middle of the window. P/D/M/X/Y are the same for narrow windows. */
const WORLD = { p: [0, .95, 0], v: [0, .36, 1], d: 11, w: 5.4, x: .19, y: .065, M: 6.3, Y: -.19 };
const STOPS = {
  hero:   { bg: '#cfb2fb', turn: PI / 4, all: 1, p: [0, .3, 0], v: [0, .1, 1], d: 21, w: 10.4, x: .205, y: .03, M: 13, Y: -.19 },
  soccer: { ...WORLD, bg: '#f6c945', world: 0 },
  pm:     { ...WORLD, bg: '#2f2e60', world: 1, x: -.19 },
  gamble: { ...WORLD, bg: '#c42525', world: 2 },
  ghost:  { ...WORLD, bg: '#7fe6cc', world: 3, x: -.19 },
  team:   { bg: '#cfb2fb', turn: 6.9, p: [0, .5, 0], v: [0, .02, 1], d: 15.5, w: 9.2, x: .22, y: .04, M: 9, Y: -.2 },
  end:    { bg: '#120818', turn: 7.5, p: [.2, .2, 0], v: [0, .02, 1], d: 21.5, w: 10, x: 0, y: -.155, M: 11, Y: -.2, night: 1 }
};

export async function start(canvas, { calm = false, onSlow = () => {}, manual = false } = {}) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: manual });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.localClippingEnabled = true;
  const scene = new THREE.Scene(); 
  const field = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, edge: { value: 0 }, bend: { value: .1 } };
  if (!manual) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: field, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: 'uniform vec3 a, b; uniform float edge, bend; varying vec2 p; void main() { float d = p.y * .5 + .5 - (edge - bend * p.x * p.x); gl_FragColor = vec4(mix(b, a, smoothstep(-fwidth(d), fwidth(d), d)), 1.);\n#include <colorspace_fragment>\n}' })); f.frustumCulled = false; f.renderOrder = -9; scene.add(f); }
  const cam = new THREE.PerspectiveCamera(34, 1, .1, 90);
  const hemi = new THREE.HemisphereLight('#ffffff', '#b79be6', 1.9), sun = new THREE.DirectionalLight('#fff6e4', 2.2); scene.add(hemi, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 34 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;

  /* ---------- helpers ---------- */
  const pack = new Uint8Array(await (await fetch('img/worlds.bin')).arrayBuffer());
  for (let i = 0, k = 0x5D3A91C7; i < pack.length; i++) { k ^= k << 13; k ^= k >>> 17; k ^= k << 5; pack[i] ^= k & 255; }
  const sizes = new DataView(pack.buffer); let from = 1 + pack[0] * 4;
  const image = (_, i) => new Promise((ok, no) => { const n = sizes.getUint32(1 + i * 4, true), url = URL.createObjectURL(new Blob([pack.subarray(from, from += n)])), im = new Image(); im.onload = () => { URL.revokeObjectURL(url); ok(im); }; im.onerror = no; im.src = url; });
  const NAMES = ["grass", "pack_gold", "pack_silver", "wall_rain", "wall_bed", "chair", "rune_table", "duel_0", "duel_1", "duel_2", "yuki", "ghost", "mirror", "key"];
  const I = Object.fromEntries((await Promise.all(NAMES.map(image))).map((im, i) => [NAMES[i], im]));
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.g = c.getContext('2d', { willReadFrequently: true }); c.g.imageSmoothingEnabled = false; return c; };
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const tex = src => { const t = src.getContext ? new THREE.CanvasTexture(src) : new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  const lam = (color, map, more) => new THREE.MeshLambertMaterial({ color, ...(map && { map }), ...more });
  const put = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // A pixel drawing cut out along its own pixels and given thickness. Origin: bottom centre.
  function slab(img, height, depth, edge = INK, more = {}) {
    const w = img.width, h = img.height, c = paper(w, h); c.g.drawImage(img, 0, 0); const d = c.g.getImageData(0, 0, w, h).data, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 127;
    const u = height / h, X = x => (x - w / 2) * u, Y = y => (h - y) * u, z = depth / 2, pos = [], nor = [], uv = [], idx = [], geo = new THREE.BufferGeometry();
    const quad = (p, n, t) => { const i = pos.length / 3; p.forEach((v, k) => { pos.push(...v); nor.push(...n); uv.push(...(t ? t[k] : [0, 0])); }); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    const l = X(0), r = X(w), t = Y(0);
    quad([[l, 0, z], [r, 0, z], [r, t, z], [l, t, z]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quad([[r, 0, -z], [l, 0, -z], [l, t, -z], [r, t, -z]], [0, 0, -1], [[1, 0], [0, 0], [0, 1], [1, 1]]);
    geo.addGroup(0, 12, 0);
    const runs = (n, m, f, add) => { for (let a = 0; a <= n; a++) for (let b = 0, s = -1; b <= m; b++) { const v = b < m && f(a, b); if (v && s < 0) s = b; if (!v && s >= 0) { add(a, s, b); s = -1; } } };
    runs(h, w, (y, x) => on(x, y) && !on(x, y - 1), (y, a, b) => quad([[X(a), Y(y), z], [X(b), Y(y), z], [X(b), Y(y), -z], [X(a), Y(y), -z]], [0, 1, 0]));
    runs(h, w, (y, x) => on(x, y - 1) && !on(x, y), (y, a, b) => quad([[X(a), Y(y), -z], [X(b), Y(y), -z], [X(b), Y(y), z], [X(a), Y(y), z]], [0, -1, 0]));
    runs(w, h, (x, y) => on(x, y) && !on(x - 1, y), (x, a, b) => quad([[X(x), Y(b), -z], [X(x), Y(b), z], [X(x), Y(a), z], [X(x), Y(a), -z]], [-1, 0, 0]));
    runs(w, h, (x, y) => on(x - 1, y) && !on(x, y), (x, a, b) => quad([[X(x), Y(b), z], [X(x), Y(b), -z], [X(x), Y(a), -z], [X(x), Y(a), z]], [1, 0, 0]));
    geo.addGroup(12, idx.length - 12, 1);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, [lam('#fff', tex(img), { alphaTest: .5, ...more }), lam(edge, null, more)]); m.castShadow = m.receiveShadow = true; return m;
  }
  function ballTexture() { // a truncated icosahedron painted in chunky pixels
    const f = (1 + 5 ** .5) / 2, cells = [], c = paper(96, 48), d = new V3();
    for (const a of [-1, 1]) for (const b of [-f, f]) cells.push([[0, a, b], 1], [[a, b, 0], 1], [[b, 0, a], 1]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const e of [-1, 1]) cells.push([[a, b, e], 0]); cells.push([[0, a / f, b * f], 0], [[a / f, b * f, 0], 0], [[b * f, 0, a / f], 0]); }
    const N = cells.map(([p, k]) => [new V3(...p).normalize(), k]);
    for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) { const th = (y + .5) / 48 * PI, ph = (x + .5) / 48 * PI; d.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)); let a = 9e9, b = 9e9, k = 0; for (const [n, p] of N) { const q = (p ? 2.327 : 2.267) / Math.max(.01, n.dot(d)); if (q < a) { b = a; a = q; k = p; } else if (q < b) b = q; } c.g.fillStyle = k ? '#17131c' : b - a < .1 ? '#5a5468' : '#fff9e8'; c.g.fillRect(x, y, 1, 1); }
    return tex(c);
  }
  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

  /* ---------- the cat: the DevOra logo in 3D ---------- */
  const cat = new THREE.Group(); scene.add(cat);
  const rim = { value: 1 }, rimColor = { value: new THREE.Color('#8a45e8') }, rimmed = mat => { mat.onBeforeCompile = s => { s.uniforms.rim = rim; s.uniforms.rimColor = rimColor;
    s.fragmentShader = 'uniform float rim; uniform vec3 rimColor;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = 1. - abs(dot(normalize(vViewPosition), normal)); outgoingLight += rimColor * rim * smoothstep(.45, 1., edge) * smoothstep(-.5, .75, normal.y - normal.x * .45) * .85;\n#include <opaque_fragment>'); }; return mat; };
  const fur = rimmed(new THREE.MeshPhongMaterial({ color: INK, specular: '#000000', transparent: true })), eyeMat = new THREE.MeshBasicMaterial({ color: '#cf9dff' }), pink = lam('#8b35e0', null, { transparent: true }); // always blended, so turning into a ghost needs no new shader
  const head = new THREE.Group(); cat.add(head);
  put(head, new THREE.SphereGeometry(2.4, 72, 54), fur).scale.set(1.1, .96, 1);
  const ears = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 1.3, .95, .05); g.rotation.set(-.06, 0, -s * .27); head.add(g);
    const cone = (r, h, m, y, z) => { const geo = new THREE.LatheGeometry([...Array(26).keys()].map(i => { const t = i / 25; return new THREE.Vector2(r * (1 - t ** 1.25) ** .9 + .03 * (1 - t), t * h); }), 56); const e = put(g, geo, m, 0, y, z); e.scale.z = .5; return e; };
    cone(1.12, 2.6, fur, 0, 0); cone(.72, 1.75, pink, .55, .27); return g; });
  const eyes = new THREE.Group(); head.add(eyes);
  const eye = [-1, 1].map(s => { const g = new THREE.Group(); g.rotation.set(-.04, s * .36, 0); eyes.add(g); const m = put(g, new THREE.SphereGeometry(1, 32, 24), eyeMat, 0, 0, 2.38); m.scale.set(.42, .74, .2); m.castShadow = m.receiveShadow = false; return m; });

  /* ---------- the ring and its orbit ---------- */
  const tilt = new THREE.Group(); tilt.rotation.set(.3, 0, -.2); scene.add(tilt); const halo = new THREE.Group(); halo.rotation.copy(tilt.rotation); scene.add(halo);
  const band = (r0, r1, h, color) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, 2 * PI); const o = new THREE.Path(); o.absarc(0, 0, r0, 0, 2 * PI, true); s.holes.push(o); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 96 }); g.rotateX(PI / 2); g.translate(0, h / 2, 0); return put(halo, g, lam(color)); };
  const rings = [band(3.25, 4.05, .2, '#8b35e0'), band(4.28, 4.46, .14, '#b46cff')];
  rings.forEach(o => { o.receiveShadow = false; });
  const paws = [-.46, .46].map(a => { const g = new THREE.Group(); g.position.set(Math.sin(a) * 3.5, .16, Math.cos(a) * 3.5); g.rotation.y = a; halo.add(g);
    const blob = (x, y, z, sx, sy, sz) => { const q = put(g, new THREE.SphereGeometry(1, 28, 20), fur, x, y, z); q.scale.set(sx, sy, sz); };
    blob(0, .04, 0, .46, .3, .62); for (const t of [-1, 0, 1]) blob(t * .25, .0, .44 - Math.abs(t) * .06, .165, .2, .25); return g; });

  /* ---------- what the cat does at each game ---------- */
  let haunted = 0; const act = [0, 0, 0, 0]; // haunted: Yuki is on the ghost side of the mirror
  paws.forEach(p => { p.userData.home = p.position.clone(); });
  // SOCCER PACKS: keeps a ball in the air
  const juggle = put(halo, new THREE.SphereGeometry(.46, 32, 24), lam('#fff', ballTexture()));
  // pm: a torch that lights whatever the pointer is over
  const torch = new THREE.Group(); halo.add(torch); {
    const tube = (r0, r1, h, z, mat) => { const q = put(torch, new THREE.CylinderGeometry(r0, r1, h, 24), mat, 0, 0, z); q.rotation.x = PI / 2; return q; };
    tube(.15, .15, .9, .1, lam('#e2453c')); tube(.17, .17, .1, -.32, lam('#f7ebcb')); tube(.3, .16, .34, .68, lam('#f7ebcb')); tube(.25, .25, .04, .86, new THREE.MeshBasicMaterial({ color: '#fff0b8' })).castShadow = false; }
  const beam = (() => { const c = paper(4, 64), g = c.g.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,236,170,.75)'); g.addColorStop(1, 'rgba(255,236,170,.06)'); c.g.fillStyle = g; c.g.fillRect(0, 0, 4, 64);
    const geo = new THREE.CylinderGeometry(.24, .62, 1, 40, 1, true); geo.translate(0, -.5, 0); geo.rotateX(-PI / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })); q.renderOrder = 5; scene.add(q); return q; })();
  const spotlight = new THREE.SpotLight('#ffe9ad', 0, 14, .2, .35, 0); scene.add(spotlight, spotlight.target); const aimAt = new V3();
  // GambleOrDie: hides its cards and now and then plays one
  const cardBack = (() => { const w = I.duel_0.width, h = I.duel_0.height, c = paper(w, h), g = c.g; g.drawImage(I.duel_0, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#7a26cf'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = '#cfb2fb'; g.lineWidth = 3; g.strokeRect(7.5, 7.5, w - 15, h - 15);
    g.fillStyle = '#cfb2fb'; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.sqrt(Math.abs(x - w / 2 + .5) / (w * .3)) + Math.sqrt(Math.abs(y - h / 2 + .5) / (h * .3)) < 1) g.fillRect(x, y, 1, 1); return c; })();
  const fan = new THREE.Group(); halo.add(fan); const hand = [0, 1, 2].map(i => { const g = new THREE.Group(), a = slab(cardBack, 1.7, .05), b = slab(I['duel_' + i], 1.7, .05); a.position.z = .03; b.position.z = -.03; b.rotation.y = PI; g.add(a, b); fan.add(g); return g; });
  const ghostly = new THREE.Color('#f3fffb'), mist = new THREE.Color('#5fd9bd'), violet = new THREE.Color('#8b35e0'), glow = new THREE.Color('#8a45e8'), lilac = new THREE.Color('#cf9dff'), deep = new THREE.Color('#0f5a4c');

  /* ---------- mini-worlds ---------- */
  const R = 1.75, worlds = [], alive = [];
  function world(top, tones, seed) {
    const g = new THREE.Group(), r = seeded(seed), c = paper(96, 28); // rough pixel rock with the top layer dripping over the rim
    for (let y = 0; y < 28; y++) for (let x = 0; x < 96; x++) { c.g.fillStyle = tones[2 + (r() < .22) + (r() < .08)]; c.g.fillRect(x, y, 1, 1); }
    for (let x = 0, d = 5; x < 96; x++) { if (r() < .45) d = clamp(d + (r() < .5 ? -1 : 1), 3, 8); c.g.fillStyle = tones[0]; c.g.fillRect(x, 0, 1, d); c.g.fillStyle = tones[1]; for (let y = 1; y < d; y++) if (r() < .13) c.g.fillRect(x, y, 1, 1); c.g.fillStyle = tones[1]; c.g.fillRect(x, d, 1, 1); }
    put(g, new THREE.SphereGeometry(R, 40, 18, 0, 2 * PI, PI / 2, PI / 2), lam('#fff', tex(c))).scale.y = .92;
    const cap = put(g, new THREE.CylinderGeometry(R, R, .06, 48), [lam(tones[0]), top, lam(tones[0])], 0, .03, 0); cap.rotation.y = PI / 2;
    const w = { g, spin: 0, want: 0, focus: 0 }; scene.add(g); worlds.push(w); g.userData.world = worlds.length - 1; return g;
  }
  const disc = (n, draw) => { const c = paper(n, n); draw(c.g, n); return lam('#fff', tex(c)); };

  { // SOCCER PACKS: pitch, goal, ball, two packs
    const g = world(disc(256, (c, n) => { c.drawImage(I.grass, 0, 0, 340, 340, 0, 0, n, n); c.strokeStyle = '#ecdcb0'; c.lineWidth = 5; c.beginPath(); c.arc(n / 2, n / 2, 44, 0, 7); c.moveTo(0, n / 2); c.lineTo(n, n / 2); c.stroke(); c.fillStyle = '#ecdcb0'; c.fillRect(n / 2 - 5, n / 2 - 5, 10, 10); }), ['#4f9d37', '#3a7a28', '#7a4a26', '#8d5830', '#653c1e'], 7);
    const cream = lam('#f7ebcb'), goal = new THREE.Group(); goal.position.set(-.55, .06, -.75); goal.rotation.y = .34; g.add(goal);
    for (const s of [-1, 1]) { put(goal, box(.08, .85, .08), cream, s * .78, .42, 0); put(goal, box(.05, .68, .05), cream, s * .78, .34, -.42); put(goal, box(.05, .05, .42), cream, s * .78, .03, -.21); }
    put(goal, box(1.64, .08, .08), cream, 0, .85, 0);
    const net = (w, h, x, y, z, rx, ry) => { const c = paper(w * 90 | 0, h * 90 | 0); c.g.fillStyle = '#f7ebcb'; for (let i = 0; i < c.width; i += 7) c.g.fillRect(i, 0, 1, c.height); for (let i = 0; i < c.height; i += 7) c.g.fillRect(0, i, c.width, 1); const m = put(goal, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, side: 2, depthWrite: false }), x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = m.receiveShadow = false; };
    net(1.56, .68, 0, .34, -.42, 0, 0); net(1.56, .45, 0, .77, -.21, -1.18, 0); net(.42, .74, -.78, .37, -.21, 0, PI / 2); net(.42, .74, .78, .37, -.21, 0, PI / 2);
    const pack = (img, x, z, ry, rz) => { const m = slab(img, 1.12, .12); m.position.set(x, .06, z); m.rotation.set(0, ry, rz); g.add(m); return m; };
    pack(I.pack_silver, 1.12, -.42, -.35, -.04); const gold = pack(I.pack_gold, .72, .28, -.18, 0);
    for (const a of [.75, 2.4]) { const x = Math.sin(a) * 1.55, z = Math.cos(a) * 1.55; put(g, box(.03, .46, .03), cream, x, .29, z); const fl = put(g, box(.2, .13, .02), lam('#e2453c'), x + .11, .45, z); fl.castShadow = false; }
    const ball = put(g, new THREE.SphereGeometry(.27, 28, 20), juggle.material);
    alive.push(t => { const h = Math.abs(Math.sin(t * 2.4)); ball.position.set(-.35 + Math.sin(t * .6) * .25, .33 + h * .55, .75); ball.rotation.set(t * 1.6, 0, -t * .7); gold.position.y = .06 + Math.max(0, Math.sin(t * 1.3)) * .06; });
  }
  { // pm: a room with the front cut away, rain in the window
    const g = world(disc(160, (c, n) => { const q = seeded(17); for (let y = 0; y < n; y += 10) { let x = -(q() * 40 | 0); while (x < n) { const w = 26 + (q() * 5 | 0) * 6; c.fillStyle = ['#5a3b46', '#523542', '#62414a', '#4d3240'][q() * 4 | 0]; c.fillRect(x, y, w, 10); c.fillStyle = '#392430'; c.fillRect(x + w - 1, y, 1, 10); x += w; } c.fillRect(0, y + 9, n, 1); } }), ['#45415f', '#383450', '#26243f', '#2d2b4a', '#1d1b33'], 11), rain = tex(I.wall_rain); rain.repeat.set(.25, .25); rain.generateMipmaps = false; rain.minFilter = THREE.LinearFilter;
    const H = 1.42, edge = lam('#1c1a30'), wall = (map, len, x, z, ry) => { const m = put(g, box(len, H, .09), [edge, edge, edge, edge, lam('#fff', map), edge], x, .06 + H / 2, z); m.rotation.y = ry; return m; };
    const a = .72, L1 = H * 383 / 203, L2 = H * 295 / 192, cx = .32, cz = -1.42; // corner of the two walls
    const w1 = Math.min(L1, 2.3), w2 = Math.min(L2, 2.05);
    wall(rain, w1, cx - Math.cos(a) * w1 / 2, cz + Math.sin(a) * w1 / 2, a); wall(tex(I.wall_bed), w2, cx + Math.cos(a) * w2 / 2, cz + Math.sin(a) * w2 / 2, -a);
    const chair = slab(I.chair, .74, .5, '#8f1f33'); chair.position.set(-.62, .06, .62); chair.rotation.y = .25; g.add(chair);
    const weave = disc(48, (c, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - 23.5, y - 23.5); c.fillStyle = d > 21 ? '#2f4f86' : d > 18 ? '#a9cdec' : d > 11 ? '#5b83b8' : d > 9 ? '#a9cdec' : (x + y) % 6 < 2 ? '#4a6fa5' : '#5b83b8'; c.fillRect(x, y, 1, 1); } });
    const rug = put(g, new THREE.CylinderGeometry(.62, .62, .02, 40), [lam('#2f4f86'), weave, weave], .3, .07, .25); rug.castShadow = false;
    const lamp = new THREE.PointLight('#ffd08a', 5, 4, 1.8); lamp.position.set(1.02, .98, .62); g.add(lamp);
    put(g, new THREE.CylinderGeometry(.16, .18, .05, 20), lam('#2a1d14'), 1.02, .085, .55); put(g, new THREE.CylinderGeometry(.022, .022, .8, 10), lam('#2a1d14'), 1.02, .48, .55);
    const shade = (() => { const c = paper(48, 12); for (let x = 0; x < 48; x++) { c.g.fillStyle = x % 6 ? '#ffe0a3' : '#eebb6d'; c.g.fillRect(x, 0, 1, 12); } c.g.fillStyle = '#c98a45'; c.g.fillRect(0, 0, 48, 1); c.g.fillRect(0, 11, 48, 1); return new THREE.MeshBasicMaterial({ map: tex(c), side: 2 }); })();
    put(g, new THREE.CylinderGeometry(.13, .25, .27, 24, 1, true), shade, 1.02, .98, .55).castShadow = false;
    alive.push(t => { const i = Math.floor(t * 9) % 16; rain.offset.set((i % 4) / 4, .75 - Math.floor(i / 4) / 4); const s = g.scale.x; lamp.intensity = (5 + Math.sin(t * 11) * .2) * s * s; lamp.distance = 4 * s; });
  }
  { // GambleOrDie: the rune table and its three cards
    const g = world(disc(192, (c, n) => { c.fillStyle = '#8a2223'; c.fillRect(0, 0, n, n); c.strokeStyle = '#6b1d1f'; c.lineWidth = 9; c.beginPath(); c.arc(n / 2, n / 2, n / 2 - 9, 0, 7); c.stroke(); }), ['#6b1d1f', '#4f1518', '#2b1520', '#381b28', '#1f0f18'], 5);
    const tw = 2.5, td = tw * I.rune_table.height / I.rune_table.width, navy = lam('#1a2030'); put(g, box(tw, .1, td), [navy, navy, lam('#fff', tex(I.rune_table)), navy, navy, navy], 0, .52, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, box(.12, .42, .12), navy, x * (tw / 2 - .1), .27, z * (td / 2 - .1));
    const wood = lam('#7a3d1f'); for (const s of [-1, 1]) { put(g, box(.34, .06, .4), wood, s * 1.45, .32, 0); put(g, box(.05, .5, .4), wood, s * 1.62, .56, 0); for (const z of [-.16, .16]) put(g, box(.05, .26, .05), wood, s * 1.45, .17, z); }
    const gold = lam('#f2b632'), rimGold = lam('#b87716'); for (const [x, z, n] of [[-.86, .3, 4], [-.7, .42, 2], [.9, -.3, 5]]) for (let i = 0; i < n; i++) put(g, new THREE.CylinderGeometry(.075, .075, .026, 18), [rimGold, gold, gold], x + (i % 2) * .008, .585 + i * .03, z);
    const cards = [0, 1, 2].map(i => { const m = slab(I['duel_' + i], .98, .07); m.geometry.translate(0, -.49, 0); g.add(m); return m; });
    alive.push(t => cards.forEach((m, i) => { const k = Math.max(0, Math.sin(t * .9 - i * 2.1)); m.position.set((i - 1) * .82, 1.22 + Math.sin(t * 1.5 + i) * .05 + k * .16, .05 + k * .12); m.rotation.y = (1 - i) * .2 + Math.sin(t * .9 + i) * .16; }));
  }
  let split; { // Ghost Mirror: Yuki walks into the mirror and comes out as a ghost
    const g = world(disc(128, (c, n) => { for (let y = 0; y < 16; y++) for (let x = -1; x < 16; x++) { c.fillStyle = ['#4b5563', '#434c5a', '#525d6d'][(x * 7 + y * 5 + 21) % 3]; c.fillRect(x * 16 + (y % 2) * 8, y * 8, 15, 7); } c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#2b323d'; c.fillRect(0, 0, n, n); }), ['#434c5a', '#2b323d', '#2f3746', '#384152', '#252c38'], 3);
    const mir = slab(I.mirror, 2.15, .2, '#4a281e'); mir.position.set(0, .06, 0); mir.rotation.y = 1.02; g.add(mir);
    const left = new THREE.Plane(), right = new THREE.Plane(), base = [new THREE.Plane(new V3(-1, 0, 0), 0), new THREE.Plane(new V3(1, 0, 0), 0)];
    const yuki = slab(I.yuki, 1.18, .12, INK, { clippingPlanes: [left], clipShadows: true }), ghost = slab(I.ghost, 1.5, .1, '#2f9f8d', { clippingPlanes: [right], clipShadows: true, emissive: '#1d7f6e' }); g.add(yuki, ghost);
    const key = slab(I.key, .62, .1, '#3a2a10'); g.add(key);
    split = () => { g.updateWorldMatrix(true, false); left.copy(base[0]).applyMatrix4(g.matrixWorld); right.copy(base[1]).applyMatrix4(g.matrixWorld); };
    const block = lam('#4b5563'); for (const [x, z, h] of [[-1.25, -.75, .5], [-.9, -1.1, .85], [1.05, -.95, .65], [1.35, -.5, .3]]) put(g, box(.38, h, .38), block, x, .06 + h / 2, z);
    const flames = [[-.9, -1.1, .94], [1.05, -.95, .74]].map(([x, z, y]) => { put(g, new THREE.CylinderGeometry(.09, .06, .12, 12), lam('#2b323d'), x, y + .03, z); const f = put(g, new THREE.OctahedronGeometry(.11, 0), new THREE.MeshBasicMaterial({ color: '#8ff5df' }), x, y + .2, z); f.castShadow = f.receiveShadow = false; return f; });
    alive.push(t => { flames.forEach((f, i) => { f.scale.set(1, 1.7 + Math.sin(t * 9 + i * 2) * .3, 1); f.rotation.y = t * 2 + i; }); const k = (t * .16) % 1, x = lerp(-1.1, 1.15, k); haunted = x > -.05 && k < .97 ? 1 : 0; const fade = Math.min(1, k * 12, (1 - k) * 12); yuki.position.set(x, .06 + Math.abs(Math.sin(t * 7)) * .05, .28); ghost.position.set(x, .18 + Math.sin(t * 2) * .07, .28); yuki.scale.setScalar(fade || .001); ghost.scale.setScalar(fade || .001); key.position.set(1.1, .5 + Math.sin(t * 1.8) * .08, .75); key.rotation.y = t * 1.4; });
  }

  /* ---------- the letter D behind the cat, for the last section ---------- */
  const dGeo = (() => { const s = new THREE.Shape(); s.moveTo(-3.3, 4); s.lineTo(.2, 4); s.absarc(.2, 0, 4, PI / 2, -PI / 2, true); s.lineTo(-3.3, -4); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: .6, bevelEnabled: false, curveSegments: 64 }); })();
  const letter = put(scene, dGeo, [new THREE.MeshBasicMaterial({ color: '#9a3ff0' }), new THREE.MeshBasicMaterial({ color: '#5d1f9c' })], .5, .45, -3.4); letter.castShadow = letter.receiveShadow = false; letter.rotation.z = -.06;

  /* ---------- stars ---------- */
  const starGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 1); s.quadraticCurveTo(.12, .12, .8, 0); s.quadraticCurveTo(.12, -.12, 0, -1); s.quadraticCurveTo(-.12, -.12, -.8, 0); s.quadraticCurveTo(-.12, .12, 0, 1); return new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: false }); })();
  const starMat = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .42 }), rnd = seeded(29);
  const stars = [...Array(26)].map((_, i) => { const m = new THREE.Mesh(starGeo, starMat), a = i * 2.4, r = 7 + rnd() * 9; m.position.set(Math.cos(a) * r * 1.5, Math.sin(a) * r * .8, -7 - rnd() * 7); m.userData.s = .12 + rnd() ** 2 * .42; scene.add(m); return m; });

  /* ---------- pointer ---------- */
  const mouse = { x: 0, y: 0, at: -99 }, ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let clock = 0, boop = 0, blink = 2, back = 0, drag = null, over = null, W = 1, H = 1;
  const hit = e => { ptr.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ptr, cam); const o = ray.intersectObjects([head, ...worlds.map(w => w.g)], true)[0]?.object; for (let p = o; p; p = p.parent) { if (p === head) return 'cat'; if (p.userData.world != null) return p.userData.world; } return null; };
  const tag = document.createElement('div'); tag.className = 'tag'; tag.setAttribute('aria-hidden', 'true'); let named = null;
  if (!manual) {
    canvas.after(tag); canvas.addEventListener('pointerleave', () => { over = null; });
    addEventListener('pointermove', e => { mouse.x = e.clientX / W * 2 - 1; mouse.y = 1 - e.clientY / H * 2; mouse.at = clock; if (drag) { drag.w.want += (e.clientX - drag.x) * .009; drag.moved += Math.abs(e.clientX - drag.x); drag.x = e.clientX; } });
    canvas.addEventListener('pointermove', e => { if (!drag) { const h = hit(e); over = h; canvas.style.cursor = h == null ? '' : h !== 'cat' && worlds[h].focus > .6 ? 'grab' : 'pointer'; } });
    canvas.addEventListener('pointerdown', e => { const h = hit(e); if (h === 'cat') boop = 1; else if (h != null) { drag = { w: worlds[h], i: h, x: e.clientX, moved: 0 }; canvas.setPointerCapture(e.pointerId); if (worlds[h].focus > .6) canvas.style.cursor = 'grabbing'; } });
    const up = e => { if (!drag) return; const d = drag; drag = null; canvas.style.cursor = ''; if (e.type === 'pointerup' && d.moved < 6 && d.w.focus < .6) document.querySelectorAll('[data-world]')[d.i].scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }

  /* ---------- camera ---------- */
  const secs = manual ? [] : [...document.querySelectorAll('[data-cam]')].map(el => ({ el, s: STOPS[el.dataset.cam] })), ORB = 6.4;
  for (const s of Object.values(STOPS)) { s.sky = new THREE.Color(s.bg); if (s.world != null) s.turn = s.world * PI / 2 + PI / 2; }
  // the four worlds sit a quarter turn apart; "turn" rotates world n to the front
  const spot = (i, turn, out, rad = ORB) => out.set(Math.sin(turn - (i + 1) * PI / 2) * -rad, 0, Math.cos(turn - (i + 1) * PI / 2) * rad).applyEuler(tilt.rotation);
  const front = spot(0, PI / 2, new V3()).clone();
  function solve(s) {
    const tan = Math.tan(cam.fov * PI / 360) * 2, m = W < 820; s.ox = m ? 0 : s.x; s.oy = m ? s.Y : s.y;
    s.T = new V3(...s.p); if (s.world != null) s.T.add(front);
    const D = Math.max(s.d * (m ? .9 : 1), (m ? s.M : s.w) / (tan * cam.aspect * (1 - (m ? 0 : 2 * Math.abs(s.ox))))); s.C = new V3(...s.v).normalize().multiplyScalar(D).add(s.T);
  }
  function measure() {
    W = innerWidth; H = innerHeight; gl.setSize(W, H, false); cam.aspect = W / H;
    for (const q of secs) { solve(q.s); const b = q.el.getBoundingClientRect(); q.mid = q === secs[0] ? H / 2 : b.top + scrollY + b.height / 2; q.top = b.top + scrollY; q.end = q.top + b.height; const t = q.el.querySelector('.txt').getBoundingClientRect(); q.txt = [t.left - 26, t.top + scrollY - 26, t.right + 26, t.bottom + scrollY + 26]; }
    secs.forEach((q, i) => { q.cut = secs[i + 1] ? (q.end + secs[i + 1].top) / 2 : 1e9; });
  }
  const now = { C: new V3(), T: new V3(), ox: 0, oy: 0, turn: STOPS.hero.turn, night: 0, all: 1 }, to = { C: new V3(), T: new V3() }; let fresh = true, at = 0;
  const ink = new THREE.Color(INK), dark = new THREE.Color(STOPS.end.bg), black = new THREE.Color(0), look = new V3();
  function pose(a, b, k, dt) {
    const f = calm || fresh ? 1 : ease(dt, 6); fresh = false; const mix = n => lerp(a[n] || 0, b[n] || 0, k);
    to.C.lerpVectors(a.C, b.C, k); to.T.lerpVectors(a.T, b.T, k); if (a.world != null && b.world != null) to.C.addScaledVector(look.set(0, .25, 1), Math.sin(k * PI) * 3.2);
    now.C.lerp(to.C, f); now.T.lerp(to.T, f); now.ox = lerp(now.ox, mix('ox'), f); now.oy = lerp(now.oy, mix('oy'), f); now.turn = lerp(now.turn, mix('turn'), f); now.night = lerp(now.night, mix('night'), f); now.all = lerp(now.all, mix('all'), f);
    cam.position.copy(now.C); cam.lookAt(now.T); cam.setViewOffset(W, H, -now.ox * W, -now.oy * H, W, H);
    worlds.forEach((w, i) => { w.focus = (a.world === i ? 1 - k : 0) + (b.world === i ? k : 0); });
  }
  const pop = t => { t = clamp(t, 0, 1) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; }, arrive = calm || manual || scrollY > 80 ? 99 : 0;
  function tick(dt) {
    clock += dt; const born = clock + arrive; const t = calm ? 2.2 : clock;
    if (secs.length) { const mid = scrollY + H / 2; let i = 0; while (i < secs.length - 2 && mid > secs[i + 1].mid) i++; const a = secs[i], b = secs[i + 1], k = smooth(clamp(((mid - a.mid) / (b.mid - a.mid) - .14) / .72, 0, 1)); at = i + k; pose(a.s, b.s, k, dt);
      let c = 0; while (c < secs.length - 2 && secs[c].cut - scrollY < -H * .12) c++; field.a.value.copy(secs[c].s.sky); field.b.value.copy(secs[c + 1].s.sky); field.edge.value = 1 - (secs[c].cut - scrollY) / H; }
    const day = 1 - now.night, drift = calm ? 0 : Math.sin(t * .22) * .1 * (at < 1 ? 1 - at : 0);
    worlds.forEach((w, i) => {
      spot(i, now.turn + drift, w.g.position, lerp(ORB, 5.7, now.all)); w.g.position.y += Math.sin(t * .9 + i * 1.7) * .1 * (1 - w.focus * .6);
      w.size = lerp(w.size ?? .5, Math.max(w.focus, .45 * now.all), calm ? 1 : ease(dt, 8)); w.up = lerp(w.up ?? 0, over === i && w.focus < .4 ? 1 : 0, ease(dt, 10)); w.g.scale.setScalar(Math.max(.001, w.size * day * (1 + w.up * .16) * pop((born - .75 - i * .13) / .55))); w.g.visible = w.size * day > .02;
      if (!drag) w.want *= 1 - ease(dt, .5); w.spin = lerp(w.spin, w.want, calm ? 1 : ease(dt, 12)); w.g.rotation.y = w.spin + Math.sin(t * .5 + i) * .1;
    });
    if (!drag || true) alive.forEach((f, i) => { if (worlds[i].g.visible) f(t); }); split();
    // the cat watches the pointer; left alone, it watches the world in front of it
    const busy = clock - mouse.at < 3.5, wf = Math.max(...worlds.map(w => w.focus)), ox = now.ox * 2, oy = -now.oy * 2, idle = Math.sin(t * .45) * .5 * (1 - wf);
    worlds.forEach((w, i) => { act[i] = lerp(act[i], smooth(clamp((w.focus - .6) / .35, 0, 1)) * (i === 3 ? haunted : 1), calm || manual ? 1 : ease(dt, i === 3 ? 6 : 8)); });
    let ex = null, ey = 0; const lift = [0, 0], still = f => Math.max(.001, f * pop((born - .25) / .75));
    { const T = 1.05, u = t / T, n = Math.floor(u), q = u - n, A = paws[n & 1].userData.home, B = paws[(n + 1) & 1].userData.home, w = act[0]; // ball from paw to paw
      juggle.position.lerpVectors(A, B, q); juggle.position.y += .62 + 1.75 * 4 * q * (1 - q); juggle.position.z += .35 + .5 * Math.sin(q * PI); juggle.rotation.set(t * 2, 0, (n & 1 ? 1 : -1) * q * 5); juggle.scale.setScalar(still(w)); juggle.visible = w > .01;
      const kick = d => Math.max(0, 1 - Math.abs(d) * 5) * .5 * w; lift[n & 1] += kick(q); lift[(n + 1) & 1] += kick(1 - q); if (w > .5) { ex = juggle.position.x / 2.6; ey = -.1 + q * (1 - q) * 1.6; } }
    { const w = act[1]; torch.visible = beam.visible = w > .01; if (w > .01) { // torch
        lift[1] += .75 * w; const room = worlds[1].g; const cast = (x, y) => { ptr.set(x, y); ray.setFromCamera(ptr, cam); return ray.intersectObject(room, true)[0]; }, h = (busy && cast(mouse.x, mouse.y)) || cast(now.ox * 2 + Math.sin(t * .55) * .17, -now.oy * 2 - .1 + Math.sin(t * .83) * .16); // off the room the torch wanders by itself
        
        if (h) aimAt.lerp(h.point, calm || manual || aimAt.lengthSq() === 0 ? 1 : ease(dt, 9)); else if (aimAt.lengthSq() === 0) aimAt.copy(room.position);
        torch.position.copy(paws[1].userData.home); torch.position.y += .75 * w + .28; torch.position.z += .25; torch.scale.setScalar(still(w)); torch.updateWorldMatrix(true, false); torch.lookAt(aimAt); torch.updateWorldMatrix(false, false);
        beam.position.set(0, 0, .88).applyMatrix4(torch.matrixWorld); beam.lookAt(aimAt); const L = beam.position.distanceTo(aimAt); beam.scale.set(1, 1, L); beam.material.opacity = .62 * w;
        spotlight.position.copy(aimAt).lerp(cam.position, .55); spotlight.position.y += 1.2; spotlight.target.position.copy(aimAt); if (!busy) { look.copy(aimAt).project(cam); ex = (look.x - now.ox * 2) * 2.2; ey = -.34; } }
      spotlight.intensity = 11 * w; hemi.intensity = 1.9 - 1.15 * w; sun.intensity = 2.2 - 1.6 * w; }
    { const w = act[2], c = t % 5.2, up = smooth(clamp((c - 2.6) / .45, 0, 1)) * (1 - smooth(clamp((c - 4.4) / .45, 0, 1))); lift[0] += .5 * w; fan.visible = w > .01; // cards
      fan.position.copy(paws[0].userData.home); fan.position.y += .5 * w - .5; fan.position.z += .5; fan.position.x -= .22; fan.rotation.set(-.12, .12, .12 + Math.sin(t * 1.1) * .03); fan.scale.setScalar(still(w * .86));
      const pick = Math.floor(t / 5.2) % 3; hand.forEach((g, i) => { const k = i === pick ? up : 0; g.position.set((i - 1) * .36, .06 - Math.abs(i - 1) * .1 + k * .55, i * .07 + k * .3); g.rotation.set(0, k * PI, (1 - i) * .3 * (1 - k)); }); }
    paws.forEach((p, i) => { p.position.copy(p.userData.home); p.position.y += lift[i]; p.rotation.x = -lift[i] * .5; });
    const lx = ex != null && !(busy && act[1] > .5) ? clamp(ex, -.75, .75) : busy ? clamp((mouse.x - ox) * .75, -.75, .75) : idle, ly = ex != null && !(busy && act[1] > .5) ? ey : busy ? clamp((mouse.y - oy) * .6, -.45, .45) : -.2 * wf + Math.sin(t * .7) * .06, f = calm ? 1 : ease(dt, 7);
    head.rotation.y = lerp(head.rotation.y, lx * .62, f); head.rotation.x = lerp(head.rotation.x, -ly * .5, f); head.rotation.z = lerp(head.rotation.z, -lx * .1 - .05, f); eyes.rotation.set(-ly * .22, lx * .22, 0);
    boop *= 1 - ease(dt, 4); blink -= dt; if (blink < -.16) blink = 2 + Math.random() * 3.5; const shut = calm ? 0 : Math.max(boop > .25 ? .82 : 0, blink < 0 ? 1 - Math.abs(blink + .08) / .08 : 0, 1 - smooth(clamp((born - .85) / .22, 0, 1)), .28 * act[2]);
    eye.forEach(e => { e.scale.y = .74 * (1 - shut * .93); }); const come = Math.max(.001, pop(born / .7)); cat.scale.set(1 + boop * .05, 1 - boop * .08, 1 + boop * .05).multiplyScalar(come); halo.scale.setScalar(Math.max(.001, pop((born - .25) / .75))); halo.rotation.y = calm ? 0 : (1 - smooth(clamp((born - .25) / 1.1, 0, 1))) * -1.6; back = lerp(back, wf, calm ? 1 : ease(dt, 6)); cat.position.set(0, Math.sin(t * .8) * .06 - 1.15 * back, -4.6 * back); halo.position.set(0, -1.15 * back, -4.6 * back);
    ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.z = -s * .27 + Math.sin(t * 24) * boop * .12 + (calm ? 0 : Math.max(0, Math.sin(t * .7 + i * 2.6) - .96) * 6 * s); });
    // nightfall: fur melts into the background and the logo is what remains
    fur.color.lerpColors(ink, black, now.night); fur.emissive.copy(dark).multiplyScalar(now.night); rim.value = day; pink.color.copy(violet).lerp(dark, now.night);
    { const w = act[3]; fur.color.lerp(ghostly, w); fur.emissive.lerp(mist, w * .55); rimColor.value.lerpColors(glow, ghostly, w); eyeMat.color.lerpColors(lilac, deep, w); pink.color.lerp(ghostly, w * .6); fur.opacity = pink.opacity = 1 - .42 * w; cat.position.y += w * Math.sin(t * 2.2) * .14; }
    letter.scale.setScalar(Math.max(.001, now.night)); letter.visible = now.night > .02; paws.forEach(p => { p.scale.setScalar(Math.max(.001, day)); });
    stars.forEach((s, i) => { s.rotation.set(0, Math.sin(t * .6 + i) * .7, Math.sin(t * .3 + i * 2) * .12); look.copy(s.position).project(cam); const x = (look.x + 1) / 2 * W, y = (1 - look.y) / 2 * H + (manual ? 0 : scrollY);
      const free = secs.every(q => x < q.txt[0] || x > q.txt[2] || y < q.txt[1] || y > q.txt[3]); s.userData.k = lerp(s.userData.k ?? 1, free ? 1 : 0, calm || manual ? 1 : ease(dt, 9)); s.scale.setScalar(Math.max(.001, s.userData.s * s.userData.k * (.88 + Math.sin(t * 1.7 + i * 3) * .12))); });
    sun.target.position.copy(now.T); sun.position.copy(now.T).add(look.set(-5, 9, 8));
    if (!manual) { const w = typeof over === 'number' && !drag && worlds[over].focus < .4 && worlds[over].g.visible ? worlds[over] : null; tag.classList.toggle('on', !!w);
      if (w) { if (named !== over) { named = over; tag.textContent = document.querySelectorAll('[data-world] h2')[over].textContent; } look.copy(w.g.position); look.y -= 1.1 * w.g.scale.x * 1.75; look.project(cam); tag.style.transform = `translate(${(look.x + 1) / 2 * W}px,${(1 - look.y) / 2 * H}px) translate(-50%,0)`; } }
    gl.render(scene, cam);
  }

  /* ---------- run ---------- */
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  if (manual) return { THREE, gl, scene, cam, STOPS, worlds, head, eye, eyes, cat, tilt, stars, letter, alive, split, tick, pose, solve, halo, act, beam, juggle, fanUp: () => hand[0].rotation.y / PI + hand[1].rotation.y / PI + hand[2].rotation.y / PI, size: (w, h) => { W = w; H = h; gl.setPixelRatio(1); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
  measure(); addEventListener('resize', measure); new ResizeObserver(measure).observe(document.body); document.fonts.ready.then(measure);
  // prepare every shader and picture now, so nothing stutters when a world shows up for the first time
  scene.traverse(o => { for (const q of [o.material].flat()) if (q?.map) gl.initTexture(q.map); }); await gl.compileAsync(scene, cam);
  // Watch the frame rate all the time. Below about 48 frames a second, give up quality step by step; if even that is not enough, hand over to the light version.
  const ratio = v => () => { if (gl.getPixelRatio() <= v) return false; gl.setPixelRatio(v); measure(); return true; };
  const savings = [ratio(1.4), ratio(1), () => { sun.castShadow = false; return true; }, ratio(.8)], times = []; let last = 0, stop = false, rest = 40;
  const loop = time => {
    if (stop) return; requestAnimationFrame(loop); const raw = time - last; last = time; if (document.hidden) { times.length = 0; rest = 20; return; }
    if (raw > 400) { times.length = 0; rest = 20; } // the browser is holding the window back: keep drawing, but do not count it as slow
    if (rest > 0) rest--; else if (times.push(raw) === 90) {
      const ms = times.sort((a, b) => a - b)[45]; times.length = 0;
      if (ms > 21 && savings.length) { while (savings.length && !savings.shift()()); rest = 30; } else if (ms > 36) { onSlow(); return; }
    }
    tick(clamp(raw / 1000, .001, .05));
  };
  tick(.016); requestAnimationFrame(loop);
  return { stop() { stop = true; tag.remove(); gl.dispose(); } };
}
