// Aspecto común de los visores: iluminación de estudio (sol, relleno frío y contraluz), posproceso con oclusión
// ambiental (GTAO) y resplandor (bloom) según la gama del dispositivo (en post.js), microdetalle procedural para los metales (que no
// tienen coordenadas de textura) y el brillo de cuerpo negro del metal caliente.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

// Botón «Mover»: con él puesto, arrastrar (botón izquierdo o un dedo) desplaza la vista en vez de girarla, y el botón
// derecho gira. Va antes de Volar en la barra de escritorio y en la hoja «Más» del celular.
export function panToggle(controls) {
  const host = document.getElementById("controls") ?? document.getElementById("sheet");
  if (!host || document.getElementById("pan")) return;
  const b = document.createElement("button");
  b.id = "pan";
  b.type = "button";
  b.textContent = "Mover";
  b.title = "Arrastrar mueve la vista en vez de girarla";
  b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => {
    const on = !b.hasAttribute("data-on");
    controls.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT = on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    controls.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    b.toggleAttribute("data-on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const fly = host.querySelector("#fly");
  host.insertBefore(b, fly ?? host.querySelector("a.mw54-lang"));
}

// Carga del modelo con el decodificador Draco servido por el propio sitio (sin esperar a otro dominio). Se llama al
// empezar, antes de montar la escena, para que la descarga corra en paralelo con todo lo demás.
export function loadModel(url, decoder) {
  const draco = new DRACOLoader().setDecoderPath(decoder).setDecoderConfig({ type: "wasm" });
  draco.preload();
  return new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
}

// Si el teléfono se queda sin memoria de vídeo, el navegador quita el contexto WebGL y el lienzo queda negro: se avisa
// y, cuando lo devuelve, se recarga la página.
export function guardContext(renderer) {
  const canvas = renderer.domElement;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    const note = document.createElement("div");
    note.id = "lost";
    note.textContent = "Recuperando el visor…";
    Object.assign(note.style, { position: "fixed", inset: "0", display: "grid", placeItems: "center", color: "#cfd6df", font: "14px system-ui", background: "#0d0f12", zIndex: "50" });
    document.body.appendChild(note);
  });
  canvas.addEventListener("webglcontextrestored", () => location.reload());
}

// Relleno frío desde el lado opuesto al sol y contraluz cálido que recorta la silueta contra el fondo oscuro.
// `size` es la escala del objeto en metros (1,5 para la maqueta, 20–30 para los aviones).
export function studioLights(scene, size) {
  const fill = new THREE.DirectionalLight(0xc8d8ff, 0.32);
  fill.position.set(-1.4, 0.8, -1.1).multiplyScalar(size * 2);
  const rim = new THREE.DirectionalLight(0xffe2c0, 0.9);
  rim.position.set(-0.6, 1.2, 1.6).multiplyScalar(size * 2);
  scene.add(fill, rim);
  return { fill, rim };
}

// Posproceso: alta gama con oclusión ambiental y resplandor, media sólo con resplandor, baja sin posproceso. El de las
// gamas alta y media vive en post.js y se descarga aparte; mientras llega, se dibuja la escena tal cual (con el mismo
// tono y espacio de color), así la primera imagen no lo espera. `aoRadius` en unidades de escena.
export function createComposer(renderer, scene, camera, profile, options = {}) {
  const plain = () => renderer.render(scene, camera);
  if (profile.tier === "baja") return { render: plain, setSize() {}, setPixelRatio() {}, ready: Promise.resolve(), target: null };
  let real = null, size = null, ratio = null;
  const ready = import("./post.js")
    .then(({ buildComposer }) => {
      real = buildComposer(renderer, scene, camera, profile, options);
      if (ratio) real.setPixelRatio(ratio);
      if (size) real.setSize(...size);
    })
    .catch(() => {});   // sin posproceso si el módulo no llega: la escena se sigue viendo
  return {
    render: () => (real ? real.render() : plain()),
    setSize(w, h) { size = [w, h]; real?.setSize(w, h); },
    setPixelRatio(r) { ratio = r; real?.setPixelRatio(r); },
    ready,                                   // se cumple cuando el posproceso está listo (o no llegó)
    get target() { return real?.target ?? null; },
  };
}

// Reflejos de una nave industrial real (Poly Haven, CC0). Se piden cuando el modelo ya bajó, para no quitarle ancho de
// banda en la primera visita; hasta entonces ilumina el estudio generado (RoomEnvironment). El celular y la gama baja
// reciben la copia de 256 × 128 (src/hdr-small.mjs), que pesa la cuarta parte y en reflejos borrosos casi no se distingue.
// El estudio se genera del mismo tamaño que el PMREM del HDR (un cuarto de su ancho): si no, al llegar el HDR cambian
// las constantes de los sombreadores y la GPU vuelve a compilar todos los materiales del modelo con la página ya abierta.
export const envSize = (profile) => (profile.kind === "celular" || profile.tier === "baja" ? 64 : 128);
export function hangarEnvironment(scene, pmrem, assets, profile, { room = 1, hangar = 1 } = {}, after) {
  const small = envSize(profile) === 64;
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: envSize(profile) }).texture;
  scene.environmentIntensity = room;
  after.then(() => new HDRLoader().load(`${assets}${small ? "hangar-256.hdr" : "hangar.hdr"}`, (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = hangar;
    hdr.dispose();
  }), () => {});
}

// Compila los sombreadores de la escena antes de mostrarla, en paralelo y sin bloquear la página donde el navegador
// lo permite (KHR_parallel_shader_compile); si no, el primer cuadro los compilaba uno tras otro con todo detenido.
// Se compilan para donde de verdad se dibuja la escena: el búfer del posproceso (sin tono ni sRGB) o, sin posproceso, el
// lienzo; un material dibujado en los dos sitios son dos programas distintos y la GPU compilaría todo dos veces.
// La revisión de errores de sombreador (que espera a cada uno) queda sólo para ?debug.
export async function compileScene(renderer, scene, camera, composer) {
  if (!new URLSearchParams(location.search).has("debug")) renderer.debug.checkShaderErrors = false;
  await composer.ready;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(composer.target);
  const done = renderer.compileAsync(scene, camera);   // crea los programas aquí mismo, con el destino de arriba
  renderer.setRenderTarget(before);
  try { await done; } catch {}
}

// Microdetalle para metales sin UV: ruido en coordenadas del objeto (en mm del modelo) que varía la rugosidad, deja
// marcas de mecanizado a lo largo del eje y altera apenas el relieve y el tono, para que el metal no parezca liso.
const NOISE = /* glsl */ `
  varying vec3 vObjPos;
  float lkH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float lkN(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(lkH(i), lkH(i + vec3(1,0,0)), f.x), mix(lkH(i + vec3(0,1,0)), lkH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(lkH(i + vec3(0,0,1)), lkH(i + vec3(1,0,1)), f.x), mix(lkH(i + vec3(0,1,1)), lkH(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float lkF(vec3 p){ return .5 * lkN(p) + .25 * lkN(p * 2.03) + .125 * lkN(p * 4.07) + .125 * lkN(p * 8.11); }
  float lkBrush(vec3 p){ return lkN(vec3(p.x * .01, p.y * .35, p.z * .35)); }
`;
export function enrichMetal(material, { scale = 1 } = {}) {
  if (material.userData.enriched) return;
  material.userData.enriched = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uLkScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vObjPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObjPos = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uLkScale;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 lkP = vObjPos * uLkScale;
        // el detalle fino se apaga antes de llegar al tamaño de un píxel: el relieve se deriva por bloques de 2 × 2 píxeles
        // y, en piezas pulidas y finas como los montantes del tren, centelleaba en mosaico
        float lkAA = clamp(1. - length(fwidth(lkP)) * 1.5, 0., 1.);
        float lkBig = lkF(lkP * .012);
        float lkFine = mix(.5, lkBrush(lkP), lkAA);
        diffuseColor.rgb *= .9 + .16 * lkBig + .05 * (lkFine - .5);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (.72 + .5 * lkBig) + .12 * (lkFine - .5), .04, 1.);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        float lkHgt = (.6 * lkBrush(lkP) + .4 * lkF(lkP * .06)) * lkAA;
        vec3 lkDx = dFdx(-vViewPosition), lkDy = dFdy(-vViewPosition);
        float lkHx = dFdx(lkHgt), lkHy = dFdy(lkHgt);
        vec3 lkR1 = cross(lkDy, normal), lkR2 = cross(normal, lkDx);
        float lkDet = dot(lkDx, lkR1);
        vec3 lkGrad = sign(lkDet) * (lkHx * lkR1 + lkHy * lkR2) * .12;
        normal = normalize(abs(lkDet) * normal - lkGrad);`);
  };
  material.needsUpdate = true;
}

// Color de cuerpo negro aproximado para el metal caliente: invisible por debajo de ~520 °C, rojo oscuro, naranja,
// amarillo. Devuelve la intensidad ya multiplicada en el color.
const glowColor = new THREE.Color();
export function blackbody(T) {
  const k = Math.min(1, Math.max(0, (T - 520) / 700));
  if (k <= 0) return glowColor.setRGB(0, 0, 0);
  glowColor.setRGB(1, 0.22 + 0.55 * k * k, 0.04 + 0.25 * k * k * k);
  return glowColor.multiplyScalar(0.25 * k * k * 3.2);
}

// ── despiece pieza por pieza: cada pieza sale por un camino libre (primero en horizontal y luego en vertical, o al
//    revés si su dato `path` es "v", o pasando por el punto `via`), sólo gira cuando ya está fuera, se asienta con un leve rebote al volver y, ya
//    separada, flota despacio ──
const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t) => { const c = 1.25; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const H = new THREE.Vector3();
const V = new THREE.Vector3();
export function organicPose(e, time, { up, float = 1, dir = 1 }) {
  const t = Math.min(1, Math.max(0, e.t));
  const k = dir < 0 ? 1 - back(1 - t) : eio(t);
  const L = e.offset.length();
  e.seed ??= { phase: Math.random() * 6.28, axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: (Math.random() - 0.5) * 0.8 };
  V.copy(up).multiplyScalar(e.offset.dot(up));
  H.copy(e.offset).sub(V);
  const [first, second] = e.data.path === "v" ? [V, H] : [H, V];
  e.obj.position.copy(e.home);
  // `via`: punto de paso (sale primero hasta él, por ejemplo hacia delante por la boca de la toma, y luego al destino)
  if (e.via) e.obj.position.addScaledVector(e.via, Math.min(1, k * 2)).addScaledVector(H.copy(e.offset).sub(e.via), Math.max(0, (k - 0.5) * 2));
  else if (first.length() < 0.05 * L || second.length() < 0.05 * L) e.obj.position.addScaledVector(e.offset, k);
  else e.obj.position.addScaledVector(first, k < 0.5 ? k * 2 : 1).addScaledVector(second, k > 0.5 ? (k - 0.5) * 2 : 0);
  const bob = float * Math.pow(t, 6) * L * 0.012 * Math.sin(time * 0.9 + e.seed.phase);
  e.obj.position.addScaledVector(up, bob);
  const tumble = e.seed.spin * Math.sin(Math.PI * t) * sm(0.5, 0.8, t) + Math.pow(t, 6) * 0.02 * Math.sin(time * 0.7 + e.seed.phase);
  e.obj.quaternion.copy(e.quat).multiply(new THREE.Quaternion().setFromAxisAngle(e.seed.axis, tumble));
}

// Orden de desarme: tren, cubiertas (góndolas, cabina, escotillas), el motor entero, el motor pieza a pieza según su
// turno `out` (carcasa primero, lo de atrás hacia atrás, lo de delante hacia delante, el eje al final) y el resto de la
// célula de fuera hacia dentro. El montaje es el mismo orden al revés.
export function disassemblyOrder(parts, { isGear, isLate, root, isEngine }) {
  const moving = parts.filter((e) => e.offset.length() > 1e-6);
  const byOrder = (a, b) => b.data.order - a.data.order;
  const gear = moving.filter((e) => isGear(e)).sort(byOrder);
  const late = moving.filter((e) => !isGear(e) && isLate(e) && !isEngine(e) && e !== root).sort(byOrder);
  const engine = moving.filter((e) => isEngine(e) && e !== root).sort((a, b) => (a.data.out ?? 100 - a.data.order) - (b.data.out ?? 100 - b.data.order));
  const rest = moving.filter((e) => !gear.includes(e) && !late.includes(e) && !engine.includes(e) && e !== root).sort(byOrder);
  return [...gear, ...late, ...(root && root.offset.length() > 1e-6 ? [root] : []), ...engine, ...rest];
}

// Pasos de una secuencia: uno detrás de otro, cada uno empieza cuando el anterior va por la mitad.
export function sequenceSteps(order, target, { speed = 1, label }) {
  const list = target ? order : order.slice().reverse();
  const maxL = Math.max(...list.map((e) => e.offset.length()), 1e-6);
  let at = 0;
  return list.map((e) => {
    const dur = (0.75 + 0.55 * (e.offset.length() / maxL)) / speed;
    const step = { e, at, dur, from: target ? 0 : 1, to: target, say: `${target ? "Desarmando" : "Montando"} · ${label(e)}` };
    at += dur * 0.55;
    return step;
  });
}
