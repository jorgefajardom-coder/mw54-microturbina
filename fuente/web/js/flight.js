// Simulador de vuelo de la maqueta: dinámica de 6 grados de libertad a escala real del modelo (≈ 7 kg, 1,34 m de
// envergadura), con el empuje de la MW54 del mismo modelo que el resto de la página. Ejes del cuerpo: x morro, y arriba,
// z ala derecha. Coeficientes aerodinámicos típicos de un entrenador de ala en flecha, ajustados a esta escala.
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { createTerrain } from "./terrain.js";

const RHO = 1.225;
const G0 = 9.81;
const AC = { m: 7.2, S: 0.34, b: 1.34, c: 0.28, I: new THREE.Vector3(0.28, 0.85, 0.62) };
const CL = { a: 4.6, z: 0.0, flap: 0.55, de: 0.35, stall: THREE.MathUtils.degToRad(15) };
const CD = { z: 0.028, k: 0.065, flap: 0.05, gear: 0.018 };
const CM = { z: 0.0, a: -0.9, q: -14, de: -1.15, flap: -0.06 };
const CR = { b: -0.08, p: -0.48, da: 0.2, r: 0.08 };
const CN = { b: 0.13, r: -0.18, dr: -0.09 };
const WHEELS = [
  { p: new THREE.Vector3(0.6, -0.18, 0), steer: true },
  { p: new THREE.Vector3(-0.04, -0.18, 0.238) },
  { p: new THREE.Vector3(-0.04, -0.18, -0.238) },
];
// puntos que no deben tocar nada: morro, cola, deriva y puntas de ala (las ruedas y la panza son los que apoyan).
// La cola son los bajos de las últimas secciones del fuselaje de blender/hawk.py (ST: x, alto, centro), medidos también
// en la malla en vuelo: la panza en x = −0,68 es lo primero que toca, a 9,75° de cabeceo. El punto que había antes,
// [−0,8, 0,05], quedaba 12 cm por encima de la piel y la cola visible entraba 7° en la pista sin que la física lo viera
const SKIN = [[0.78, -0.025, 0], [-0.796, -0.045, 0], [-0.68, -0.07, 0], [-0.54, -0.066, 0], [-0.72, 0.39, 0], [-0.12, 0.04, 0.67], [-0.12, 0.04, -0.67], [0.2, 0.19, 0]].map((p) => new THREE.Vector3(...p));
const BELLY = [[0.5, -0.07, 0], [-0.3, -0.13, 0], [-0.04, -0.045, 0.24], [-0.04, -0.045, -0.24]].map((p) => ({ p: new THREE.Vector3(...p) }));
// el Hawk 1:7: la célula por defecto. Los jets pasan la suya (jetAirframe) con sus datos y el aeródromo a su escala.
export const HAWK = { AC, CL, CD, CM, CR, CN, WHEELS, SKIN, BELLY, world: 1, size: 1, vref: 22, ground: 0.185, eye: [0.406, 0.1], tips: [new THREE.Vector3(-0.12, 0.04, 0.67), new THREE.Vector3(-0.12, 0.04, -0.67)] };

// Célula de un avión a escala real a partir de sus datos (los de Aerodinámica) y de su modelo 3D: ruedas, morro, cola,
// deriva y puntas de ala salen de la caja de cada pieza, no de números a mano. Coeficientes de un ala de ese
// alargamiento (pendiente de Helmbold, pérdida tardía en los deltas) y momentos de inercia de un caza de ese tamaño.
export function jetAirframe({ model, parts, S, m, AR, e, cd0, vref, eye, canopy = [], thrust, hud, world = 10, flapDeg, autoFlap = false }) {
  const b = Math.sqrt(AR * S);
  const c = S / b;
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert();
  // una caja nueva por pieza (si se reutiliza, todas las patas quedaban con las medidas de la última)
  const local = (o) => new THREE.Box3().setFromObject(o).applyMatrix4(inv);
  const all = local(model);
  const L = all.max.x - all.min.x;
  // ruedas: el punto más bajo de cada pata (las piezas cuyo nombre es de tren); la más adelantada gira
  const legs = parts.filter((e) => /tren|gear|rueda|wheel/i.test(e.data.part + " " + (e.data.label ?? "")))
    .map((e) => local(e.obj)).filter((bb) => isFinite(bb.min.y));
  let wheels = legs.map((bb) => ({ p: new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2) }));
  if (wheels.length < 3) {
    // sin piezas de tren con nombre: triciclo bajo la panza en proporciones de caza
    const y = all.min.y;
    wheels = [{ p: new THREE.Vector3(all.min.x + 0.78 * L, y, 0) }, { p: new THREE.Vector3(all.min.x + 0.38 * L, y, 0.12 * b) }, { p: new THREE.Vector3(all.min.x + 0.38 * L, y, -0.12 * b) }];
  }
  wheels.sort((a, bb) => bb.p.x - a.p.x);
  wheels[0].steer = true;
  // centro de gravedad: un poco por delante del tren principal (≈ 10 % del peso sobre la rueda de morro), como en un
  // avión real; el origen del modelo puede quedar detrás de las ruedas y el avión se sentaba de cola
  const mainX = wheels.slice(1).reduce((t, w) => t + w.p.x, 0) / (wheels.length - 1);
  const cg = new THREE.Vector3(mainX + 0.1 * (wheels[0].p.x - mainX), (all.min.y + all.max.y) / 2, 0);
  for (const w of wheels) w.p.sub(cg);
  const lowY = Math.min(...wheels.map((w) => w.p.y));
  const ground = -lowY + 0.02;
  // puntas de ala: los vértices más alejados del plano medio a cada lado
  const tipR = new THREE.Vector3(), tipL = new THREE.Vector3();
  let zr = -Infinity, zl = Infinity;
  const v = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const mtx = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i += 7) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mtx);
      if (v.z > zr) { zr = v.z; tipR.copy(v); }
      if (v.z < zl) { zl = v.z; tipL.copy(v); }
    }
  });
  // Ojos en la vista de cabina: la cúpula es opaca y se esconde en esa vista, así que los ojos van justo por encima de
  // lo que haya debajo de ella (el puesto, o el fuselaje en un avión sin piloto), nunca dentro de una pieza.
  const hidden = new Set();
  for (const c of canopy) c.traverse((o) => hidden.add(o));
  let under = -Infinity;
  model.traverse((o) => {
    if (!o.isMesh || hidden.has(o)) return;
    const pos = o.geometry.attributes.position;
    const mtx = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mtx);
      if (Math.abs(v.x - eye[0]) < 0.4 && Math.abs(v.z) < 0.35 && v.y > under) under = v.y;
    }
  });
  const eyeY = Math.max(eye[1], under + 0.15);
  // cola: el vértice que primero toca la pista al rotar sobre el tren principal, buscado en toda la malla visible menos
  // el tren. El punto estimado de la caja quedaba en el eje y por encima de las góndolas bajas: el F-14 rozaba la pista
  // con ellas a 8,3° y la física lo veía a 10°, el SR-72 a 7,5° y la física a 11,6°
  const gearObjs = new Set();
  for (const e of parts) if (/tren|gear|rueda|wheel/i.test(e.data.part + " " + (e.data.label ?? ""))) e.obj.traverse((o) => gearObjs.add(o));
  const pivotY = lowY + cg.y;
  let tail = null, tailA = Infinity;
  model.traverse((o) => {
    if (!o.isMesh || !o.visible || gearObjs.has(o)) return;
    const pos = o.geometry.attributes.position;
    const mtx = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mtx);
      if (v.x > mainX - 0.05 * L) continue;
      const a = Math.atan2(v.y - pivotY, mainX - v.x);
      if (a < tailA) { tailA = a; tail = v.clone(); }
    }
  });
  tipR.sub(cg);
  tipL.sub(cg);
  all.min.sub(cg);
  all.max.sub(cg);
  const skin = [
    new THREE.Vector3(all.max.x, (all.min.y + all.max.y) / 2 - 0.1 * (all.max.y - all.min.y), 0),
    new THREE.Vector3(all.min.x, lowY + 0.35 * (all.max.y - lowY), 0),
    new THREE.Vector3(all.min.x + 0.1 * L, all.max.y, 0),
    tipR.clone(), tipL.clone(),
  ];
  // a los dos lados (las góndolas van en pareja); `tail` para que el aviso diga cola y no punta de ala
  if (tail) for (const sz of [1, -1]) skin.push(Object.assign(new THREE.Vector3(tail.x, tail.y, sz * Math.abs(tail.z)).sub(cg), { tail: true }));
  const belly = [[0.75, 0], [0.3, 0], [0.45, 0.25], [0.45, -0.25]].map(([fx, fz]) => ({ p: new THREE.Vector3(all.min.x + fx * L, lowY + 0.15 * (all.max.y - lowY), fz * b * 0.5) }));
  const a = (2 * Math.PI * AR) / (2 + Math.sqrt(AR * AR + 4));
  const stall = THREE.MathUtils.degToRad(AR < 3 ? 24 : 16);
  // flaps automáticos (F-22): el piloto no tiene palanca; el mando de vuelo baja el borde de salida en despegue y
  // aterrizaje según la velocidad y la configuración, lo vuelve a neutro al acelerar y lo recoge al subir el tren
  // (manuales y descripciones públicas del sistema; ninguna fuente pública da los ángulos ni las velocidades exactas).
  // Valores conservadores de este modelo: la mitad del recorrido (20°) con el tren abajo hasta 2 veces la velocidad de
  // pérdida, que cubre la aproximación, y a neutro hacia 2,6 veces
  const VS = Math.sqrt((2 * m * 9.81) / (1.225 * S * (a * stall + 0.35 * 0.4)));
  // estabilizador: a la velocidad de rotación ha de levantar la rueda de morro con margen (2,5 veces el momento del
  // peso que carga, como el SR-71, el SR-72 y el Hawk). Con el mismo coeficiente para todos, la cuerda corta del F-14
  // (2,7 m con las alas abiertas) le dejaba un 40 % de lo necesario y no despegaba nunca, y el F-22 rotaba a duras penas;
  // los dos tienen estabilizadores enteros móviles muy grandes, que es lo que esto representa
  const nose = (wheels[0].p.x - wheels[1].p.x) * 0.1;
  const deMin = (2.5 * m * 9.81 * nose) / (0.5 * 1.225 * vref * vref * S * c * THREE.MathUtils.degToRad(16));
  const sched = (V, gearDown) => { const t = THREE.MathUtils.clamp((V - 2 * VS) / (0.6 * VS), 0, 1); return 0.5 * gearDown * (1 - t * t * (3 - 2 * t)); };
  return {
    AC: { m, S, b, c, I: new THREE.Vector3(m * (0.22 * b) ** 2, m * (0.32 * L) ** 2, m * (0.3 * L) ** 2) },
    CL: { a, z: 0.02, flap: 0.35, de: 0.3, stall },
    CD: { z: cd0, k: 1 / (Math.PI * e * AR), flap: 0.04, gear: 0.015 },
    CM: { z: 0, a: -0.55, q: -10, de: -Math.max(0.8, deMin), flap: -0.04 },
    CR: { b: -0.06, p: -0.4, da: 0.12, r: 0.06 },
    CN: { b: 0.1, r: -0.15, dr: -0.07 },
    WHEELS: wheels, SKIN: skin, BELLY: belly, world, size: L / 1.6, vref, ground, eye: [eye[0] - cg.x, eyeY - cg.y], canopy, tips: [tipR, tipL], thrust, hud, cg, flapDeg, autoFlap: autoFlap ? sched : null,
  };
}

export function createFlight({ scene, renderer, camera, model, op, motor, lite, setGear, setSurfaces, gearState, pad, airframe = HAWK, envSize = 128 }) {
  // datos de esta célula; con el Hawk son los de arriba y todo queda como estaba
  const { AC, CL, CD, CM, CR, CN, WHEELS, SKIN, BELLY } = airframe;
  const K = airframe.world, L = airframe.size, VREF = airframe.vref, VK = VREF / 22, MK = AC.m / 7.2;
  // cabeceo al que la cola toca la pista girando sobre el tren principal (el F-14 lo tiene en unos 12°)
  const mainX = Math.min(...WHEELS.map((w) => w.p.x)), wheelY = Math.min(...WHEELS.map((w) => w.p.y));
  let tailMax = THREE.MathUtils.degToRad(20);
  for (const c of SKIN) if (c.x < mainX - 0.05 * L) tailMax = Math.min(tailMax, Math.atan2(c.y - wheelY, mainX - c.x));
  const world = new THREE.Group();
  world.visible = false;
  scene.add(world);
  // ── terreno, pista y cielo ──
  // se construyen al despegar por primera vez (o cuando una prueba los pide), no al abrir la página: el taller no los
  // ve, y el terreno con su ruido y la textura de la pista retrasaban el primer cuadro
  let terrain = null;
  function buildWorld() {
    terrain = createTerrain({ lite, scale: K, vscale: K > 1 ? 3 : 1 });
    world.add(terrain.group);
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 4096;
    const g = cv.getContext("2d");
    g.fillStyle = "#2b2c2e";
    g.fillRect(0, 0, 256, 4096);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * 256, Math.random() * 4096, 2, 2); }
    g.fillStyle = "#e8e6e0";
    for (let y = 300; y < 3800; y += 160) g.fillRect(124, y, 8, 80);
    g.fillRect(8, 0, 6, 4096);
    g.fillRect(242, 0, 6, 4096);
    for (let k = 0; k < 8; k++) { g.fillRect(24 + k * 26, 60, 14, 160); g.fillRect(24 + k * 26, 3876, 14, 160); }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = lite ? 2 : 8;
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(14 * terrain.side * (K > 1 ? 1.3 : 1), 320 * K), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    runway.rotation.x = -Math.PI / 2;
    runway.rotation.z = Math.PI / 2;
    // casi a ras del suelo de la física (heightAt = 0 en toda la pista); el desplazamiento de profundidad la deja por
    // encima del terreno sin levantarla. A 3 cm, como estaba, las ruedas del Hawk (50 mm) se hundían casi enteras en ella
    runway.position.set(120 * K, 0.002, 0);
    runway.receiveShadow = true;
    world.add(runway);
    return terrain;
  }
  const ground = () => terrain ?? buildWorld();
  const sky = new Sky();
  sky.scale.setScalar(10000);
  const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(60), THREE.MathUtils.degToRad(160));
  Object.assign(sky.material.uniforms.sunPosition.value, sun);
  sky.material.uniforms.turbidity.value = 4;
  sky.material.uniforms.rayleigh.value = 1.4;
  // el cielo no cambia (sol fijo): se hornea una vez en un cubo y se usa de fondo, en vez de calcular la dispersión
  // atmosférica en cada píxel de cada cuadro
  const skyScene = new THREE.Scene();
  skyScene.add(sky);
  let skyCube = null;
  function bakeSky() {
    const rt = new THREE.WebGLCubeRenderTarget(lite ? 256 : 512, { type: THREE.HalfFloatType });
    new THREE.CubeCamera(1, 20000, rt).update(renderer, skyScene);
    return rt.texture;
  }
  let bgBefore = null;
  // los reflejos al aire libre salen del mismo cielo, no del hangar (con la luz del hangar los jets claros se veían
  // blancos y lavados); mismo tamaño que el entorno del hangar para que los materiales no se recompilen al despegar
  let skyEnv = null;
  let envBefore = null;
  let envIntensityBefore = 1;

  // ── viento visible: torbellinos de punta de ala (se ven cuando el ala carga) y vetas de aire que pasan junto al avión
  // a la velocidad relativa, más largas y opacas cuanto más rápido vuela ──
  const fx = new THREE.Group();
  world.add(fx);
  const TRAIL = 70;
  const TIPS = airframe.tips;
  const trails = TIPS.map(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(TRAIL * 4), 4));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    line.frustumCulled = false;
    fx.add(line);
    return { geo, n: 0 };
  });
  const STREAKS = lite ? 70 : 160;
  const streakGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(STREAKS * 6);
  const sCol = new Float32Array(STREAKS * 8);
  streakGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  streakGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 4));
  const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  streaks.frustumCulled = false;
  fx.add(streaks);
  const air = Array.from({ length: STREAKS }, () => ({ p: new THREE.Vector3(), seed: Math.random() }));
  // cada veta es un punto quieto en el aire (se mueve sólo con el viento) que se recoloca delante del avión al quedar atrás
  function seedAir(a, ahead) {
    const fwd = s.v.lengthSq() > 1 ? s.v.clone().normalize() : new THREE.Vector3(1, 0, 0).applyQuaternion(s.q);
    const side = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
    const up = fwd.clone().cross(side).normalize();
    const r = (0.5 + Math.random() * 2.2) * L;
    const th = Math.random() * Math.PI * 2;
    a.p.copy(s.p).addScaledVector(fwd, (ahead ? 6 + Math.random() * 10 : (Math.random() - 0.3) * 16) * L).addScaledVector(side, Math.cos(th) * r).addScaledVector(up, Math.sin(th) * r * 0.7);
  }
  function paintWind(dt, info) {
    const Vk = THREE.MathUtils.smoothstep(info.V, 6 * VK, 30 * VK);
    // torbellinos: con más ángulo de ataque (más carga) se condensan; en tierra no hay
    const load = info.onGround ? 0 : Vk * THREE.MathUtils.clamp(0.25 + info.alpha * 5, 0, 1);
    TIPS.forEach((tip, k) => {
      const t = trails[k];
      const pos = t.geo.attributes.position.array;
      const col = t.geo.attributes.color.array;
      pos.copyWithin(3, 0, (TRAIL - 1) * 3);
      col.copyWithin(4, 0, (TRAIL - 1) * 4);
      const w = tip.clone().applyQuaternion(s.q).add(s.p);
      pos.set([w.x, w.y, w.z], 0);
      col.set([1, 1, 1, load * 0.75], 0);
      t.n = Math.min(TRAIL, t.n + 1);
      for (let i = 0; i < TRAIL; i++) col[i * 4 + 3] *= i === 0 ? 1 : 0.985;
      for (let i = 0; i < TRAIL; i++) { const j = i * 3; pos[j] += wind.x * dt; pos[j + 1] += (wind.y - 0.15) * dt; pos[j + 2] += wind.z * dt; }
      if (t.n < TRAIL) for (let i = t.n; i < TRAIL; i++) { pos.copyWithin(i * 3, (t.n - 1) * 3, t.n * 3); col[i * 4 + 3] = 0; }
      t.geo.attributes.position.needsUpdate = t.geo.attributes.color.needsUpdate = true;
    });
    // vetas: largo = el camino que recorre el aire respecto al avión en ~1/20 s
    const rel = wind.clone().sub(s.v);
    const fwd = s.v.lengthSq() > 1 ? s.v.clone().normalize() : new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < STREAKS; i++) {
      const a = air[i];
      a.p.addScaledVector(wind, dt);
      const d = a.p.clone().sub(s.p);
      if (d.dot(fwd) < -10 * L || d.length() > 20 * L) seedAir(a, true);
      const near = 1 - THREE.MathUtils.smoothstep(a.p.distanceTo(s.p), 1.5 * L, 9 * L);
      const al = Vk * near * (0.25 + 0.35 * a.seed);
      const tail = a.p.clone().addScaledVector(rel, -0.05);
      sPos.set([a.p.x, a.p.y, a.p.z, tail.x, tail.y, tail.z], i * 6);
      sCol.set([0.9, 0.95, 1, al, 0.9, 0.95, 1, 0], i * 8);
    }
    streakGeo.attributes.position.needsUpdate = streakGeo.attributes.color.needsUpdate = true;
  }

  // ── viento real: brisa constante con ráfagas y turbulencia que crece al despegarse del suelo ──
  const wind = new THREE.Vector3();
  // brisa moderada casi de cara a la pista (las pistas se orientan al viento dominante): se nota en la manga sin
  // empujar el avión fuera del eje al rodar
  const BREEZE = new THREE.Vector3(-1.6, 0, 0.2);
  function stepWind(t, alt) {
    const gust = 0.6 + 0.4 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1.3);
    const turb = THREE.MathUtils.clamp(alt / 25, 0.1, 1) * 0.55;
    wind.copy(BREEZE).multiplyScalar(gust);
    wind.x += turb * (Math.sin(t * 1.7) + 0.5 * Math.sin(t * 4.3 + 2));
    wind.y += turb * 0.6 * (Math.sin(t * 2.1 + 0.7) + 0.5 * Math.sin(t * 5.9));
    wind.z += turb * (Math.sin(t * 1.3 + 4) + 0.5 * Math.sin(t * 3.7 + 1));
  }

  // ── estado ──
  const s = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), throttle: 0, roll: 0, pitch: 0, yaw: 0, flap: 0.5, brake: 0, gearUp: false, crashed: false, cam: "chase", t: 0, assist: true };
  const keys = new Set();
  const home = { pos: model.position.clone(), quat: model.quaternion.clone() };
  function reset() {
    // en la cabecera de la pista, con las ruedas en el suelo
    s.p.set(K > 1 ? (120 - 160 + 6) * K : 0, airframe.ground, 0);
    s.v.set(0, 0, 0);
    s.q.identity();
    s.w.set(0, 0, 0);
    s.throttle = 0;
    s.flap = 0.5;
    s.gearUp = false;
    s.onGround = true;
    s.hold = 0;
    s.bankHold = 0;
    s.trim = 0;
    // todo lo que lleva memoria de un intento a otro: mandos filtrados, trayectoria sostenida, peso en ruedas y el tren
    // ya abajo (si no, tras recoger el tren el avión reaparecía apoyado en la panza mientras las patas bajaban)
    s.pitch = s.roll = s.yaw = 0;
    s.brake = 0;
    s.pathHold = 0;
    s.wow = 1;
    s.crashed = false;
    s.crashWhy = "";
    gearState.target = 0;
    gearState.t = 0;
    for (const t of trails) t.n = 0;
    for (const a of air) seedAir(a, false);
  }
  const act = {
    // el tren sólo se recoge en el aire, con margen sobre la pista a la escala de cada avión
    gear() { if (!s.onGround && s.p.y > airframe.ground + 1.3 * Math.max(1, K * 0.4)) { s.gearUp = !s.gearUp; gearState.target = s.gearUp ? 1 : 0; } },
    flap() { if (!airframe.autoFlap) s.flap = s.flap > 0.6 ? 0 : s.flap + 0.5; },
    cam() { s.cam = s.cam === "chase" ? "cockpit" : "chase"; },
    reset,
    engine() { motor.on = !motor.on; },
    assist() { s.assist = !s.assist; },
  };
  const onKey = (down) => (e) => {
    const k = e.key.toLowerCase();
    if (down && !e.repeat) {
      if (k === "g") act.gear();
      if (k === "f") act.flap();
      if (k === "c") act.cam();
      if (k === "r") act.reset();
      if (k === "e") act.engine();
      if (k === "t") act.assist();
    }
    if (["w", "s", "a", "d", "q", "e", "shift", "control", "b", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
    down ? keys.add(k) : keys.delete(k);
  };
  const kd = onKey(true);
  const ku = onKey(false);

  // teclado, palancas táctiles y mando de juego llegan sumados por la capa de mandos común (controls.js)
  let analog = null;
  const isTouch = () => !!pad?.touch;

  const tmp = new THREE.Vector3();
  function crash(why) {
    if (s.crashed) return;
    s.crashed = true;
    s.crashWhy = why;
    s.v.set(0, 0, 0);
    s.w.set(0, 0, 0);
  }
  const vb = new THREE.Vector3();
  function step(dt) {
    if (s.crashed) return info;
    // mandos con su recorrido real y algo de inercia
    const want = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    const ax = analog;
    s.pitch += (clamp1(want("s", "w") + (ax?.pitch ?? 0)) - s.pitch) * Math.min(1, dt * 6);
    s.roll += (clamp1(want("d", "a") + (ax?.roll ?? 0)) - s.roll) * Math.min(1, dt * 7);
    // en tierra el giróscopo también va en la rueda de morro y el timón (como en los reactores de radiocontrol): con el
    // pedal suelto sostiene el rumbo que llevaba, así el viento cruzado no lo saca de la pista
    let yawIn = clamp1(want("z", "x") + (ax?.yaw ?? 0));
    const fwdNow = new THREE.Vector3(1, 0, 0).applyQuaternion(s.q);
    const psi = Math.atan2(fwdNow.z, fwdNow.x);
    // sólo rodando (menos de 25 m/s) y con fuerza que baja con la velocidad: cerca de la rotación el timón ya muerde
    // fuerte y un golpe a fondo, con el diedro, tumbaba el avión al despegar
    const vGround = s.v.length();
    if (!s.onGround || Math.abs(yawIn) > 0.02 || vGround < 1 || vGround > 25 * VK) s.hold = psi;
    else if (s.assist) {
      const lim = THREE.MathUtils.clamp((10 * VK) / vGround, 0.4, 1);
      yawIn = THREE.MathUtils.clamp(Math.atan2(Math.sin(psi - s.hold), Math.cos(psi - s.hold)) * 6 + s.w.y * 0.4, -lim, lim);
    }
    s.yaw += (yawIn - s.yaw) * Math.min(1, dt * 5);
    if (keys.has("shift") || keys.has("arrowup")) s.throttle = Math.min(1, s.throttle + dt * 0.5);
    if (keys.has("control") || keys.has("arrowdown")) s.throttle = Math.max(0, s.throttle - dt * 0.5);
    if (ax?.throttle != null) s.throttle = ax.throttle;
    if (ax?.throttleRate) s.throttle = Math.min(1, Math.max(0, s.throttle + ax.throttleRate * dt * 0.6));
    s.brake = keys.has("b") || keys.has(" ") ? 1 : 0;
    motor.target = s.throttle;

    const R = new THREE.Matrix4().makeRotationFromQuaternion(s.q);
    const Rt = R.clone().transpose();
    s.t += dt;
    stepWind(s.t, s.p.y);
    vb.copy(s.v).sub(wind).applyMatrix4(Rt);
    const V = Math.max(0.01, vb.length());
    const alpha = Math.atan2(-vb.y, vb.x);
    const beta = Math.asin(THREE.MathUtils.clamp(vb.z / V, -1, 1));
    // densidad con la altura (atmósfera estándar hasta la tropopausa): a 10 km el aire pesa un tercio
    const rho = RHO * Math.pow(Math.max(0.05, 1 - 2.2558e-5 * Math.max(0, s.p.y)), 4.2559);
    const qbar = 0.5 * rho * V * V;
    const thrust = airframe.thrust ? airframe.thrust({ V, h: s.p.y, rho }) : motor.on ? op(motor.f).thrust * motor.spin : 0;
    // tirar (S) sube el morro: borde de salida del estabilizador hacia arriba, deflexión negativa
    // doble régimen automático con el giróscopo puesto (como en los reactores de radiocontrol): el recorrido baja con la
    // presión dinámica, así la palanca a fondo da el mismo giro firme a 90 que a 200 km/h; con las teclas (todo o nada)
    // los recorridos completos a 140 km/h daban más de 250°/s y el piloto entraba en oscilación
    const rate = s.assist ? THREE.MathUtils.clamp((VREF / Math.max(V, 1)) ** 2, 0.22, 1) : 1;
    // con el giróscopo, el ritmo de cabeceo tiene tope (5°/s rodando, 15°/s en el aire): al acercarse a él el
    // estabilizador vuelve hacia neutro y si se pasa contrarresta un poco, nunca más allá del recorrido de la palanca.
    // Con las teclas (todo o nada) el Hawk subía a 41° en un segundo y luego cabeceaba; los toques finos no se tocan
    let pitchIn = s.pitch;
    if (s.assist && Math.abs(s.pitch) >= 0.05) {
      const want = THREE.MathUtils.degToRad(s.onGround ? 5 : 15);
      pitchIn = s.pitch * THREE.MathUtils.clamp(2 - (s.w.z * Math.sign(s.pitch)) / want, -0.5, 1);
      // cerca de la pista no deja tirar más allá de 1° antes del cabeceo que arrastra la cola (empieza a ceder 2,5° antes,
      // así la enderezada, que se hace a 3° de ese límite, no se recorta)
      const theta = Math.asin(THREE.MathUtils.clamp(new THREE.Vector3(1, 0, 0).applyQuaternion(s.q).y, -1, 1));
      if (s.pitch > 0 && s.p.y - airframe.ground < 0.15 * L * 1.6) pitchIn = Math.min(pitchIn, s.pitch * THREE.MathUtils.clamp((tailMax - THREE.MathUtils.degToRad(1) - theta) / THREE.MathUtils.degToRad(1.5), -0.5, 1));
    }
    const de = -pitchIn * THREE.MathUtils.degToRad(16) * rate;
    const da = s.roll * THREE.MathUtils.degToRad(20) * rate;
    const dr = -s.yaw * THREE.MathUtils.degToRad(22) * Math.max(rate, 0.45);
    const gearDown = 1 - gearState.t;
    // los actuadores tardan un par de segundos en llevar la superficie a lo que pide el mando de vuelo
    if (airframe.autoFlap) s.flap += (airframe.autoFlap(V, gearDown) - s.flap) * Math.min(1, dt * 0.8);
    const flap = s.flap * 0.8;
    // sustentación con pérdida: por encima de ~15° de ataque cae hacia una placa plana
    let cl = CL.z + CL.a * alpha + CL.flap * flap - CL.de * de * 0.1;
    if (Math.abs(alpha) > CL.stall) cl = Math.sign(alpha) * (CL.a * CL.stall) * Math.max(0.35, 1 - (Math.abs(alpha) - CL.stall) * 3) + CL.flap * flap * 0.5;
    const cd = CD.z + CD.k * cl * cl + CD.flap * flap + CD.gear * gearDown + 0.4 * Math.max(0, Math.abs(alpha) - CL.stall);
    const F = new THREE.Vector3();
    if (V > 0.5) {
      const vdir = vb.clone().normalize();
      const liftDir = new THREE.Vector3(0, 0, 1).cross(vdir).normalize();
      F.addScaledVector(liftDir, qbar * AC.S * cl);
      F.addScaledVector(vdir, -qbar * AC.S * cd);
      F.z += -qbar * AC.S * 0.6 * beta;
    }
    F.x += thrust;
    const p = (s.w.x * AC.b) / (2 * V);
    const r = (s.w.y * AC.b) / (2 * V);
    const qd = (s.w.z * AC.c) / (2 * V);
    // trim automático: el estabilizador sostiene el ángulo de ataque del vuelo nivelado a esta velocidad (y quita el
    // momento de los flaps), como lo ajusta un piloto o un mando por computadora; sin él el avión bajaba solo
    const clTrim = (AC.m * G0) / Math.max(1, qbar * AC.S) - CL.flap * flap;
    s.trim += ((-CM.a * THREE.MathUtils.clamp(clTrim / CL.a, 0, CL.stall * 0.7) - CM.flap * flap) - s.trim) * Math.min(1, dt * 0.8);
    // el trim entra a medida que el ala toma el peso que cargaban las ruedas (transferencia sin salto). Antes se
    // encendía entero en el paso en que la última rueda dejaba el suelo: en el Hawk, a 22 m/s, un tercio del recorrido
    // del estabilizador de golpe hacia morro arriba, justo al rotar, y se apagaba y encendía si la rueda rebotaba
    const trim = s.trim * (1 - THREE.MathUtils.clamp(s.wow ?? 1, 0, 1));
    const M = new THREE.Vector3(
      qbar * AC.S * AC.b * (CR.b * beta + CR.p * p + CR.da * da + CR.r * r),
      qbar * AC.S * AC.b * (CN.b * -beta + CN.r * r + CN.dr * dr),
      qbar * AC.S * AC.c * (CM.z + CM.a * alpha + CM.q * qd + CM.de * de + CM.flap * flap + trim),
    );
    // giroscopio estabilizador (como los que llevan los reactores de radiocontrol): con la palanca suelta nivela las
    // alas y sostiene la trayectoria; con palanca, sólo amortigua
    if (s.assist && V > 8 * VK) {
      const right = new THREE.Vector3(0, 0, 1).applyQuaternion(s.q);
      const bank = Math.asin(THREE.MathUtils.clamp(-right.y, -1, 1));
      const gamma = Math.asin(THREE.MathUtils.clamp(s.v.y / V, -1, 1));
      const kq = qbar * AC.S;
      // al soltar el alabeo se queda el ladeo que se le dio (hasta 60°): se vira con un toque y se sale con otro; por
      // debajo de 12° se nivela. Antes nivelaba siempre y para virar había que mantener la palanca, y el ladeo crecía
      // sin parar hasta la espiral
      const rolling = Math.abs(s.roll) >= 0.05;
      if (rolling) s.bankHold = bank;
      const hold = Math.abs(s.bankHold ?? 0) < THREE.MathUtils.degToRad(12) ? 0 : THREE.MathUtils.clamp(s.bankHold, -0.79, 0.79);
      // control de velocidad de alabeo: pide un giro suave hacia el ladeo elegido (0,8 rad/s por radián) y lo ajusta
      // con la inercia de cada avión, igual de amortiguado en el Hawk de 7 kg que en el SR-71 de 50 t (con un momento
      // proporcional a la presión dinámica el Hawk, de inercia mínima, oscilaba hasta perder el control)
      if (rolling) M.x += kq * AC.b * -0.2 * p;
      else M.x += AC.I.x * 6 * (0.8 * (hold - bank) - s.w.x);
      // con la palanca de cabeceo suelta sostiene la trayectoria (también en viraje: tira sólo lo que haga falta para no
      // caer; un tirón fijo de viraje sobraba y al nivelar el avión trepaba hasta la pérdida)
      // el ángulo de ataque extra que pide el viraje (factor de carga 1/cos del ladeo) se compensa de antemano, como un
      // mando por computadora: tira justo lo necesario para no perder altura, ni más ni menos
      // CL del vuelo nivelado = m·g / (q·S); kq ya lleva la S (antes se dividía otra vez por S: ×2,9 en el Hawk y casi
      // nada en los reactores de 50 m²)
      const clLevel = (AC.m * G0) / Math.max(1, kq);
      const dAlpha = (clLevel * (1 / Math.max(0.45, Math.cos(bank)) - 1)) / CL.a;
      // al soltar sostiene la subida que llevaba (hasta 15°; si bajaba, nivela como siempre, que es lo que hace la
      // enderezada), con un control de ritmo de cabeceo que usa la inercia de cada avión. Antes nivelaba siempre con un
      // amortiguamiento que crece con la cuerda al cuadrado: el F-14 pasaba de 31° a -17° al soltar la palanca al despegar
      const pitching = Math.abs(s.pitch) >= 0.05;
      if (pitching || s.onGround) s.pathHold = THREE.MathUtils.clamp(gamma, 0, 0.26);
      if (pitching) M.z += kq * AC.c * -3 * qd;
      // (los dos términos: el aerodinámico manda en el Hawk, de inercia mínima, y el de inercia en los reactores)
      else M.z += kq * AC.c * (-0.6 * (gamma - (s.pathHold ?? 0)) - 3 * qd - CM.a * dAlpha) + AC.I.z * 4 * (0.8 * ((s.pathHold ?? 0) - gamma) - s.w.z);
      // amortiguador de guiñada y coordinación de viraje: lleva el derrape a cero y frena la guiñada que no pide el viraje
      // protección de ángulo de ataque: cerca de la pérdida el avión baja el morro solo (no entra en barrena por lento)
      M.z += kq * AC.c * -2.5 * Math.max(0, alpha - 0.8 * CL.stall);
      // (guiñada positiva = morro a la izquierda: el viraje a la derecha pide guiñada negativa)
      const rTurn = (-(G0 * Math.tan(THREE.MathUtils.clamp(bank, -1.2, 1.2))) / V) * Math.cos(bank) * AC.b / (2 * V);
      // amortiguador de guiñada de verdad: sin él la guiñada del Hawk (ligerísimo) oscilaba cada 0,3 s y crecía
      M.y += kq * AC.b * (-0.03 * beta - 0.5 * (r - rTurn));
    }
    // gravedad y suelo, en ejes de mundo
    const Fw = F.clone().applyMatrix4(R);
    Fw.y -= AC.m * G0;
    const Mw = new THREE.Vector3();
    let onGround = false;
    let load = 0;
    const contacts = gearState.t < 0.05 ? WHEELS : BELLY;
    for (const c of contacts) {
      const rp = c.p.clone().applyQuaternion(s.q);
      const pw = rp.clone().add(s.p);
      const pen = ground().heightAt(pw.x, pw.z) - pw.y;
      if (pen <= 0) continue;
      // meterse 30 cm en el suelo sólo pasa chocando contra una ladera o un árbol de frente
      if (pen > 0.3 * L) crash("contra el terreno");
      onGround = true;
      const vel = s.v.clone().add(new THREE.Vector3().copy(s.w).applyQuaternion(s.q).cross(rp));
      // amortiguador de cada pata: rigidez y amortiguación proporcionales a la masa (misma frecuencia en todos)
      const n = Math.max(0, 1250 * MK * 7.2 * pen / L - 36 * MK * 7.2 * vel.y);
      load += n;
      const fc = new THREE.Vector3(0, n, 0);
      // rozamiento: rodadura y freno en las ruedas, arrastre en la panza
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(s.q).setY(0).normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(fwd);
      const mu = contacts === BELLY ? 0.5 : 0.02 + 0.5 * s.brake;
      // tope estable: ninguna fuerza de rozamiento puede más de lo que frena el deslizamiento en un solo paso de cálculo
      // (con 50 t y las ruedas 3 m bajo el centro de gravedad, sin tope la integración oscilaba y el avión volcaba)
      const mWheel = AC.m / contacts.length;
      const vf = vel.dot(fwd);
      fc.addScaledVector(fwd, -Math.sign(vf) * Math.min(Math.abs(vf) * 40 * MK, mu * n, (0.5 * mWheel * Math.abs(vf)) / dt));
      // rueda de morro en el mismo sentido que el timón (Z a la izquierda, X a la derecha); antes giraba al revés y en
      // tierra el asistente de rumbo agrandaba el desvío hasta el trompo
      const steerV = c.steer ? vel.dot(side) + fwd.dot(vel) * dr * 0.8 : vel.dot(side);
      // el neumático no se deja arrastrar de lado: rigidez lateral de 400 N·s/m hasta el límite de adherencia (con 60 el
      // viento cruzado sobre la deriva hacía girar el avión parado hasta dar un trompo)
      const sideCap = Math.min(0.9 * n, (0.5 * mWheel * Math.abs(steerV)) / dt + (c.steer ? Math.abs(fwd.dot(vel) * dr) * 400 * MK : 0));
      fc.addScaledVector(side, -THREE.MathUtils.clamp(steerV * 400 * MK, -sideCap, sideCap));
      Fw.add(fc);
      Mw.add(rp.clone().cross(fc));
      if (contacts === BELLY && -vel.y > 2.5) crash("aterrizaje de panza demasiado fuerte");
      if (contacts === WHEELS && -vel.y > 4) crash("aterrizaje demasiado fuerte, se rompió el tren");
    }
    s.v.addScaledVector(Fw, dt / AC.m);
    s.p.addScaledVector(s.v, dt);
    // dinámica angular en ejes del cuerpo
    const Mb = M.add(Mw.applyMatrix4(Rt));
    const Iw = new THREE.Vector3(AC.I.x * s.w.x, AC.I.y * s.w.y, AC.I.z * s.w.z);
    const gyro = s.w.clone().cross(Iw);
    s.w.x += ((Mb.x - gyro.x) / AC.I.x) * dt;
    s.w.y += ((Mb.y - gyro.y) / AC.I.y) * dt;
    s.w.z += ((Mb.z - gyro.z) / AC.I.z) * dt;
    // 0,995 por subpaso de 1/480 s, expresado por segundo para que no cambie con la frecuencia de integración
    if (onGround) s.w.multiplyScalar(Math.pow(0.995, dt * 480));
    // la velocidad angular va en ejes del avión, así que se compone por la derecha (q·ω); compuesta por la izquierda
    // se aplicaba en ejes de mundo y en viraje el cabeceo se volvía guiñada y el avión entraba en barrena
    const dq = s.q.clone().multiply(new THREE.Quaternion(s.w.x * dt * 0.5, s.w.y * dt * 0.5, s.w.z * dt * 0.5, 0));
    s.q.x += dq.x; s.q.y += dq.y; s.q.z += dq.z; s.q.w += dq.w;
    s.q.normalize();
    // colisiones (con la posición y la actitud ya integradas, del mismo instante): cada punto del fuselaje y las alas contra el terreno y contra árboles, hangares y el mástil
    for (const c of SKIN) {
      const pw = tmp.copy(c).applyQuaternion(s.q).add(s.p);
      const what = ground().hit(pw);
      if (what) { crash(`choque contra ${what}`); break; }
      if (ground().heightAt(pw.x, pw.z) - pw.y > 0.03 * L) { crash(c.tail ? "la cola contra el suelo" : c.z ? "una punta de ala tocó el suelo" : c.x > 0 ? "el morro contra el suelo" : "la cola contra el suelo"); break; }
    }
    if (s.crashed) return { V, alpha, onGround, thrust };
    setSurfaces({ roll: s.roll, pitch: s.pitch, yaw: s.yaw, flap: s.flap });
    s.onGround = onGround;
    // fracción del peso sobre las ruedas, filtrada (los amortiguadores rebotan): la usa el trim del paso siguiente
    s.wow = (s.wow ?? 1) + (load / (AC.m * G0) - (s.wow ?? 1)) * Math.min(1, dt * 8);
    return { V, alpha, onGround, thrust };
  }

  let info = { V: 0, alpha: 0, onGround: true, thrust: 0 };
  // banco de pruebas: un piloto automático mueve las palancas (los mismos ejes que las táctiles) y la física avanza
  // más rápido que el tiempo real; mientras tanto el bucle de dibujo sólo coloca el avión y la cámara
  let testing = false;
  function simulate(dt, input) {
    testing = true;
    analog = input;
    for (let i = 0; i < 8 && !s.crashed; i++) info = step(dt / 8);
    return info;
  }
  const camPos = new THREE.Vector3(-3.4 * L, 0.9 * L, 0);
  let acc = 0;
  function update(dt) {
    if (s.crashed) { $hud(`<b>Accidente</b> · ${s.crashWhy}<br>${isTouch() ? "Reinicio" : "R"} para volver a la pista`); return; }
    if (!testing) {
      analog = pad?.read() ?? null;
      // paso fijo de 1/480 s con acumulador: la física no depende de los FPS y no se descarta tiempo si el dibujo va lento
      acc = Math.min(acc + dt, 0.25);
      const n = Math.floor(acc * 480);
      acc -= n / 480;
      for (let i = 0; i < n && !s.crashed; i++) info = step(1 / 480);
    }
    paintWind(dt, info);
    ground().setWind(wind, dt);
    // el modelo se coloca por su origen; la física va en el centro de gravedad
    model.position.copy(s.p);
    if (airframe.cg) model.position.sub(tmp.copy(airframe.cg).applyQuaternion(s.q));
    model.quaternion.copy(s.q);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(s.q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(s.q);
    if (s.cam === "chase") {
      const back = (camera.aspect < 1 ? 2.6 : 3.4) * L;
      // el retardo se aplica a la posición relativa al avión, no a la absoluta: a 150 km/h la cámara no se queda atrás
      const want = fwd.clone().multiplyScalar(-back).add(new THREE.Vector3(0, back * 0.27, 0));
      camPos.lerp(want, Math.min(1, dt * 3));
      camera.position.copy(s.p).add(camPos);
      camera.up.set(0, 1, 0);
      // se mira un poco por debajo del avión: así queda en la mitad de arriba de la pantalla, por encima de los mandos
      // (palancas y consolas en el celular, barra de botones en el escritorio)
      camera.lookAt(s.p.clone().addScaledVector(fwd, 2 * L).add(new THREE.Vector3(0, (isTouch() ? -0.8 : -0.5) * L, 0)));
    } else {
      // ojos del piloto delantero: sobre el asiento, a la altura del cabezal, mirando por encima del HUD
      camera.position.copy(s.p).addScaledVector(fwd, airframe.eye[0]).addScaledVector(up, airframe.eye[1]);
      camera.up.copy(up);
      camera.lookAt(camera.position.clone().addScaledVector(fwd, 10 * L).addScaledVector(up, -1.7 * L));
    }
    const fovWant = s.cam === "chase" ? null : 70;
    if (fovWant && camera.fov !== fovWant) { camera.fov = fovWant; camera.updateProjectionMatrix(); }
    if (!fovWant && s.cam !== update.cam) fit();
    if (s.cam !== update.cam) showCanopy(s.cam !== "cockpit");
    update.cam = s.cam;
    const o = airframe.hud ? null : op(motor.f);
    const alt = Math.max(0, s.p.y - ground().heightAt(s.p.x, s.p.z));
    const kmh = info.V * 3.6;
    const vs = s.v.y;
    const stall = info.alpha > CL.stall;
    // pantalla estrecha: tres líneas cortas con lo que se mira volando; los estados de tren, flaps y giro ya los
    // muestran encendidos sus botones
    if (innerWidth < 560) {
      $hud(
        `<b>${kmh.toFixed(0)}</b> km/h · <b>${alt.toFixed(0)}</b> m · ${vs >= 0 ? "+" : ""}${vs.toFixed(1)} m/s<br>` +
        (airframe.hud ? airframe.hud(info, s, true) : motor.on ? `<b>${Math.round((o.n * motor.spin) / 1000)}k</b> rpm · ${info.thrust.toFixed(0)} N · gas ${(s.throttle * 100).toFixed(0)} %` : "MW54 apagada · Motor para arrancar") +
        (stall ? "<br><b>PÉRDIDA</b> · baja el morro" : s.brake ? "<br>frenos" : ""),
      );
      return;
    }
    $hud(
      `<b>${kmh.toFixed(0)}</b> km/h · <b>${alt.toFixed(1)}</b> m · ${vs >= 0 ? "+" : ""}${vs.toFixed(1)} m/s · α ${THREE.MathUtils.radToDeg(info.alpha).toFixed(0)}°<br>` +
      (airframe.hud ? airframe.hud(info, s, false) : `MW54 ${motor.on ? `<b>${Math.round(o.n * motor.spin).toLocaleString("es-ES")}</b> rpm · ${info.thrust.toFixed(0)} N · EGT ${Math.round(15 + (o.egt - 15) * motor.heat)} °C` : `apagada (${isTouch() ? "Motor" : "E"} para arrancar)`} · gas ${(s.throttle * 100).toFixed(0)} %`) + "<br>" +
      `Viento ${wind.length().toFixed(1)} m/s · Tren ${gearState.t < 0.05 ? "abajo" : gearState.t > 0.95 ? "arriba" : "en tránsito"} · flaps ${airframe.autoFlap ? "auto " : ""}${(s.flap * (airframe.flapDeg ?? 40)).toFixed(0)}° · giróscopo ${s.assist ? "sí" : "no"}${s.brake ? " · frenos" : ""}${stall ? " · <b>PÉRDIDA</b>" : ""}`,
    );
  }
  // la cúpula de los jets es opaca y su puesto una caja de relleno: desde dentro taparían la vista
  function showCanopy(on) { for (const c of airframe.canopy ?? []) c.visible = on; }
  let lastHud = "";
  function $hud(html) { if (html !== lastHud) { lastHud = html; document.getElementById("hud").innerHTML = html; } }
  // campo de visión horizontal fijo (~56°): en un teléfono vertical el avión no se sale por los lados
  function fit() {
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(28)) / camera.aspect)), 40, 66);
    camera.updateProjectionMatrix();
  }

  // el aeródromo con su cielo, compartido con la exhibición; fx son los efectos de viento del avión pilotado
  function showWorld(on, withFx = on) {
    if (on) ground();
    if (on && !world.visible) {
      skyCube ??= bakeSky();
      skyEnv ??= new THREE.PMREMGenerator(renderer).fromScene(skyScene, 0, 1, 20000, { size: envSize }).texture;
      bgBefore = scene.background; scene.background = skyCube;
      envBefore = scene.environment; envIntensityBefore = scene.environmentIntensity;
      scene.environment = skyEnv; scene.environmentIntensity = 0.55;
    }
    if (!on && world.visible) { scene.background = bgBefore; scene.environment = envBefore; scene.environmentIntensity = envIntensityBefore; }
    world.visible = on;
    fx.visible = withFx;
    const fk = Math.sqrt(K);
    scene.fog = on ? new THREE.Fog(0xa9bfd4, 900 * fk, (lite ? 4500 : 6500) * fk) : null;
    camera.up.set(0, 1, 0);
    camera.near = on ? 0.004 * L : 0.01;
    camera.far = on ? 12000 * K : 50;
    if (on) fit();
    else { camera.fov = 32; camera.updateProjectionMatrix(); }
  }

  // precalentado: al entrar en vuelo la niebla, el entorno del cielo y los materiales nuevos cambian el programa de
  // sombreado de todo lo que hay en la escena, y el primer cuadro tardaba 1,5 s (F-22) y 2,7 s (Hawk) compilándolos.
  // Con el visor ya quieto se construye el aeródromo, se pone la escena como en vuelo, se compila todo y se deja como
  // estaba en el mismo paso síncrono (no se llega a dibujar ningún cuadro así); al pulsar Volar los programas ya están
  let warmed = false;
  // `target`: el destino donde dibuja el visor (el del posproceso), que entra en la clave de cada programa
  function prewarm(target = null) {
    if (warmed || world.visible) return;
    warmed = true;
    ground();
    skyCube ??= bakeSky();
    skyEnv ??= new THREE.PMREMGenerator(renderer).fromScene(skyScene, 0, 1, 20000, { size: envSize }).texture;
    const was = { bg: scene.background, env: scene.environment, fog: scene.fog, fx: fx.visible };
    scene.background = skyCube;
    scene.environment = skyEnv;
    scene.fog = new THREE.Fog(0xa9bfd4, 900, 6500);
    world.visible = true;
    fx.visible = true;
    const before = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.compileAsync(scene, camera).catch(() => {});   // los programas se crean aquí mismo; enlazan en paralelo
    } finally {
      renderer.setRenderTarget(before);
      world.visible = false;
      fx.visible = was.fx;
      scene.background = was.bg;
      scene.environment = was.env;
      scene.fog = was.fog;
    }
  }

  return {
    prewarm,
    enter() {
      showWorld(true);
      reset();
      pad?.reset(0);
      addEventListener("keydown", kd);
      addEventListener("keyup", ku);
      camPos.set(-3.4 * L, 0.9 * L, 0);
    },
    exit() {
      showWorld(false);
      removeEventListener("keydown", kd);
      removeEventListener("keyup", ku);
      keys.clear();
      showCanopy(true);
      update.cam = null;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      model.position.copy(home.pos);
      model.quaternion.copy(home.quat);
    },
    update,
    simulate,
    endTest() { testing = false; },
    fit,
    showWorld,
    home,
    get terrain() { return ground(); },
    airframe,
    state: s,
  };
}
