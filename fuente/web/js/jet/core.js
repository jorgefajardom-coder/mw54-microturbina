// Núcleo común de los visores de aviones a escala real (SR-72, F-22, SR-71), igual en escritorio y en celular.
// Todo lo propio de cada avión llega en su config.js: modelo, piezas, física, mecanismos que mueve el Mach, chorros,
// corte, flujo, lectura y misión. Este archivo no escucha ratón, teclado ni toques; las interfaces (desktop.js,
// mobile.js) llaman a las acciones que devuelve `start`.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createFloor } from "../floor.js";
import { studioLights, createComposer, enrichMetal, blackbody, organicPose, disassemblyOrder, sequenceSteps, loadModel, guardContext, hangarEnvironment, compileScene, envSize, panToggle } from "../look.js";
import { createFlame } from "../flame.js";
import { createFlight, jetAirframe } from "../flight.js";

const $ = (id) => document.getElementById(id);
export const fmt = (n, d = 0) => Number(n).toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
// Blender (Z arriba, mm) → glTF (Y arriba): (x, y, z) → (x, z, −y)
export const fromBlender = ([x, y, z]) => new THREE.Vector3(x, z, -y);
const MM = 0.001;
const EASE = (t) => 1 - Math.pow(1 - t, 3);
export const turbo = (t) => {
  t = Math.min(1, Math.max(0, t));
  const r = 0.1357 + t * (4.5974 - t * (42.3277 - t * (130.5887 - t * (150.5666 - t * 58.1375))));
  const g = 0.0914 + t * (2.1856 + t * (4.8052 - t * (14.0195 - t * (4.2109 + t * 2.7747))));
  const b = 0.1067 + t * (12.5925 - t * (60.1097 - t * (109.0745 - t * (88.5066 - t * 26.8183))));
  return new THREE.Color(r, g, b);
};

export async function start(profile, cfg) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const modelLoad = loadModel(cfg.glb, "../assets/draco/");
  const PARTS = await (await fetch(cfg.parts)).json();
  const { op, metalOf, modeOf, gasAlong, K } = cfg.sim;

  // ── escena ──
  const renderer = new THREE.WebGLRenderer({ antialias: profile.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(profile.pixelRatio);
  renderer.setSize(...profile.size());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // la luz es fija y la cámara no cambia las sombras: el mapa sólo se rehace si algo se movió (montaje, mandos, tren),
  // y cada medio segundo por si acaso; en el teléfono ahorra redibujar la escena entera en cada cuadro
  renderer.shadowMap.autoUpdate = false;
  let shadowDirty = true;
  let shadowAt = 0;
  renderer.localClippingEnabled = true;
  $("view").appendChild(renderer.domElement);
  guardContext(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0f12);
  const pmrem = new THREE.PMREMGenerator(renderer);
  hangarEnvironment(scene, pmrem, "../assets/", profile, { hangar: 0.8 }, modelLoad);
  const [W0, H0] = profile.size();
  const camera = new THREE.PerspectiveCamera(32, W0 / H0, 0.1, 600);
  const homeView = () => new THREE.Vector3(...cfg.view.home).multiplyScalar(profile.fit(camera.aspect));
  camera.position.copy(homeView());
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  panToggle(controls);
  controls.target.set(...cfg.view.target);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 4;
  controls.maxDistance = cfg.view.max * profile.fit(camera.aspect);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(40, 60, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
  const S = cfg.shadow;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 160 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new THREE.HemisphereLight(0xbcd2ff, 0x2a2622, 0.4));
  studioLights(scene, cfg.view.max / 4);
  const composer = createComposer(renderer, scene, camera, profile, { aoRadius: cfg.view.max / 140 });
  const floor = createFloor(renderer, { ...cfg.floor, res: profile.textureSize });
  scene.add(floor);

  // ── modelo ──
  const gltf = await modelLoad;
  const model = gltf.scene;
  scene.add(model);
  const parts = [];
  const engineParts = [];
  let engineRoot = null;
  const allMaterials = new Set();
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = true;
      o.material.side = cfg.doubleSided?.test(o.material.name) ? THREE.DoubleSide : THREE.FrontSide;
      // en el teléfono la transmisión del parabrisas obliga a pintar la escena dos veces por cuadro (SR-71 en un Adreno
      // 610: de 35 a 56 fps al quitarla): el mismo tinte con transparencia se ve igual a esta distancia. Igual en el
      // computador de gama baja, que además compilaría cada material opaco dos veces (lienzo y búfer de la transmisión)
      if ((profile.kind === "celular" || profile.tier === "baja") && o.material.transmission > 0) {
        o.material.opacity = Math.min(o.material.opacity, 1 - 0.55 * o.material.transmission);
        o.material.transmission = 0;
        o.material.transparent = true;
        o.material.depthWrite = false;
        o.castShadow = false;
      }
      allMaterials.add(o.material);
    }
    const d = o.userData;
    if (d && d.part) {
      const entry = { obj: o, data: d, home: o.position.clone(), quat: o.quaternion.clone(), offset: fromBlender(d.explode || [0, 0, 0]), via: d.via ? fromBlender(d.via) : null, t: 1, materials: [], T: 15 };
      o.traverse((m) => m.isMesh && entry.materials.push(m));
      if (d.group === "engine" && d.part === cfg.engine) engineRoot = entry;
      if (d.group === cfg.engine) engineParts.push(entry);
      parts.push(entry);
    }
  });
  // cada pieza del motor con su propio material (para que brille sola cuando se calienta) y los metales con microdetalle
  const isEngineGroup = (d) => d.group === cfg.engine || (cfg.engineAlt && d.group === cfg.engineAlt);
  const clones = new Map();
  for (const e of parts) {
    for (const m of e.materials) {
      if (isEngineGroup(e.data)) m.material = m.material.clone();
      else if (m.material.metalness > 0.5) m.material = clones.get(m.material) ?? clones.set(m.material, m.material.clone()).get(m.material);
      if (m.material.metalness > 0.5) enrichMetal(m.material);
      allMaterials.add(m.material);
    }
  }
  for (const e of parts) for (const m of e.materials) m.userData.realMaterial = m.material;
  const spinners = engineParts.filter((e) => e.data.spin);
  const controlParts = parts.filter((e) => e.data.control).map((e) => ({
    e, kind: e.data.control, range: e.data.range, sign: e.data.sign ?? 1, rest: e.quat.clone(),
    axis: e.data.hinge ? fromBlender(e.data.hinge).normalize() : null,
    slide: e.data.slide ? fromBlender(e.data.slide).normalize() : null,
  }));
  // tren retráctil, con la misma palanca que el Hawk: cada pata gira 90° sobre lo alto de su montante (la de morro
  // hacia delante, las principales hacia dentro) y, ya recogida, queda guardada en su pozo (el modelo no tiene compuertas)
  const gearState = { t: 0, target: 0 };
  const gearParts = [];
  {
    model.updateMatrixWorld(true);
    const mc = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    for (const e of parts.filter((p) => p.data.part.startsWith("tren"))) {
      const b = new THREE.Box3().setFromObject(e.obj);
      const top = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
      const nose = e.data.part === "tren.morro";
      const toParent = e.obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      gearParts.push({
        e, rest: e.quat.clone(), q: new THREE.Quaternion(), pivot: e.obj.parent.worldToLocal(top.clone()),
        axis: (nose ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).applyQuaternion(toParent).normalize(),
        angle: nose ? Math.PI / 2 : (Math.sign(top.z - mc.z) || 1) * (Math.PI / 2),
      });
    }
  }
  const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  function poseGear() {
    const k = smooth01((gearState.t - 0.05) / 0.8);
    for (const g of gearParts) { g.q.setFromAxisAngle(g.axis, g.angle * k); g.e.quat.copy(g.q).multiply(g.rest); }
  }
  const lever = new THREE.Vector3();
  function placeGear() {
    for (const g of gearParts) {
      g.e.obj.position.add(lever.copy(g.e.home).sub(g.pivot).applyQuaternion(g.q).add(g.pivot).sub(g.e.home));
      g.e.obj.visible = gearState.t < 0.97;
    }
  }
  // compuertas y flaps que van dentro de una pieza (puertas de la góndola, flaps del eyector, pétalos de la tobera):
  // giran sobre su bisagra y viajan con la pieza en el despiece
  const subControls = [];
  model.traverse((o) => {
    if (o.userData.subcontrol) subControls.push({ obj: o, kind: o.userData.subcontrol, rest: o.quaternion.clone(), axis: fromBlender(o.userData.hinge).normalize(), value: null });
  });
  await compileScene(renderer, scene, camera, composer);
  $("loading")?.remove();
  const meshes = [];
  for (const e of parts) for (const m of e.materials) { m.userData.entry = e; meshes.push(m); }

  // ── estado: el motor, los gases y el Mach, que llega con inercia ──
  const motor = { on: false, spin: 0, heat: 0, angle: 0, thr: 0, target: cfg.throttle ?? 0.85, M: 0, Mtarget: 0, mission: null };
  let o = op(0, 0);
  const isEngine = (e) => e.data.group === cfg.engine || (cfg.engineAlt && e.data.group === cfg.engineAlt);
  function tempTarget(e) {
    const info = PARTS[e.data.part];
    if (info && isEngine(e)) return metalOf(info.zone, o, motor.on && motor.spin > 0.3);
    if (isEngine(e)) return metalOf(cfg.coreZone ?? "hpc", o, motor.on);
    return cfg.skin(e.data.part, o);
  }
  const infoOf = (e) => (e.data.group === cfg.engine ? PARTS[e.data.part] : null);

  // ── montaje y despiece ──
  let timeline = null;
  let exploded = false;
  const late = (e) => cfg.late?.some((p) => e.data.part.startsWith(p));
  function setExploded(share) {
    exploded = share > 0.5;
    for (const e of parts) e.t = share;
    applyPose(0);
  }
  const UP = new THREE.Vector3(0, 1, 0);
  function applyPose(time) {
    for (const e of parts) organicPose(e, time, { up: UP, dir: e.dir ?? 1 });
  }
  // desarme y montaje pieza por pieza, por caminos libres (look.js); el montaje es el desarme al revés
  const order = disassemblyOrder(parts, {
    isGear: (e) => e.data.part.startsWith("tren"),
    isLate: (e) => late(e),
    root: engineRoot,
    isEngine: (e) => e.data.group === cfg.engine,
  });
  const labelOf = (e) => infoOf(e)?.name ?? e.data.label;
  function sequence(target, speed = 1) {
    const steps = sequenceSteps(order, target, { speed, label: labelOf });
    for (const st of steps) st.from = st.e.t;
    timeline = { steps, start: performance.now() / 1000, total: Math.max(...steps.map((x) => x.at + x.dur)) + 0.1 };
    exploded = !!target;
    $("steps").style.display = "block";
  }
  function assemble(speed = 1) {
    setExploded(1);
    exploded = false;
    for (const e of parts) if (e.offset.length() < 1e-6) e.t = 0;
    sequence(0, speed);
  }
  function explode() {
    // si se pulsa a mitad de camino, la secuencia se da la vuelta desde donde está
    sequence(exploded ? 0 : 1);
  }
  function stepTimeline(now) {
    if (!timeline) return;
    const t = now - timeline.start;
    let current = null;
    for (const st of timeline.steps) {
      const k = Math.min(1, Math.max(0, (t - st.at) / st.dur));
      st.e.t = st.from + (st.to - st.from) * k;
      st.e.dir = st.to > st.from ? 1 : -1;
      if (k > 0 && k < 1) current = st;
    }
    if (current) $("steps").textContent = current.say;
    if (t > timeline.total) { timeline = null; $("steps").style.display = "none"; }
  }
  const settle = () => { if (parts.some((e) => e.t > 0.02)) { timeline = null; setExploded(0); } };

  // ── mandos y mecanismos: cada config dice cómo mueve el Mach (o la palanca) cada tipo de pieza ──
  const surf = { roll: 0, pitch: 0, yaw: 0, flap: 0 };
  function poseControls() {
    const D = Math.PI / 180;
    for (const c of controlParts) {
      const drive = cfg.drive[c.kind];
      if (!drive) continue;
      const v = drive(o, surf, c);
      if (v !== c.value) shadowDirty = true;
      if (c.axis) c.e.quat.copy(c.rest).multiply(new THREE.Quaternion().setFromAxisAngle(c.axis, v * D));
      c.value = v;
    }
    for (const c of subControls) {
      const drive = cfg.drive[c.kind];
      if (!drive) continue;
      const v = drive(o, surf, c);
      if (v === c.value) continue;
      shadowDirty = true;
      c.obj.quaternion.copy(c.rest).multiply(new THREE.Quaternion().setFromAxisAngle(c.axis, v * D));
      c.value = v;
    }
  }
  function slideControls() {
    for (const c of controlParts) if (c.slide && c.value) c.e.obj.position.addScaledVector(c.slide, c.value);
  }

  // ── llama: volumen con el gradiente de las fotos reales de este motor y diamantes de choque (flame.js) ──
  const flame = createFlame(scene, cfg.flame, { steps: profile.tier === "baja" ? 20 : profile.tier === "media" ? 28 : 40 });
  for (const p of cfg.plumes) flame.add(scene, fromBlender(p.at).multiplyScalar(MM), p);

  // ── corte por el plano medio del motor, con el aire que lo recorre coloreado por su temperatura ──
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), cfg.cut.z);
  let cutOn = false;
  const FLOW = profile.tier === "baja" ? 360 : 640;
  const flowGeo = new THREE.BufferGeometry();
  // cada parcela de gas deja una estela corta a lo largo de su línea de corriente (segmento de la cabeza a la cola, que
  // se apaga hacia atrás): se lee como flujo continuo y no como granos
  const fpos = new Float32Array(FLOW * 6);
  const fcol = new Float32Array(FLOW * 6);
  const fseed = Float32Array.from({ length: FLOW }, () => Math.random());
  flowGeo.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
  flowGeo.setAttribute("color", new THREE.BufferAttribute(fcol, 3));
  const flow = new THREE.LineSegments(flowGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  flow.frustumCulled = false;
  flow.visible = false;
  scene.add(flow);
  const names = Object.keys(cfg.flow.paths);
  const curves = Object.fromEntries(names.map((n) => [n, new THREE.CatmullRomCurve3(cfg.flow.paths[n].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal", 0.2)]));
  const tmpV = new THREE.Vector3();
  function stepFlow(dt) {
    if (!flow.visible || !engineRoot) return;
    const M = engineRoot.obj.matrixWorld;
    const running = motor.on && motor.spin > 0.3;
    for (let i = 0; i < FLOW; i++) {
      const path = names[i % names.length];
      const share = cfg.flow.share(path, o);
      const alive = i / FLOW < Math.max(0.04, share);
      fseed[i] = (fseed[i] + dt * cfg.flow.speed(path, o) * (0.7 + 0.6 * ((i * 0.618) % 1))) % 1;
      const u = fseed[i];
      const tail = Math.max(0, u - 0.09);
      const oy = ((i * 0.37) % 1) - 0.5, oz = ((i * 0.73) % 1) - 0.5;
      for (const [k, w] of [[0, u], [1, tail]]) {
        const p = curves[path].getPointAt(w);
        const [sy, sz] = cfg.flow.spread(path, w);
        tmpV.copy(fromBlender([p.x, alive ? sy * oy * 2 : 1e6, p.z + sz * oz * 2])).applyMatrix4(M);
        fpos.set([tmpV.x, tmpV.y, tmpV.z], i * 6 + k * 3);
        const c = turbo(gasAlong(path, w, o, running) / 2200);
        const fade = k ? 0.15 : 1;
        fcol.set([c.r * fade, c.g * fade, c.b * fade], i * 6 + k * 3);
      }
    }
    flowGeo.attributes.position.needsUpdate = true;
    flowGeo.attributes.color.needsUpdate = true;
  }

  // ── combustión: volumen de llama alrededor de cada conducto del motor, sólo donde el gas arde (más de ~700 °C según
  // gasAlong: cámara, postquemador, ramjet), con el color de su temperatura y lenguas que avanzan con el flujo. Tres
  // capas concéntricas por conducto; el plano del corte lo abre como al motor. ──
  const BURN_N = 64;
  const burnTemp = new Float32Array(BURN_N * names.length);
  const burnTex = new THREE.DataTexture(burnTemp, BURN_N, names.length, THREE.RedFormat, THREE.FloatType);
  burnTex.magFilter = burnTex.minFilter = THREE.LinearFilter;
  const burnMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, clipping: true,
    uniforms: { uTemp: { value: burnTex }, uTime: { value: 0 }, uHeat: { value: 0 }, uFlow: { value: 0 }, uRows: { value: names.length } },
    vertexShader: `#include <clipping_planes_pars_vertex>
      attribute vec3 buv; varying vec3 vB;
      void main(){ vB = buv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform sampler2D uTemp; uniform float uTime, uHeat, uFlow, uRows; varying vec3 vB;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.03; a *= .5; } return s; }
      // color de la llama por temperatura (°C): rojo oscuro, naranja, amarillo y casi blanco en el postquemador
      vec3 flame(float T){
        vec3 c = mix(vec3(.55, .06, .02), vec3(1., .35, .06), smoothstep(700., 1150., T));
        c = mix(c, vec3(1., .78, .3), smoothstep(1150., 1600., T));
        return mix(c, vec3(1., .95, .85), smoothstep(1600., 2300., T));
      }
      void main(){
        #include <clipping_planes_fragment>
        float u = vB.x, th = vB.y, layer = vB.z;
        float T = texture2D(uTemp, vec2(u, (vB.z * 0. + floor(th) + .5) / uRows)).r;
        float burn = smoothstep(650., 1050., T);
        if (burn <= .01) discard;
        float ang = fract(th);
        float speed = .8 + 3. * uFlow;
        float tongues = fbm(vec2(ang * 22., u * 14. - uTime * speed));
        float flick = fbm(vec2(ang * 47. + layer * 5., u * 26. - uTime * speed * 1.8));
        float a = burn * (.55 + .45 * smoothstep(.2, .85, tongues + .3 * flick)) * mix(1., .65, abs(layer - .5) * 2.);
        vec3 col = flame(T) * (1. + .6 * pow(max(tongues + flick - .85, 0.), 2.) * 3.);
        a *= uHeat;
        gl_FragColor = vec4(col * a * 1.25, min(1., a * 1.1));
      }`,
  });
  const burnMeshes = names.map((n, row) => {
    const pts = cfg.flow.paths[n];
    const curve = curves[n];
    const S = 96, A = 48;
    const pos = [], buv = [], idx = [];
    for (const [k, f] of [[0, 0.6], [1, 0.8], [2, 1]].map(([k, f]) => [k / 2, f])) {
      const base = pos.length / 3;
      for (let i = 0; i <= S; i++) for (let j = 0; j <= A; j++) {
        const u = i / S;
        const p = curve.getPointAt(u);
        const r = Math.max(40, p.z) * f;
        const a = (j / A) * Math.PI * 2;
        // en ejes del motor (Blender, mm): el conducto da vueltas alrededor del eje x a la altura de su línea de corriente
        pos.push(...fromBlender([p.x, r * Math.sin(a), r * Math.cos(a)]).toArray());
        buv.push(u, row + j / (A + 1), k);
      }
      for (let i = 0; i < S; i++) for (let j = 0; j < A; j++) {
        const a = base + i * (A + 1) + j, b = a + A + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("buv", new THREE.Float32BufferAttribute(buv, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, burnMat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    engineRoot?.obj.add(mesh);
    return mesh;
  });
  function stepBurn(dt, assembled) {
    const running = motor.on && motor.spin > 0.3;
    const show = motor.heat > 0.02 && assembled && !!engineRoot;
    for (const m of burnMeshes) m.visible = show;
    if (!show) return;
    names.forEach((n, row) => { for (let i = 0; i < BURN_N; i++) burnTemp[row * BURN_N + i] = gasAlong(n, i / (BURN_N - 1), o, running); });
    burnTex.needsUpdate = true;
    burnMat.uniforms.uTime.value += dt;
    burnMat.uniforms.uHeat.value = motor.heat;
    burnMat.uniforms.uFlow.value = motor.thr;
  }

  // ── mapa de calor ──
  let heatOn = false;
  const heatMats = new Map();
  function paintHeat() {
    for (const e of parts) {
      for (const m of e.materials) {
        if (!heatOn) { m.material = m.userData.realMaterial; continue; }
        let hm = heatMats.get(m);
        if (!hm) { hm = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, side: m.userData.realMaterial.side }); heatMats.set(m, hm); allMaterials.add(hm); }
        hm.color.copy(turbo((e.T - 15) / cfg.heatMax));
        hm.emissive.copy(hm.color).multiplyScalar(0.25);
        hm.clippingPlanes = cutOn ? [cutPlane] : null;
        m.material = hm;
      }
    }
  }
  function setCut(on) {
    cutOn = on;
    for (const m of allMaterials) {
      m.clippingPlanes = on ? [cutPlane] : null;
      m.clipShadows = on;
      if (!cfg.doubleSided?.test(m.name)) m.side = on ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
    flow.visible = on;
  }

  // ── tarjeta de pieza ──
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let hovered = null;
  const glow = new THREE.Color(0xff8a3c);
  function highlight(entry, on) {
    if (!entry) return;
    for (const m of entry.materials) {
      const mat = m.material;
      if (!mat.emissive) continue;
      if (on) { mat.userData.e0 = mat.userData.e0 || mat.emissive.clone(); mat.emissive.copy(glow).multiplyScalar(0.18); }
      else if (mat.userData.e0) mat.emissive.copy(mat.userData.e0);
    }
  }
  function showCard(entry) {
    const card = $("card");
    if (!entry) { card.style.display = "none"; return; }
    const info = infoOf(entry);
    const T = entry.T;
    const label = info?.name ?? entry.data.label;
    const mat = info?.material ?? (entry.materials[0]?.userData.realMaterial?.name || "");
    card.innerHTML =
      `<h2>${label}</h2><div class="mat">${mat}</div><dl>` +
      (info ? `<dt>Fusión</dt><dd>${fmt(info.melt[0])}–${fmt(info.melt[1])} °C</dd><dt>Servicio</dt><dd>${fmt(info.service)} °C</dd>` : "") +
      `<dt>Ahora</dt><dd>${fmt(T)} °C</dd>` +
      (info ? `<dt>Margen</dt><dd>${fmt(info.melt[0] - T)} °C hasta fundir</dd><span class="bar"><i style="width:${Math.min(100, (T / info.melt[0]) * 100).toFixed(1)}%;background:${T > info.service * 0.85 ? "#ff8a3c" : "#7fb2ff"}"></i></span>` : "") +
      `</dl>`;
    card.style.display = "block";
  }
  function pick(x, y) {
    const [w, h] = profile.size();
    mouse.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects(meshes, false).filter((hh) => !cutOn || cutPlane.distanceToPoint(hh.point) >= 0);
    const entry = hits[0] ? hits[0].object.userData.entry : null;
    if (entry !== hovered) {
      highlight(hovered, false);
      hovered = entry;
      highlight(hovered, true);
      showCard(hovered);
    }
    return entry ? infoOf(entry)?.name ?? entry.data.label : null;
  }

  // ── cámara: vista general, vista del corte y acercamiento a una pieza ──
  const VIEWS = {
    home: () => ({ pos: homeView(), target: new THREE.Vector3(...cfg.view.target) }),
    cut: () => ({ pos: new THREE.Vector3(...cfg.cut.pos).sub(new THREE.Vector3(...cfg.cut.target)).multiplyScalar(profile.fit(camera.aspect)).add(new THREE.Vector3(...cfg.cut.target)), target: new THREE.Vector3(...cfg.cut.target) }),
  };
  let camTween = null;
  function flyCamera(view) {
    const v = typeof view === "string" ? VIEWS[view]() : view;
    camTween = { from: camera.position.clone(), fromT: controls.target.clone(), pos: v.pos, target: v.target, start: performance.now() / 1000, dur: 1.5 };
  }
  function focusPicked() {
    if (!hovered) return;
    const box = new THREE.Box3().setFromObject(hovered.obj);
    const c = box.getCenter(new THREE.Vector3());
    const dist = Math.max(4, box.getSize(new THREE.Vector3()).length() * 1.8);
    const dir = camera.position.clone().sub(controls.target).normalize();
    flyCamera({ pos: c.clone().addScaledVector(dir, dist), target: c });
  }
  function stepCamera(now) {
    if (!camTween) return;
    const k = EASE(Math.min(1, (now - camTween.start) / camTween.dur));
    camera.position.lerpVectors(camTween.from, camTween.pos, k);
    controls.target.lerpVectors(camTween.fromT, camTween.target, k);
    if (k >= 1) camTween = null;
  }

  // ── acciones ──
  const listeners = new Set();
  let heatTick = 0;
  let demo = false;
  // ── vuelo: el mismo simulador que el Hawk con la célula de este avión (datos de Aerodinámica, ruedas y cabina
  // medidas en su modelo) y el empuje de su modelo de motor a la Mach y altitud reales, en un aeródromo a escala ──
  let flying = false;
  let flight = null;
  const flyState = { M: 0, thrust: 0, ab: 0 };
  const sound = (h) => Math.sqrt(1.4 * 287 * (h < 11000 ? 288.15 - 0.0065 * h : 216.65));
  function ensureFlight() {
    if (flight) return flight;
    const F = cfg.fly;
    const cockpit = parts.find((e) => e.data.part === "cabina");
    let eye = null;
    if (cockpit) {
      model.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(cockpit.obj).applyMatrix4(model.matrixWorld.clone().invert());
      // ojos del piloto (el de delante en los biplazas): en la mitad delantera de la cúpula, 30 cm bajo el techo
      eye = [bb.min.x + 0.62 * (bb.max.x - bb.min.x), bb.max.y - 0.32];
    }
    const airframe = jetAirframe({
      model, parts, ...F, eye: eye ?? [0.3 * F.length, 1], canopy: parts.filter((e) => e.data.part.startsWith("cabina")).map((e) => e.obj),
      thrust: ({ V, h, rho }) => {
        const M = V / sound(h);
        motor.Mtarget = Math.min(M, cfg.maxMach);
        const oo = op(Math.min(M, cfg.maxMach), motor.thr);
        const rhoOp = 1.225 * Math.exp(-(oo.h ?? 0) / 7.6);
        flyState.M = M;
        flyState.ab = oo.ab ?? 0;
        flyState.thrust = motor.on ? F.engines * oo.thrust * 1000 * Math.pow(rho / rhoOp, 0.75) * motor.spin : 0;
        return flyState.thrust;
      },
      hud: (info, s, short) => {
        const gas = `gas ${(s.throttle * 100).toFixed(0)} %${flyState.ab > 0.2 ? " · postquemador" : ""}`;
        if (!motor.on) return `${cfg.say.engines} apagados · ${short ? "Arranque" : "E"} para arrancar`;
        return short ? `Mach <b>${flyState.M.toFixed(2)}</b> · ${(flyState.thrust / 1000).toFixed(0)} kN · ${gas}` : `${cfg.say.engines} · Mach <b>${flyState.M.toFixed(2)}</b> · <b>${(flyState.thrust / 1000).toFixed(0)}</b> kN · ${gas}`;
      },
    });
    flight = createFlight({ scene, renderer, camera, model, op: () => ({}), motor, lite: profile.kind === "celular", setGear: (t) => (gearState.target = t), setSurfaces: (c) => Object.assign(surf, { roll: c.roll, pitch: c.pitch, yaw: c.yaw, flap: c.flap ?? 0 }), gearState, pad: profile.pad, airframe, envSize: envSize(profile) });
    return flight;
  }
  const camBack = { near: camera.near, far: camera.far, fov: camera.fov };
  const state = () => ({ exploded, running: motor.on, heat: heatOn, cut: cutOn, surfaces: demo, mission: !!motor.mission, mach: motor.Mtarget, throttle: motor.target, flying, gear: !!gearState.target });
  const notify = () => { const st = state(); for (const fn of listeners) fn(st); };
  const actions = {
    assemble() { gearState.target = 0; assemble(); notify(); },
    explode() { gearState.target = 0; explode(); notify(); },
    run() { motor.on = !motor.on; if (motor.on) settle(); notify(); },
    throttle(v) { motor.target = v; notify(); },
    mach(v) { motor.Mtarget = v; motor.mission = null; notify(); },
    mission() { motor.mission = motor.mission ? null : { start: performance.now() / 1000 }; if (motor.mission && !motor.on) { motor.on = true; settle(); } notify(); },
    heat() { heatOn = !heatOn; $("legend").style.display = heatOn ? "block" : "none"; paintHeat(); notify(); },
    cut() { setCut(!cutOn); if (cutOn) settle(); flyCamera(cutOn ? "cut" : "home"); if (heatOn) paintHeat(); notify(); },
    fly() {
      flying = !flying;
      document.body.toggleAttribute("data-flying", flying);
      if (flying) {
        timeline = null; settle(); setExploded(0);
        if (cutOn) setCut(false);
        motor.mission = null; demo = false;
        controls.enabled = false; floor.visible = false;
        ensureFlight().enter();
      } else {
        flight.exit();
        Object.assign(camera, camBack); camera.updateProjectionMatrix();
        controls.enabled = true; floor.visible = true;
        Object.assign(surf, { roll: 0, pitch: 0, yaw: 0, flap: 0 }); motor.Mtarget = 0; gearState.target = 0;
        flyCamera("home");
      }
      notify();
    },
    gear() { gearState.target = gearState.target ? 0 : 1; notify(); },
    surfaces() { demo = !demo; if (!demo) Object.assign(surf, { roll: 0, pitch: 0, yaw: 0, flap: 0 }); notify(); },
  };
  window.__sim = { motor, gearState, camera, controls, model, op: () => o, get flight() { return flight; } };
  // el vuelo se prepara (aeródromo y sombreadores) cuando el visor lleva un rato quieto, así Volar abre al momento. Sólo
  // con el avión armado y quieto: la célula de vuelo mide las ruedas y el centro de gravedad en el modelo, y medida a
  // mitad del montaje inicial dejaba al F-14 con la cola en el suelo
  const warm = () => {
    if (flying) return;
    if (timeline || exploded || !parts.every((e) => e.t < 0.02)) { setTimeout(warm, 1000); return; }
    (window.requestIdleCallback ?? setTimeout)(() => { if (!flying && !timeline && !exploded) ensureFlight().prewarm(composer.target); }, { timeout: 3000 });
  };
  setTimeout(warm, 5000);

  function missionMach(t) {
    const legs = cfg.mission;
    for (let i = 0; i < legs.length - 1; i++) {
      const [t0, m0] = legs[i];
      const [t1, m1] = legs[i + 1];
      if (t <= t1) { const k = (t - t0) / (t1 - t0); return m0 + (m1 - m0) * (k * k * (3 - 2 * k)); }
    }
    return null;
  }

  // ── bucle ──
  const clock = new THREE.Clock();
  let lastMode = null;
  let fpsT = 0;
  let fpsN = 0;
  let ratio = profile.pixelRatio;
  function adapt(dt) {
    if (!profile.adaptive) return;
    fpsT += dt;
    fpsN++;
    if (fpsT < 2) return;
    const fps = fpsN / fpsT;
    fpsT = fpsN = 0;
    const next = fps < 38 ? Math.max(profile.minPixelRatio, ratio * 0.85) : fps > 56 ? Math.min(profile.pixelRatio, ratio * 1.1) : ratio;
    if (Math.abs(next - ratio) > 0.02) { ratio = next; renderer.setPixelRatio(ratio); renderer.setSize(...profile.size()); composer.setPixelRatio?.(ratio); composer.setSize(...profile.size()); }
    profile.onStats?.({ fps, ratio });
  }
  function frame() {
    const dt = Math.min(clock.getDelta(), 1 / 30);
    const now = performance.now() / 1000;
    stepTimeline(now);
    if (motor.mission) {
      const m = missionMach(now - motor.mission.start);
      if (m === null) { motor.mission = null; notify(); }
      else motor.Mtarget = m;
    }
    if (demo) Object.assign(surf, { roll: Math.sin(now * 1.1), pitch: Math.sin(now * 0.8) * 0.8, yaw: Math.sin(now * 0.6), flap: 0.25 + 0.25 * Math.sin(now * 0.5) });
    const Mwant = motor.on ? motor.Mtarget : 0;
    motor.M += (Mwant - motor.M) * (1 - Math.exp(-dt / 1.8));
    motor.thr += ((motor.on ? motor.target : 0) - motor.thr) * (1 - Math.exp(-dt / 1.2));
    motor.spin += ((motor.on ? 1 : 0) * ((o.turbine ?? 1) > 0.05 ? 1 : 0) - motor.spin) * (1 - Math.exp(-dt / (motor.on ? 2.2 : 4)));
    motor.heat += ((motor.on ? 1 : 0) - motor.heat) * (1 - Math.exp(-dt / (motor.on ? 2.5 : 5)));
    o = op(motor.M, motor.thr);
    for (const e of parts) e.T += (tempTarget(e) - e.T) * (1 - Math.exp(-dt / 2.5));
    const gearMoving = gearState.t !== gearState.target;
    gearState.t += (gearState.target - gearState.t) * Math.min(1, dt * 0.9);
    if (Math.abs(gearState.target - gearState.t) < 0.002) gearState.t = gearState.target;
    if (gearMoving) shadowDirty = true;
    poseControls();
    poseGear();
    applyPose(now);
    slideControls();
    placeGear();
    motor.angle += dt * motor.spin * (8 + 30 * motor.thr) * (o.turbine ?? 1);
    for (const e of spinners) e.obj.rotation.x = motor.angle * (e.data.spin ?? 1);
    const assembled = parts.every((e) => e.t < 0.02);
    flame.update({ ...cfg.flame.state(o, motor), time: now, visible: motor.heat > 0.02 && assembled });
    stepFlow(dt);
    stepBurn(dt, assembled);
    // el metal que pasa de ~520 °C empieza a brillar con su color de cuerpo negro
    if (!heatOn) for (const e of engineParts) { if (e === hovered) continue; const g = blackbody(e.T); for (const m of e.materials) m.material.emissive?.copy(g); }
    if (heatOn && (heatTick += dt) > 0.2) { heatTick = 0; paintHeat(); }
    if (hovered && heatTick % 0.2 < dt) showCard(hovered);
    const md = modeOf(motor.M);
    if (md.key !== lastMode) { lastMode = md.key; $("mode").innerHTML = `<b>${md.name}</b> · ${md.say}`; }
    const modeShown = motor.on && !timeline ? "block" : "none";
    if (modeShown !== frame.mode) { frame.mode = modeShown; $("mode").style.display = modeShown; }
    // sólo si cambió: reescribir el mismo texto cada cuadro recalcula estilos y diseño
    const ro = motor.on || motor.M > 0.05 ? cfg.readout(o, motor, md, K) : `En tierra · ${parts.length} piezas · ${cfg.say.engines}`;
    if (ro !== frame.ro) { frame.ro = ro; $("readout").innerHTML = ro; }
    profile.onFrame?.(motor);
    if (flying) flight.update(dt);
    else { stepCamera(now); controls.update(); }
    // el cambio de resolución va antes de dibujar: si va después, ese cuadro se ve negro
    adapt(dt);
    if (shadowDirty || timeline || demo || now - shadowAt > 0.5) { renderer.shadowMap.needsUpdate = true; shadowAt = now; shadowDirty = false; }
    composer.render();
    requestAnimationFrame(frame);
  }
  function resize() {
    const [w, h] = profile.size();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    if (!camTween && !cutOn) flyCamera("home");
    composer.render();   // cambiar el tamaño borra el lienzo: se vuelve a dibujar en el acto para que no parpadee en negro
  }
  setExploded(0);
  if (!still) setTimeout(() => { assemble(2.2); notify(); }, 600);
  frame();
  return { actions, state, pick, focusPicked, resize, onChange: (fn) => { listeners.add(fn); fn(state()); }, canvas: renderer.domElement, maxMach: cfg.maxMach };
}
