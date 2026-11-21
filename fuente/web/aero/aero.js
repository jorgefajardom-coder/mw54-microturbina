// Aerodinámica: cada avión del sitio en vuelo, con el aire que lo rodea. Subsónico, el aire se aparta antes de llegar
// al morro; supersónico, no se entera hasta que cruza el cono de Mach (semiángulo μ = asen 1/M) y ahí se comprime y se
// calienta de golpe. El panel da la atmósfera a esa altitud, la presión dinámica, la temperatura de remanso, el
// coeficiente de sustentación que pide el vuelo nivelado, la resistencia (de forma, de onda e inducida) y la finura.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadModel, guardContext, studioLights, compileScene } from "../js/look.js";
import * as sr71 from "../sr71/sim.js";
import * as f22 from "../f22/sim.js";
import * as f14 from "../f14/sim.js";
import * as sr72 from "../sr72/sim.js";
import { createTunnel, silhouette, supported, checkSod, checkOblique, obliqueBeta, obliqueTheta, shockDensity, shockFit } from "./tunnel.js";

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n).toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const tx = (s) => window.mw54i18n?.t(s) ?? s; // traducción del texto que se dibuja en un canvas (ver i18n/i18n.js)
addEventListener("mw54:lang", () => { try { drawChart(); } catch { /* aún no hay avión cargado */ } });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const G0 = 9.80665;

// Datos de cada avión: superficie alar S (m²), masa en vuelo (kg), alargamiento, eficiencia de Oswald, resistencia
// de forma subsónica, pico de resistencia de onda al cruzar Mach 1 y valor supersónico (en veces la subsónica),
// empuje máximo y altitud según el Mach (de su propio sim.js). Valores públicos aproximados; el SR-72, estimado.
const AIRCRAFT = {
  hawk: {
    name: "Hawk 1:7 con MW54", glb: "../assets/mw54.glb", S: 0.34, m: 7.5, AR: 5.3, e: 0.8, cd0: 0.03, peak: 1, sup: 1, maxM: 0.3, step: 0.005,
    engines: 1, thrust: () => 0.054, h: () => 0.1,
    note: "Una maqueta de 2 m vuela a menos de 300 km/h: el aire es incompresible y la resistencia la ponen el roce y la que induce la sustentación.",
  },
  sr71: { name: "SR-71 Blackbird", glb: "../sr71/sr71.glb", S: 167, m: 50000, AR: 1.7, e: 0.7, cd0: 0.011, peak: 2.4, sup: 1.55, maxM: 3.3, engines: 2, thrust: (M) => sr71.op(M, 1).thrust, h: (M) => sr71.op(M, 1).h, note: "Ala en delta muy fina y aristas a lo largo del morro: a Mach 3,2 el cono de Mach se cierra a 18° y la temperatura de remanso pasa de 400 °C." },
  f22: { name: "F-22 Raptor", glb: "../f22/f22.glb", S: 78, m: 29000, AR: 2.4, e: 0.75, cd0: 0.016, peak: 2.3, sup: 1.6, maxM: 2.25, engines: 2, thrust: (M) => f22.op(M, 1).thrust, h: (M) => f22.op(M, 1).h, note: "Ala en diamante de 42° de flecha: vuela en supercrucero, a Mach 1,5 o más sin postquemador." },
  f14: { name: "F-14 Tomcat", glb: "../f14/f14.glb", S: 52.5, m: 27000, AR: 7.3, e: 0.8, cd0: 0.02, peak: 2.5, sup: 1.7, maxM: 2.34, engines: 2, thrust: (M) => f14.op(M, 1).thrust, h: (M) => f14.op(M, 1).h, sweep: (M) => f14.op(M, 1).sweep, note: "El ala barre de 20° a 68°: abierta da alargamiento para despegar de un portaaviones; cerrada esconde el ala dentro del cono de Mach." },
  sr72: { name: "SR-72 (concepto)", glb: "../sr72/sr72.glb", S: 90, m: 35000, AR: 1.3, e: 0.65, cd0: 0.01, peak: 2.2, sup: 1.4, maxM: 6, engines: 2, thrust: (M) => sr72.op(M, 1).thrust, h: (M) => sr72.op(M, 1).h, note: "Cuerpo sustentador en punta de flecha: por encima de Mach 5 el choque se pega al cuerpo y el aire se calienta tanto que la química del aire empieza a contar." },
};

// Atmósfera estándar (ISA) hasta 32 km; h en km. Devuelve temperatura (K), presión (Pa), densidad y velocidad del sonido.
function atmosphere(h) {
  let T, p;
  if (h < 11) { T = 288.15 - 6.5 * h; p = 101325 * (T / 288.15) ** 5.2559; }
  else if (h < 20) { T = 216.65; p = 22632 * Math.exp((-G0 * (h - 11) * 1000) / (287.05 * T)); }
  else { T = 216.65 + (h - 20); p = 5474.9 * (T / 216.65) ** (-34.163); }
  const rho = p / (287.05 * T);
  return { T, p, rho, a: Math.sqrt(1.4 * 287.05 * T), mu: (1.458e-6 * T ** 1.5) / (T + 110.4) };
}

// Polar: resistencia de forma con su subida de onda al cruzar Mach 1 e inducida 1/(π e AR), que en supersónico crece
// con √(M²−1) (la sustentación ya no sale del alargamiento sino de la presión sobre la superficie).
function polar(c, M) {
  const wave = M < 0.8 ? 1 : M < 1.05 ? 1 + (c.peak - 1) * smooth(0.8, 1.05, M) : c.sup + (c.peak - c.sup) * Math.exp(-(M - 1.05) * 1.6);
  let AR = c.AR;
  if (c.sweep) AR = c.AR * (Math.cos((c.sweep(M) * Math.PI) / 180) / Math.cos((20 * Math.PI) / 180)) ** 2;
  const Ksub = 1 / (Math.PI * c.e * AR);
  const K = M < 1 ? Ksub : Math.max(Ksub, Math.sqrt(M * M - 1) / 4);
  return { cd0: c.cd0 * wave, K, AR };
}

function state(c, M) {
  const h = c.h(M);
  const air = atmosphere(h);
  const V = Math.max(M, 0.02) * air.a;
  const q = 0.5 * air.rho * V * V;
  const W = c.m * G0;
  const CL = W / (q * c.S);
  const { cd0, K, AR } = polar(c, M);
  const CD = cd0 + K * CL * CL;
  const D = q * c.S * CD;
  const thrust = c.engines * c.thrust(M) * 1000;
  const L = c.S ** 0.5 * 2.2;
  return { h, air, V, q, CL, CD, cd0, Di: q * c.S * K * CL * CL, D, LD: CL / CD, thrust, AR, T0: air.T * (1 + 0.2 * M * M), Re: (air.rho * V * L) / air.mu, mu: M > 1 ? Math.asin(1 / M) : null };
}

function regime(M) {
  if (M < 0.3) return ["Incompresible", "El aire apenas cambia de densidad: se aparta antes de llegar y rodea el avión."];
  if (M < 0.8) return ["Subsónico", "El aire se comprime un poco; las perturbaciones viajan por delante del avión y el flujo se prepara para pasar."];
  if (M < 1.2) return ["Transónico", "Sobre el ala ya hay zonas supersónicas que acaban en choques: la resistencia de onda sube de golpe."];
  if (M < 5) return ["Supersónico", "El aire de delante no sabe que llega el avión: lo cruza el cono de Mach y ahí se comprime y se calienta de golpe."];
  return ["Hipersónico", "El choque se pega al cuerpo y la capa de aire comprimido es tan caliente que el calor manda sobre la forma."];
}

// ── escena ──
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
$("view").appendChild(renderer.domElement);
guardContext(renderer);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0f12);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(30, 50, 20);
scene.add(sun, new THREE.HemisphereLight(0xbcd2ff, 0x2a2622, 0.5));
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 2000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
let lights = null;

// cono de Mach con el vértice en el morro y el eje hacia atrás
const coneMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uColor: { value: new THREE.Color(0xff9a50) }, uAlpha: { value: 0 } },
  vertexShader: "varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = uv.y; vec4 p = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
  fragmentShader: "uniform vec3 uColor; uniform float uAlpha; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(1. - abs(dot(vN, vV)), 2.); float fade = smoothstep(0., .25, vT) * smoothstep(1., .55, vT); gl_FragColor = vec4(uColor * (0.25 + 1.4 * rim), uAlpha * (0.25 + rim) * fade); }",
});
const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 96, 1, true), coneMat);
const coneHolder = new THREE.Group();
coneHolder.add(cone);
scene.add(coneHolder);

// partículas del aire: cada una sigue una línea de corriente de la que se ve un trazo corto
const small = matchMedia("(max-width: 760px)").matches;
const COUNT = small ? 900 : 2200;
const TRAIL = 6;
const flowGeo = new THREE.BufferGeometry();
const flowPos = new Float32Array(COUNT * TRAIL * 2 * 3);
const flowCol = new Float32Array(COUNT * TRAIL * 2 * 3);
flowGeo.setAttribute("position", new THREE.BufferAttribute(flowPos, 3));
flowGeo.setAttribute("color", new THREE.BufferAttribute(flowCol, 3));
const flow = new THREE.LineSegments(flowGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
flow.frustumCulled = false;
scene.add(flow);
const seeds = Array.from({ length: COUNT }, () => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1]);

let current = null;
let box = null;
let profile = null;

// sección del avión a lo largo de x: en cada franja, cuánto se extiende hacia arriba/abajo y hacia los lados desde el
// eje. El aire de cada franja rodea esa elipse (por fuera de las alas, por encima y por debajo del fuselaje)
const BINS = 72;
function sectionsOf(model, box) {
  const hy = new Float32Array(BINS);
  const hz = new Float32Array(BINS);
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const L = box.max.x - box.min.x;
  const v = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const b = Math.min(BINS - 1, Math.max(0, Math.floor(((v.x - box.min.x) / L) * BINS)));
      hy[b] = Math.max(hy[b], Math.abs(v.y - cy));
      hz[b] = Math.max(hz[b], Math.abs(v.z - cz));
    }
  });
  // envolvente con pendiente limitada: la sección sólo crece o mengua a lo largo de x a un ritmo acotado (unos 25° desde
  // el eje) y siempre queda por fuera del avión; luego una media corta quita las esquinas. Con la envolvente de dos
  // vecinas y una media, el ala abierta del F-14 (de 3 m de fuselaje a 19,5 m de envergadura en dos franjas) empujaba
  // las líneas de lado de golpe y se veían zigzags blancos y naranjas alrededor del avión
  const soften = (arr) => {
    const step = (L / BINS) * 0.47;
    const env = Array.from(arr);
    for (let i = 1; i < BINS; i++) env[i] = Math.max(env[i], env[i - 1] - step);
    for (let i = BINS - 2; i >= 0; i--) env[i] = Math.max(env[i], env[i + 1] - step);
    return env.map((_, i) => { const w = env.slice(Math.max(0, i - 3), i + 4); return Math.max(env[i], w.reduce((a, b) => a + b, 0) / w.length); });
  };
  return { hy: soften(hy), hz: soften(hz), cy, cz };
}
let M = 0;
const models = {};
const cold = new THREE.Color(0x7fb2ff);
const warm = new THREE.Color(0xffffff);
const hot = new THREE.Color(0xff8a3c);

// alas de flecha variable (F-14): cada semiala gira sobre su pivote lo que va de los 20° del dibujo a la flecha del Mach
function poseSweep(model, deg) {
  for (const w of model.userData.sweepers ?? []) w.obj.quaternion.copy(w.rest).multiply(new THREE.Quaternion().setFromAxisAngle(w.axis, (-(deg - 20) * w.sign * Math.PI) / 180));
  model.updateMatrixWorld(true);
}
let sweepNow = null;
// cambio de avión: el que se ve sigue en pantalla hasta que el nuevo está cargado y compilado, y la cámara se desliza
// hasta el nuevo encuadre. Antes el avión desaparecía al pulsar, la cámara saltaba y, si se pulsaba otro mientras uno
// cargaba, quedaban los dos en la escena uno encima del otro
let showing = 0;
let glide = null;
async function show(id) {
  const c = AIRCRAFT[id];
  const token = ++showing;
  document.querySelectorAll("[data-plane]").forEach((b) => b.toggleAttribute("aria-pressed", b.dataset.plane === id));
  $("loading").hidden = false;
  if (!models[id]) {
    const gltf = await loadModel(c.glb, "../assets/draco/");
    // la cabina con transmisión obliga a pintar la escena dos veces por cuadro y a compilar cada material opaco dos
    // veces (lienzo y búfer de la transmisión); a la escala del avión entero el mismo tinte con transparencia se ve igual
    gltf.scene.traverse((o) => {
      if (!o.isMesh || !(o.material.transmission > 0)) return;
      o.material.opacity = Math.min(o.material.opacity, 1 - 0.55 * o.material.transmission);
      o.material.transmission = 0;
      Object.assign(o.material, { transparent: true, depthWrite: false });
    });
    // en vuelo: el tren de aterrizaje recogido (el cargador de three quita los puntos: "tren.derecho" llega "trenderecho")
    gltf.scene.traverse((o) => { if (/^tren/.test(o.name)) o.visible = false; });
    const sweepers = [];
    gltf.scene.traverse((o) => {
      const d = o.userData;
      if (d.control === "sweep" && d.hinge) sweepers.push({ obj: o, rest: o.quaternion.clone(), axis: new THREE.Vector3(d.hinge[0], d.hinge[2], -d.hinge[1]).normalize(), sign: d.sign ?? 1 });
    });
    gltf.scene.userData.sweepers = sweepers;
    models[id] = gltf.scene;
  }
  if (token !== showing) return;           // ya se eligió otro avión mientras éste cargaba
  const model = models[id];
  // la caja y las secciones se miden con el avión en vuelo nivelado y las alas en la flecha de este Mach
  const M0 = Math.min(c.maxM, id === "hawk" ? 0.15 : Math.max(0.85, c.maxM * 0.8));
  if (c.sweep) poseSweep(model, c.sweep(M0));
  scene.add(model);
  model.updateMatrixWorld(true);
  const nextBox = new THREE.Box3().setFromObject(model);
  const L = nextBox.max.x - nextBox.min.x;
  const nextLights = studioLights(scene, L);
  // con las luces ya puestas (cambian la clave de cada programa), los sombreadores del avión se compilan en paralelo
  // antes de quitar el aviso, no en el primer cuadro
  const prev = current ? models[current] : null;
  if (prev && prev !== model) prev.visible = false;
  await compileScene(renderer, scene, camera, { ready: Promise.resolve(), target: null });
  if (prev && prev !== model) prev.visible = true;
  if (token !== showing) { scene.remove(model, nextLights.fill, nextLights.rim); return; }
  if (prev && prev !== model) scene.remove(prev);
  if (lights) scene.remove(lights.fill, lights.rim);
  lights = nextLights;
  current = id;
  box = nextBox;
  profile = sectionsOf(model, box);
  sweepNow = c.sweep ? c.sweep(M0) : null;
  $("loading").hidden = true;
  camera.near = L / 200;
  camera.far = L * 60;
  camera.updateProjectionMatrix();
  const centre = box.getCenter(new THREE.Vector3());
  // el mismo punto de vista relativo que llevaba, a la escala del nuevo avión (el primero, desde su ángulo de inicio)
  const dir = prev ? camera.position.clone().sub(controls.target).normalize() : new THREE.Vector3(-1.1, 0.55, 1.25).normalize();
  const to = { target: centre.clone(), pos: centre.clone().add(dir.multiplyScalar(new THREE.Vector3(-1.1, 0.55, 1.25).length() * L * 1.25)) };
  if (prev) glide = { t0: performance.now(), from: { target: controls.target.clone(), pos: camera.position.clone() }, to };
  else { controls.target.copy(to.target); camera.position.copy(to.pos); }
  controls.minDistance = L * 0.6;
  controls.maxDistance = L * 6;
  const slider = $("mach");
  slider.max = c.maxM;
  slider.step = c.step ?? 0.01;
  setMach(Math.min(c.maxM, id === "hawk" ? 0.15 : Math.max(0.85, c.maxM * 0.8)));
  drawChart();
  if (view === "tunel") buildMask(true);
}

function setMach(value) {
  M = Number(value);
  $("mach").value = M;
  update();
}

function update() {
  const c = AIRCRAFT[current];
  if (c.sweep && models[current]) {
    // el ala sigue la flecha del Mach (antes se quedaba abierta a 20° aunque el panel dijera 68°)
    const d = c.sweep(M);
    if (sweepNow === null || Math.abs(d - sweepNow) > 0.5) {
      poseSweep(models[current], d);
      box = new THREE.Box3().setFromObject(models[current]);
      profile = sectionsOf(models[current], box);
      sweepNow = d;
    }
  }
  const s = state(c, M);
  const [name, say] = regime(M);
  $("regime").innerHTML = `<b>${name}</b> · ${say}`;
  $("machOut").textContent = fmt(M, M < 1 ? 2 : 1);
  const rows = [
    ["Altitud", `${fmt(s.h, s.h < 1 ? 1 : 1)} km`],
    ["Velocidad", `${fmt(s.V * 3.6)} km/h`],
    ["Sonido a esa altura", `${fmt(s.air.a)} m/s · ${fmt(s.air.T - 273.15)} °C`],
    ["Densidad del aire", `${fmt(s.air.rho, 3)} kg/m³`],
    ["Presión dinámica", `${fmt(s.q / 1000, 1)} kPa`],
    ["Temperatura de remanso", `${fmt(s.T0 - 273.15)} °C`],
    ["Cono de Mach", s.mu ? `${fmt((s.mu * 180) / Math.PI, 1)}° de semiángulo` : "no hay: subsónico"],
    ["Reynolds", `${(s.Re / 1e6).toLocaleString("es-ES", { maximumFractionDigits: s.Re > 1e7 ? 0 : 1 })} millones`],
    ["CL para vuelo nivelado", fmt(s.CL, 3)],
    ["CD (forma + onda / inducida)", `${fmt(s.cd0, 4)} / ${fmt(s.CD - s.cd0, 4)}`],
    ["Finura L/D", fmt(s.LD, 1)],
    ["Resistencia", s.D > 2000 ? `${fmt(s.D / 1000, 1)} kN` : `${fmt(s.D, 1)} N`],
    ["Empuje disponible", s.thrust > 2000 ? `${fmt(s.thrust / 1000, 1)} kN` : `${fmt(s.thrust, 1)} N`],
  ];
  if (c.sweep) rows.splice(8, 0, ["Flecha del ala", `${fmt(c.sweep(M))}° · alargamiento ${fmt(s.AR, 1)}`]);
  $("data").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  $("note").textContent = c.note;
  const margin = s.thrust - s.D;
  $("verdict").innerHTML = s.CL > 1.4 ? "<b>Demasiado lento:</b> el ala no da la sustentación que pide el peso." : margin < 0 ? `<b>No llega:</b> le faltan ${s.D - s.thrust > 2000 ? fmt((s.D - s.thrust) / 1000, 1) + " kN" : fmt(s.D - s.thrust, 1) + " N"} de empuje para sostener este Mach.` : `<b>Vuela:</b> le sobran ${margin > 2000 ? fmt(margin / 1000, 1) + " kN" : fmt(margin, 1) + " N"} de empuje para acelerar o subir.`;
  // cono de Mach: vértice en el morro, abre hacia atrás con semiángulo μ
  if (box) {
    const L = box.max.x - box.min.x;
    const len = L * 1.6;
    const mu = s.mu ?? 0;
    coneMat.uniforms.uAlpha.value = s.mu ? 0.3 : 0;
    cone.scale.set(Math.tan(mu) * len, len, Math.tan(mu) * len);
    cone.position.set(0, -len / 2, 0);
    coneHolder.position.set(box.max.x, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
    coneHolder.rotation.set(0, 0, -Math.PI / 2);   // el eje del cono (y local) apunta hacia atrás (−x)
  }
  marker();
  if (view === "tunel") { tunnelFlow(); fieldLabel(); }
}

// ── túnel de viento 2D ──
// La misma escena vista como un corte: el avión (su silueta lateral o la sección del ala) dentro de una malla donde la
// GPU resuelve Navier-Stokes en cada cuadro (tunnel.js). Por debajo de Mach 0,3 con Lattice Boltzmann incompresible; por
// encima, con volúmenes finitos compresibles, que dan los choques. La malla no llega al Reynolds del avión real (decenas
// de millones): el del túnel se muestra al lado, para que se vea qué parte del flujo es fiel y cuál no.
const TN = small ? { nx: 256, ny: 128 } : { nx: 384, ny: 192 };
let view = "3d";
let tunnel = null;
let cut = "perfil";
let field = 0;
let alpha = 4;
let tunnelRe = 0;
let tick = 0;
const drawSize = new THREE.Vector2();

function tunnelFlow() {
  const chord = tunnel.flow.chord;
  if (M < 0.3) {
    // red con u = 0,08 (Mach de la red 0,14, lejos de su límite de compresibilidad); τ ≥ 0,515 para que no se vuelva
    // inestable, más el modelo de submalla en los cortes fuertes
    const U = 0.08;
    const tau = Math.max(0.515, 0.5 + (3 * U * chord) / 1200);
    tunnel.setFlow({ mode: "lbm", M, U, tau, cs: 0.15 });
    tunnelRe = (U * chord) / ((tau - 0.5) / 3);
  } else {
    tunnelRe = 5000;
    tunnel.setFlow({ mode: "ns", M, mu: (M * chord) / tunnelRe });
  }
}

function fieldLabel() {
  const ns = tunnel.flow.mode === "ns";
  const b = $("field3");
  b.textContent = ns ? "Choques" : "Remolinos";
  b.dataset.field = ns ? "3" : "2";
  if (field >= 2) { field = ns ? 3 : 2; }
  document.querySelectorAll("[data-field]").forEach((x) => x.toggleAttribute("aria-pressed", Number(x.dataset.field) === field));
}

function buildMask(restart) {
  if (!tunnel || !current) return;
  const { mask, chord, scale } = silhouette(renderer, models[current], box, { ...TN, alpha, cut });
  tunnel.setMask(mask, chord, scale);
  tunnelFlow();
  if (restart) tunnel.reset();
  fieldLabel();
}

const FIELD_TEXT = [
  "<b>Velocidad</b> · azul, más lento que el aire libre; oscuro, igual; naranja, más rápido.",
  "<b>Presión</b> (Cp) · naranja, el aire se frena y aprieta; azul, succión. La diferencia entre arriba y abajo es la sustentación.",
  "<b>Remolinos</b> (vorticidad) · el aire que gira: la capa límite que se despega y la estela que deja el avión.",
  "<b>Choques</b> (schlieren numérico) · donde la densidad cambia de golpe: el choque del morro y los choques oblicuos donde la superficie se mete en el aire, y los abanicos de expansión de Prandtl-Meyer, más difusos, donde se aparta.",
];

function tunnelReadout() {
  const f = tunnel.forces();
  const s = state(AIRCRAFT[current], M);
  const ns = tunnel.flow.mode === "ns";
  const chords = (tunnel.time * (ns ? M : tunnel.flow.U)) / tunnel.flow.chord;
  $("tunnelInfo").innerHTML = `${FIELD_TEXT[field]} Corte 2D: es como un ala (o un fuselaje) infinitamente ancha con esta forma; las puntas y el flujo de un lado a otro no están.${ns ? " La superficie corta las celdas de la malla como corta la forma real (celdas cortadas), así que los choques salen con el ángulo de la forma lisa." : ""}`;
  const rows = [
    ["Método", ns ? "Navier-Stokes compresible · volúmenes finitos HLL" : "Navier-Stokes incompresible · Lattice Boltzmann D2Q9"],
    ["Malla", `${tunnel.nx} × ${tunnel.ny} celdas · cuerda de ${tunnel.flow.chord}`],
    ["Reynolds del túnel", `${fmt(tunnelRe)} (el avión real: ${fmt(s.Re / 1e6)} millones)`],
    ["Tiempo simulado", `${fmt(chords, 1)} cuerdas recorridas`],
  ];
  if (f) rows.push(["Cl / Cd del corte (por presión)", `${fmt(f.cl, 2)} / ${fmt(f.cd, 3)}`]);
  if (ns && M > 1) {
    // lo que dice la teoría a este Mach, para comparar con lo que se ve
    const b = obliqueBeta(M, 10);
    rows.push(["Ondas de Mach (μ = asen 1/M)", `${fmt((Math.asin(1 / M) * 180) / Math.PI, 1)}°`]);
    rows.push(["Choque que desvía 10° (θ-β-M)", b ? `β = ${fmt(b, 1)}° · densidad × ${fmt(shockDensity(M, b), 2)}` : "se separa: choque curvo delante"]);
  }
  $("tunnelData").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
}

// ── comprobación en la página: Sod y θ-β-M con el mismo solucionador, dibujados contra la solución exacta ──
let checking = false;
function chartCtx(canvas) {
  const r = Math.min(devicePixelRatio, 2);
  canvas.width = canvas.clientWidth * r;
  canvas.height = canvas.clientHeight * r;
  const c = canvas.getContext("2d");
  c.setTransform(r, 0, 0, r, 0, 0);
  c.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  c.font = "10px ui-monospace, Menlo, monospace";
  return [c, canvas.clientWidth, canvas.clientHeight];
}
function drawSod(r) {
  const [c, W, H] = chartCtx($("sodChart"));
  const px = (x) => 8 + x * (W - 16), py = (y) => H - 18 - (y / 1.05) * (H - 30);
  c.strokeStyle = "#ff8a3c"; c.lineWidth = 1.5; c.beginPath();
  r.x.forEach((x, i) => (i ? c.lineTo(px(x), py(r.exact[i])) : c.moveTo(px(x), py(r.exact[i]))));
  c.stroke();
  c.fillStyle = "#7fb2ff";
  r.x.forEach((x, i) => { if (i % 4 === 0) c.fillRect(px(x) - 1, py(r.sim[i]) - 1, 2.2, 2.2); });
  c.fillStyle = "#8b939c";
  c.fillText(tx("Sod · densidad en t = 0,2"), 8, 12);
  c.fillText("x 0", 8, H - 4);
  c.fillText("1", W - 14, H - 4);
}
function drawBeta(M, r) {
  const [c, W, H] = chartCtx($("betaChart"));
  const mu = (Math.asin(1 / M) * 180) / Math.PI;
  const pts = [];
  for (let b = mu; b <= 90; b += 0.25) pts.push([obliqueTheta(M, b), b]);
  const tmax = Math.max(...pts.map((p) => p[0])) * 1.08;
  const px = (t) => 8 + (t / tmax) * (W - 16), py = (b) => H - 18 - ((b - mu) / (90 - mu)) * (H - 30);
  c.strokeStyle = "#ffffff55"; c.lineWidth = 1.2; c.beginPath();
  pts.forEach(([t, b], i) => (i ? c.lineTo(px(t), py(b)) : c.moveTo(px(t), py(b))));
  c.stroke();
  const dot = (t, b, color, ring) => { c.beginPath(); c.arc(px(t), py(b), ring ? 5 : 3, 0, Math.PI * 2); ring ? ((c.strokeStyle = color), (c.lineWidth = 1.5), c.stroke()) : ((c.fillStyle = color), c.fill()); };
  dot(r.theta, r.beta, "#ff8a3c", true);
  dot(r.theta, r.measured, "#7fb2ff", false);
  c.fillStyle = "#8b939c";
  c.fillText(tx(`θ-β-M a Mach ${fmt(M, 1)} · β según θ`), 8, 12);
  c.fillText("θ 0", 8, H - 4);
  c.fillText(`${fmt(tmax, 0)}°`, W - 24, H - 4);
}
async function runCheck() {
  if (checking) return;
  checking = true;
  const btn = $("checkRun");
  btn.disabled = true;
  $("checkOut").textContent = "Corriendo el tubo de Sod…";
  try {
    const sod = await checkSod(renderer);
    if (!sod) { $("checkOut").textContent = "Esta GPU no deja leer texturas de coma flotante: no se puede comparar."; return; }
    drawSod(sod);
    // a Mach del panel si el choque de 10° queda pegado; si no, a Mach 2
    const Mc = M >= 1.5 && M <= 6 ? M : 2;
    $("checkOut").textContent = `Corriendo el choque oblicuo a Mach ${fmt(Mc, 1)}…`;
    const ob = await checkOblique(renderer, { M: Mc, theta: 10 });
    drawBeta(Mc, ob);
    $("checkOut").innerHTML = `<b>Sod:</b> error medio de densidad ${fmt(sod.l1 * 100, 2)} % · choque en ${fmt(sod.shock / sod.x.length, 3)} (exacto ${fmt(sod.shockExact / sod.x.length, 3)}).<br><b>Choque oblicuo a Mach ${fmt(Mc, 1)}:</b> β medido ${fmt(ob.measured, 1)}° frente a ${fmt(ob.beta, 1)}° de la teoría; densidad × ${fmt(ob.rho2Measured, 3)} frente a × ${fmt(ob.rho2, 3)}.`;
  } finally {
    checking = false;
    btn.disabled = false;
  }
}

function setView(next) {
  if (next === "tunel" && !tunnel) {
    tunnel = createTunnel(renderer, TN);
  }
  view = next;
  document.querySelectorAll("[data-view]").forEach((b) => b.toggleAttribute("aria-pressed", b.dataset.view === view));
  $("tunnel").hidden = view !== "tunel";
  controls.enabled = view === "3d";
  if (view === "tunel") { buildMask(true); tunnelReadout(); }
}

if (supported(renderer)) {
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  document.querySelectorAll("[data-cut]").forEach((b) => b.addEventListener("click", () => {
    cut = b.dataset.cut;
    document.querySelectorAll("[data-cut]").forEach((x) => x.toggleAttribute("aria-pressed", x === b));
    buildMask(true);
  }));
  document.querySelectorAll("[data-field]").forEach((b) => b.addEventListener("click", () => {
    field = Number(b.dataset.field);
    document.querySelectorAll("[data-field]").forEach((x) => x.toggleAttribute("aria-pressed", x === b));
    tunnelReadout();
  }));
  // al cambiar α se cambia sólo la máscara: el flujo que ya había se adapta, como en un túnel de verdad
  $("alpha").addEventListener("input", (e) => { alpha = Number(e.target.value); $("alphaOut").textContent = `${alpha}°`; buildMask(false); });
  $("checkRun").addEventListener("click", runCheck);
} else document.querySelector(".views").hidden = true;
if (new URLSearchParams(location.search).has("prueba")) window.__tunel = { createTunnel, silhouette, checkSod, checkOblique, obliqueBeta, shockFit, renderer, THREE, model: () => models[current], box: () => box };

function drawTunnel() {
  // mientras corre la comprobación, el túnel se queda quieto para no repartir la GPU
  if (!checking) tunnel.step(tunnel.flow.mode === "ns" ? (small ? 3 : 6) : small ? 6 : 12);
  tunnel.macro();
  renderer.getDrawingBufferSize(drawSize);
  const aspect = tunnel.nx / tunnel.ny;
  const w = Math.min(drawSize.x, drawSize.y * aspect);
  const h = w / aspect;
  tunnel.render(field, [(drawSize.x - w) / 2, (drawSize.y - h) / 2, w, h]);
  if (++tick % 40 === 0) tunnelReadout();
}

// línea de corriente: el aire llega por delante (+x) y se va por detrás. Alrededor del cuerpo (un elipsoide con la
// forma de la caja del avión) se aparta y acelera; en supersónico, sólo dentro del cono de Mach.
function stepFlow(time) {
  if (!box) return;
  const L = box.max.x - box.min.x;
  const span = box.max.z - box.min.z;
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const x0 = box.max.x + L * 0.6;
  const x1 = box.min.x - L * 1.2;
  const R = Math.max(span, L * 0.5) * 0.75;
  const tanMu = M > 1 ? Math.tan(Math.asin(1 / M)) : 0;
  const speed = L * (0.25 + 0.35 * Math.min(M, 3));
  const dx = L * 0.025 * (1 + Math.min(M, 3) * 0.3);
  const tmp = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const [u, sy, sz] = seeds[i];
    const yr = cy + sy * R * 0.55;
    const zr = cz + sz * R;
    let x = x0 - (((u * (x0 - x1) + time * speed) % (x0 - x1)) + (x0 - x1)) % (x0 - x1);
    for (let k = 0; k < TRAIL; k++) {
      for (let e = 0; e < 2; e++) {
        const xi = x + (k + e) * dx;
        const behind = box.max.x - xi;
        const r = Math.hypot(yr - cy, zr - cz);
        // al cruzar la superficie del cono la desviación entra en una franja estrecha, no de golpe (las líneas que la
        // cruzaban cerca del avión saltaban de su recta a la desviada)
        const sk = M > 1 ? (behind > 0 ? smooth(-L * 0.05, L * 0.05, behind * tanMu - r) : 0) : 1;
        const shocked = sk > 0.5;
        let y = yr;
        let z = zr;
        let gain = 0;
        if (sk > 0 && profile) {
          // la sección del avión en esta x (con su vecina, para que no salte) y un margen para la capa de aire
          const f = ((xi - box.min.x) / L) * BINS - 0.5;
          const b0 = Math.floor(f);
          const t = f - b0;
          // fuera del avión se sigue con la sección del extremo y `near` la apaga poco a poco; con 0 la sección caía de golpe
          // en la cola y el morro (en el F-14, de los 7 m de semienvergadura del estabilizador a nada) y las líneas que
          // pasaban por ahí saltaban de lado: eran los zigzags blancos y naranjas
          const at = (arr, b) => arr[Math.min(BINS - 1, Math.max(0, b))];
          const near = smooth(-L * 0.25, 0, xi - box.min.x) * smooth(L * 0.15, 0, xi - box.max.x);
          const sy = (at(profile.hy, b0) * (1 - t) + at(profile.hy, b0 + 1) * t + L * 0.012) * near;
          const sz = (at(profile.hz, b0) * (1 - t) + at(profile.hz, b0 + 1) * t + L * 0.012) * near;
          if (sy > 1e-6 && sz > 1e-6) {
            const dy = yr - cy;
            const dz = zr - cz;
            const rho = Math.max(1e-3, Math.hypot(dy / sy, dz / sz));
            // como un cuerpo de Rankine: cada línea se aparta hasta quedar fuera de la sección, menos cuanto más lejos
            const grow = Math.sqrt(rho * rho + 1) / rho;
            y = yr + dy * (grow - 1) * sk;
            z = zr + dz * (grow - 1) * sk;
            gain = Math.min(1, (grow - 1) * 2.2) * sk;
          }
        }
        const o = ((i * TRAIL + k) * 2 + e) * 3;
        flowPos[o] = xi;
        flowPos[o + 1] = y;
        flowPos[o + 2] = z;
        const fade = (1 - k / TRAIL) * smooth(x1, x1 + L * 0.4, xi) * smooth(x0, x0 - L * 0.3, xi);
        if (M > 1) tmp.copy(shocked ? hot : cold).lerp(warm, shocked ? gain * 0.5 : 0);
        else tmp.copy(cold).lerp(gain > 0.35 ? warm : cold, Math.min(1, gain * 1.4));
        flowCol[o] = tmp.r * fade;
        flowCol[o + 1] = tmp.g * fade;
        flowCol[o + 2] = tmp.b * fade;
      }
    }
  }
  flowGeo.attributes.position.needsUpdate = true;
  flowGeo.attributes.color.needsUpdate = true;
}

// curva de finura y de resistencia con el Mach del avión elegido, y el punto actual
const chart = $("chart");
const ctx = chart.getContext("2d");
let curve = null;
function drawChart() {
  const c = AIRCRAFT[current];
  const N = 120;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const m = Math.max(c.maxM * 0.08, (c.maxM * i) / N);
    const s = state(c, m);
    return [m, Math.min(s.LD, 25), s.D];
  });
  curve = { pts, maxLD: Math.max(...pts.map((p) => p[1])) * 1.1, maxD: Math.max(...pts.map((p) => p[2])) * 1.1, maxM: c.maxM };
  marker();
}
function marker() {
  if (!curve) return;
  const dpr = Math.min(devicePixelRatio, 2);
  const W = chart.clientWidth;
  const H = chart.clientHeight;
  chart.width = W * dpr;
  chart.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const px = (m) => 8 + ((W - 16) * m) / curve.maxM;
  const plot = (k, max, color) => {
    ctx.beginPath();
    curve.pts.forEach(([m, ld, d], i) => { const v = k === 1 ? ld : d; const y = H - 18 - ((H - 30) * v) / max; i ? ctx.lineTo(px(m), y) : ctx.moveTo(px(m), y); });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };
  ctx.strokeStyle = "#ffffff14";
  ctx.beginPath();
  ctx.moveTo(8, H - 18);
  ctx.lineTo(W - 8, H - 18);
  ctx.stroke();
  if (curve.maxM > 1) { ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(px(1), 6); ctx.lineTo(px(1), H - 18); ctx.stroke(); ctx.setLineDash([]); }
  plot(1, curve.maxLD, "#7fb2ff");
  plot(2, curve.maxD, "#ff8a3c");
  ctx.fillStyle = "#e9ecef";
  ctx.beginPath();
  ctx.arc(px(M), H - 18, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "10px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "#8b939c";
  ctx.fillText("Mach 0", 8, H - 4);
  ctx.fillText(tx(fmt(curve.maxM, 1)), W - 30, H - 4);
  if (curve.maxM > 1) ctx.fillText("1", px(1) - 3, H - 4);
}

function resize() {
  const v = $("view");
  const w = v.clientWidth;
  const h = v.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  marker();
  if (view === "3d") renderer.render(scene, camera);
}
addEventListener("resize", resize);
visualViewport?.addEventListener("resize", resize);
document.querySelectorAll("[data-plane]").forEach((b) => b.addEventListener("click", () => show(b.dataset.plane)));
$("mach").addEventListener("input", (e) => setMach(e.target.value));

const clock = new THREE.Clock();
function frame() {
  if (view === "tunel") drawTunnel();
  else {
    const t = clock.getElapsedTime();
    stepFlow(t);
    if (glide) {
      // deslizamiento de la cámara al cambiar de avión (0,8 s, con entrada y salida suaves)
      const k = smooth(0, 1, (performance.now() - glide.t0) / 800);
      controls.target.lerpVectors(glide.from.target, glide.to.target, k);
      camera.position.lerpVectors(glide.from.pos, glide.to.pos, k);
      if (k >= 1) glide = null;
    }
    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
resize();
const start = new URLSearchParams(location.search).get("avion");
await show(AIRCRAFT[start] ? start : "sr71");
// ?vista=tunel abre directamente el túnel de viento (también ?mach=…)
const ask = new URLSearchParams(location.search);
if (ask.has("mach")) setMach(Math.min(Number($("mach").max), Math.max(Number($("mach").min), Number(ask.get("mach")))));
if (ask.get("vista") === "tunel" && supported(renderer)) setView("tunel");
frame();
