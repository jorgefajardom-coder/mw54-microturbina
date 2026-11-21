import{b as nt}from"./chunks/chunk-L4GWLKGW.js";import{b as rt}from"./chunks/chunk-N4QFE7V4.js";import{b as De}from"./chunks/chunk-WWLV4P56.js";import{b as it}from"./chunks/chunk-NKDCB7AY.js";import{a as _t,b as Qt,d as Kt,e as Xt,f as Zt,j as Yt}from"./chunks/chunk-53Y7XCCD.js";import{$ as et,Ba as ze,E as Ze,F as Ye,G as Tt,Ga as Pt,I as He,Ia as Wt,K as qt,Q as kt,Qa as Nt,T as At,Ta as $t,V as Ce,Va as It,W as St,X as te,_ as Je,aa as tt,f as Le,fa as le,h as Xe,ha as Lt,hb as jt,ja as at,kb as Ut,la as Ht,lb as Bt,ma as Fe,ob as Gt,pa as Ct,qa as Ft,ra as zt,t as Rt,tb as Ot,ua as Dt,ub as Vt,vb as ot,wa as Ee,y as Me}from"./chunks/chunk-5FCEOBAF.js";import"./chunks/chunk-VC46IEJQ.js";var ga="in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }",ya=`precision highp float; precision highp int;
uniform sampler2D A, B, C, MASK;
uniform ivec2 N;
uniform float tau, U, smag;
uniform bool init, sponge;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
layout(location = 2) out vec4 oC;
const ivec2 E[9] = ivec2[9](ivec2(0, 0), ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1), ivec2(1, 1), ivec2(-1, 1), ivec2(-1, -1), ivec2(1, -1));
const float Wt[9] = float[9](4. / 9., 1. / 9., 1. / 9., 1. / 9., 1. / 9., 1. / 36., 1. / 36., 1. / 36., 1. / 36.);
const int OPP[9] = int[9](0, 3, 4, 1, 2, 7, 8, 5, 6);
bool solid(ivec2 p) { return texelFetch(MASK, p, 0).r > .5; }
// se guarda f \u2212 w (la desviaci\xF3n del reposo) para no perder precisi\xF3n en texturas de media precisi\xF3n
float fget(ivec2 p, int i) {
  if (i == 0) return texelFetch(C, p, 0).x + Wt[0];
  if (i < 5) return texelFetch(A, p, 0)[i - 1] + Wt[i];
  return texelFetch(B, p, 0)[i - 5] + Wt[i];
}
float feq(int i, float rho, vec2 u) { float eu = dot(vec2(E[i]), u); return Wt[i] * rho * (1. + 3. * eu + 4.5 * eu * eu - 1.5 * dot(u, u)); }
void put(float f[9]) {
  oA = vec4(f[1] - Wt[1], f[2] - Wt[2], f[3] - Wt[3], f[4] - Wt[4]);
  oB = vec4(f[5] - Wt[5], f[6] - Wt[6], f[7] - Wt[7], f[8] - Wt[8]);
  oC = vec4(f[0] - Wt[0], 0., 0., 0.);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float f[9];
  vec2 uin = vec2(U, 0.);
  if (init || solid(p)) {
    vec2 u0 = solid(p) ? vec2(0.) : uin;
    for (int i = 0; i < 9; i++) f[i] = feq(i, 1., u0);
    put(f);
    return;
  }
  // salida a presi\xF3n fija: lo que entra por la derecha est\xE1 en equilibrio con \u03C1 = 1 y la velocidad de la propia celda;
  // sin esa referencia la masa del t\xFAnel derivar\xEDa sin fin
  vec2 uout = vec2(0.);
  if (p.x == N.x - 1) {
    float r = 0.;
    for (int i = 0; i < 9; i++) { float g = fget(p, i); r += g; uout += g * vec2(E[i]); }
    uout /= r;
  }
  // transporte: cada poblaci\xF3n llega de la vecina que tiene detr\xE1s; si ah\xED hay pared, rebota la que sali\xF3 hacia ella
  for (int i = 0; i < 9; i++) {
    ivec2 s = p - E[i];
    if (s.x < 0) f[i] = feq(i, 1., uin);
    else if (s.x >= N.x) f[i] = feq(i, 1., uout);
    else {
      // arriba y abajo, gradiente nulo: la poblaci\xF3n llega de la celda del borde
      s = min(max(s, ivec2(0)), N - 1);
      f[i] = solid(s) ? fget(p, OPP[i]) : fget(s, i);
    }
  }
  // entrada de velocidad de Zou y He: en la primera columna las tres poblaciones que entran se deducen de las que se
  // conocen para que la velocidad sea exactamente u\u221E (el caudal es el impuesto aunque la presi\xF3n suba dentro)
  if (p.x == 0) {
    float r0 = (f[0] + f[2] + f[4] + 2. * (f[3] + f[6] + f[7])) / (1. - U);
    f[1] = f[3] + 2. / 3. * r0 * U;
    f[5] = f[7] - .5 * (f[2] - f[4]) + r0 * U / 6.;
    f[8] = f[6] + .5 * (f[2] - f[4]) + r0 * U / 6.;
  }
  float rho = 0.;
  vec2 u = vec2(0.);
  for (int i = 0; i < 9; i++) { rho += f[i]; u += f[i] * vec2(E[i]); }
  u /= rho;
  float t = tau;
  if (smag > 0.) {
    // Smagorinsky: el tensor de flujo de momento fuera del equilibrio mide el corte local
    float pxx = 0., pyy = 0., pxy = 0.;
    for (int i = 0; i < 9; i++) {
      float d = f[i] - feq(i, rho, u);
      vec2 e = vec2(E[i]);
      pxx += e.x * e.x * d; pyy += e.y * e.y * d; pxy += e.x * e.y * d;
    }
    float Q = sqrt(2. * (pxx * pxx + pyy * pyy + 2. * pxy * pxy));
    t = .5 * (tau + sqrt(tau * tau + smag * Q / rho));
  }
  for (int i = 0; i < 9; i++) f[i] += (feq(i, rho, u) - f[i]) / t;
  // esponja en las 16 primeras columnas: un tir\xF3n suave hacia el aire libre (con la densidad de la celda, sin meter
  // masa) que se traga las ondas de sonido que vuelven a la entrada y har\xEDan bandas en todo el t\xFAnel
  if (p.x < 16 && sponge) {
    float s = .08 * pow(1. - float(p.x) / 16., 2.);
    for (int i = 0; i < 9; i++) f[i] = mix(f[i], feq(i, rho, uin), s);
  }
  put(f);
}`,ba=`precision highp float; precision highp int;
uniform sampler2D A, B, C, MASK;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(A, p, 0) + 1. / 9., b = texelFetch(B, p, 0) + 1. / 36.;
  float f0 = texelFetch(C, p, 0).x + 4. / 9.;
  float rho = f0 + a.x + a.y + a.z + a.w + b.x + b.y + b.z + b.w;
  vec2 u = vec2(a.x - a.z + b.x - b.y - b.z + b.w, a.y - a.w + b.x + b.y - b.z - b.w) / rho;
  if (texelFetch(MASK, p, 0).r > .5) { rho = 1.; u = vec2(0.); }
  o = vec4(rho, u, rho / 3.);
}`,Ma=`precision highp float; precision highp int;
uniform sampler2D Q, Q0, GEO;
uniform ivec2 N;
uniform float dt, mu, kap, ca, cb;
uniform vec4 Winf;
uniform bool init;
out vec4 o;
const float G = 1.4;
vec4 prim(vec4 q) { float r = max(q.x, 1e-4); vec2 u = q.yz / r; return vec4(r, u, max((G - 1.) * (q.w - .5 * r * dot(u, u)), 1e-6)); }
vec4 cons(vec4 w) { return vec4(w.x, w.x * w.yz, w.w / (G - 1.) + .5 * w.x * dot(w.yz, w.yz)); }
// geometr\xEDa de celdas cortadas: r = fracci\xF3n de la celda que es aire (\u03BA), g = apertura de la cara derecha, b = de la de
// arriba. Fuera de la malla, aire libre con las caras abiertas
vec4 geo(ivec2 p) { if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, N))) return vec4(1.); return texelFetch(GEO, p, 0); }
bool solid(ivec2 p) { return geo(p).r < .002; }
// fuera de la malla: aire libre que entra por la izquierda; en los otros bordes, el valor de la celda del borde
vec4 W(ivec2 p) { if (p.x < 0) return Winf; return prim(texelFetch(Q, clamp(p, ivec2(0), N - 1), 0)); }
// celda fantasma de una pared para las pendientes: la misma celda con la velocidad normal a la cara invertida
vec4 ghost(vec4 w, ivec2 e) { if (e.x != 0) w.y = -w.y; else w.z = -w.z; return w; }
// presi\xF3n de la pared: el problema de Riemann contra la superficie con la velocidad normal n (hacia el s\xF3lido). Al
// comprimir, choque reflejado (p* \u2212 p = \u03C1 un W); al alejarse, onda de rarefacci\xF3n isentr\xF3pica
float wallPressure(vec4 w, vec2 n) {
  float un = dot(w.yz, n);
  float a = sqrt(G * w.w / w.x);
  if (un > 0.) { float k = (G + 1.) / 4. * un; return w.w + w.x * un * (k + sqrt(k * k + a * a)); }
  return w.w * pow(max(1. + .5 * (G - 1.) * un / a, 0.), 2. * G / (G - 1.));
}
vec4 mm(vec4 a, vec4 b) { return (sign(a) + sign(b)) * .5 * min(abs(a), abs(b)); }
vec4 safe(vec4 w, vec4 fallback) { return (w.x > 1e-4 && w.w > 1e-6) ? w : fallback; }
vec4 flux(vec4 w, vec2 n) { float un = dot(w.yz, n); vec4 q = cons(w); return vec4(q.x * un, q.yz * un + w.w * n, (q.w + w.w) * un); }
vec4 hll(vec4 L, vec4 R, vec2 n) {
  float aL = sqrt(G * L.w / L.x), aR = sqrt(G * R.w / R.x), uL = dot(L.yz, n), uR = dot(R.yz, n);
  float sL = min(uL - aL, uR - aR), sR = max(uL + aL, uR + aR);
  vec4 FL = flux(L, n), FR = flux(R, n);
  if (sL >= 0.) return FL;
  if (sR <= 0.) return FR;
  return (sR * FL - sL * FR + sL * sR * (cons(R) - cons(L))) / (sR - sL);
}
// diferencia de flujos en una direcci\xF3n, cada cara pesada por su apertura (lo que tiene de aire): MUSCL de segundo
// orden donde las cinco celdas son aire entero, de primer orden junto al cuerpo
vec4 divDir(ivec2 p, ivec2 e, vec4 w0, float k0, float ar, float al) {
  vec2 n = vec2(e);
  float kp1 = geo(p + e).r, km1 = geo(p - e).r;
  vec4 wp1 = kp1 < .002 ? ghost(w0, e) : W(p + e);
  vec4 wm1 = km1 < .002 ? ghost(w0, e) : W(p - e);
  bool full = k0 > .998 && kp1 > .998 && km1 > .998 && geo(p + 2 * e).r > .998 && geo(p - 2 * e).r > .998;
  vec4 Fr = vec4(0.), Fl = vec4(0.);
  if (full) {
    vec4 wp2 = W(p + 2 * e), wm2 = W(p - 2 * e);
    vec4 s0 = mm(w0 - wm1, wp1 - w0), sp = mm(wp1 - w0, wp2 - wp1), sm = mm(wm1 - wm2, w0 - wm1);
    Fr = hll(safe(w0 + .5 * s0, w0), safe(wp1 - .5 * sp, wp1), n);
    Fl = hll(safe(wm1 + .5 * sm, wm1), safe(w0 - .5 * s0, w0), n);
  } else {
    if (ar > .002) Fr = ar * hll(w0, wp1, n);
    if (al > .002) Fl = al * hll(wm1, w0, n);
  }
  return Fr - Fl;
}
// velocidad y temperatura de una vecina para los t\xE9rminos viscosos: en la pared, no desliza (u = 0 en la cara) y no
// conduce calor (la misma temperatura)
vec3 vt(ivec2 p, vec4 w0) {
  if (solid(p)) return vec3(-w0.yz, G * w0.w / w0.x);
  vec4 w = W(p);
  return vec3(w.yz, G * w.w / w.x);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 q0 = texelFetch(Q0, p, 0);
  if (init) { o = cons(Winf); return; }
  vec4 g0 = geo(p);
  float k0 = g0.r;
  if (k0 < .002) { o = q0; return; }
  vec4 w0 = W(p);
  float axr = g0.g, axl = geo(p - ivec2(1, 0)).g, ayt = g0.b, ayb = geo(p - ivec2(0, 1)).b;
  vec4 L = -divDir(p, ivec2(1, 0), w0, k0, axr, axl) - divDir(p, ivec2(0, 1), w0, k0, ayt, ayb);
  // la pared que corta la celda: lo que les falta a las caras para cerrar el contorno es su longitud por su normal
  // (hacia el s\xF3lido). Empuja con la presi\xF3n de Riemann a lo largo de esa normal verdadera, no la del escal\xF3n
  vec2 Lw = -vec2(axr - axl, ayt - ayb);
  float lw = length(Lw);
  if (lw > 1e-3) L.yz -= wallPressure(w0, Lw / lw) * Lw;
  // se divide por el aire de la celda; las celdas muy peque\xF1as cuentan como media celda para no exigir pasos de
  // tiempo diminutos (cambia c\xF3mo llegan al estado estable, no cu\xE1l es)
  L /= max(k0, .5);
  if (mu > 0.) {
    // difusi\xF3n expl\xEDcita: donde el aire est\xE1 muy enrarecido (la estela tras la base) \u03BD = \u03BC/\u03C1 disparar\xEDa la difusi\xF3n por
    // encima de lo que aguanta el paso de tiempo; ah\xED se limita \u03BC local (el n\xFAmero de difusi\xF3n queda por debajo de \xBD)
    float ml = min(mu, .06 * w0.x / dt), kl = kap * ml / mu;
    vec3 c = vec3(w0.yz, G * w0.w / w0.x);
    vec3 xp = vt(p + ivec2(1, 0), w0), xm = vt(p - ivec2(1, 0), w0), yp = vt(p + ivec2(0, 1), w0), ym = vt(p - ivec2(0, 1), w0);
    vec3 dxy = (vt(p + ivec2(1, 1), w0) - vt(p + ivec2(1, -1), w0) - vt(p + ivec2(-1, 1), w0) + vt(p + ivec2(-1, -1), w0)) * .25;
    vec3 dx = (xp - xm) * .5, dy = (yp - ym) * .5, dxx = xp - 2. * c + xm, dyy = yp - 2. * c + ym;
    // \u2202\u03C4xx/\u2202x + \u2202\u03C4xy/\u2202y y \u2202\u03C4xy/\u2202x + \u2202\u03C4yy/\u2202y con \u03BC constante
    float fx = ml * (4. / 3. * dxx.x + dyy.x + dxy.y / 3.);
    float fy = ml * (dxx.y + 4. / 3. * dyy.y + dxy.x / 3.);
    float div = dx.x + dy.y;
    float phi = ml * (2. * dx.x * dx.x + 2. * dy.y * dy.y + (dy.x + dx.y) * (dy.x + dx.y) - 2. / 3. * div * div);
    L += vec4(0., fx, fy, c.x * fx + c.y * fy + phi + kl * (dxx.z + dyy.z));
  }
  vec4 qn = ca * q0 + cb * (texelFetch(Q, p, 0) + dt * L);
  qn.x = max(qn.x, 1e-3);
  // positividad sin crear energ\xEDa: si la cin\xE9tica pasa de la total (presi\xF3n negativa), se recorta la velocidad y no se
  // sube la energ\xEDa; subirla realimentar\xEDa la velocidad en las celdas encerradas entre paredes hasta reventar
  qn.w = max(qn.w, 2e-3);
  float ke = .5 * dot(qn.yz, qn.yz) / qn.x, room = qn.w - 1e-3;
  if (ke > room) qn.yz *= sqrt(room / ke);
  if (any(isnan(qn)) || any(isinf(qn))) qn = cons(Winf);
  o = qn;
}`,Ea=`precision highp float; precision highp int;
uniform sampler2D Q;
out vec4 o;
void main() {
  vec4 q = texelFetch(Q, ivec2(gl_FragCoord.xy), 0);
  float r = max(q.x, 1e-4);
  vec2 u = q.yz / r;
  o = vec4(r, u, max(.4 * (q.w - .5 * r * dot(u, u)), 1e-6));
}`,Ra=`precision highp float; precision highp int;
uniform sampler2D F, MASK;
uniform ivec2 N;
uniform vec4 box;
uniform int field;
uniform float pInf, qInf, uInf, vScale;
out vec4 o;
vec4 at(ivec2 c) { return texelFetch(F, clamp(c, ivec2(0), N - 1), 0); }
float value(ivec2 c) {
  vec4 m = at(c);
  if (field == 0) return length(m.yz) / uInf;
  if (field == 1) return (m.w - pInf) / qInf;
  if (field == 2) {
    float w = (at(c + ivec2(1, 0)).z - at(c - ivec2(1, 0)).z - at(c + ivec2(0, 1)).y + at(c - ivec2(0, 1)).y) * .5;
    return w * vScale;
  }
  vec2 g = vec2(at(c + ivec2(1, 0)).x - at(c - ivec2(1, 0)).x, at(c + ivec2(0, 1)).x - at(c - ivec2(0, 1)).x) * .5;
  return length(g);
}
float solidAt(ivec2 c) { return texelFetch(MASK, clamp(c, ivec2(0), N - 1), 0).r; }
const vec3 BG = vec3(.051, .059, .071), COLD = vec3(.498, .698, 1.), HOT = vec3(1., .541, .235);
// cinco tonos con los colores del sitio: celeste p\xE1lido, azul, oscuro neutro, naranja y amarillo p\xE1lido; con dos tonos
// y ra\xEDz cuadrada todo lo que no era casi cero se ve\xEDa igual y el campo quedaba en manchas
vec3 diverging(float v) {
  v = clamp(v, -1., 1.);
  vec3 mid = vec3(.09, .1, .12);
  if (v < 0.) { float a = -v; return a < .55 ? mix(mid, COLD, sqrt(a / .55)) : mix(COLD, vec3(.82, .93, 1.), (a - .55) / .45); }
  return v < .55 ? mix(mid, HOT, sqrt(v / .55)) : mix(HOT, vec3(1., .9, .62), (v - .55) / .45);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 velAt(vec2 g) { vec4 m = at(ivec2(floor(g + .5))); return m.yz; }
// textura de flujo (convoluci\xF3n a lo largo de las l\xEDneas de corriente): ruido fino arrastrado unas celdas en la
// direcci\xF3n local del aire, as\xED se ve hacia d\xF3nde va en cada punto
float lic(vec2 g) {
  float sum = 0., wsum = 0.;
  for (int dir = -1; dir <= 1; dir += 2) {
    vec2 p = g;
    for (int i = 0; i < 10; i++) {
      vec2 v = velAt(p);
      float l = length(v);
      if (l < 1e-6 || solidAt(ivec2(floor(p + .5))) > .5) break;
      float w = 1. - float(i) / 10.;
      sum += hash(floor(p * 3.)) * w;
      wsum += w;
      p += float(dir) * v / l * .45;
    }
  }
  return wsum > 0. ? sum / wsum : .5;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - box.xy) / box.zw;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) { o = vec4(BG, 1.); return; }
  vec2 g = uv * vec2(N) - .5;
  ivec2 c = ivec2(floor(g));
  vec2 t = fract(g);
  float v = mix(mix(value(c), value(c + ivec2(1, 0)), t.x), mix(value(c + ivec2(0, 1)), value(c + ivec2(1, 1)), t.x), t.y);
  float s = mix(mix(solidAt(c), solidAt(c + ivec2(1, 0)), t.x), mix(solidAt(c + ivec2(0, 1)), solidAt(c + ivec2(1, 1)), t.x), t.y);
  vec3 col;
  float k;
  if (field == 0) k = (v - 1.) / .6;
  else if (field == 1) k = v < 0. ? v / 1.5 : v;
  else k = v;
  if (field < 3) {
    col = diverging(k);
    // isol\xEDneas finas cada d\xE9cima de la escala de color: dan la forma del campo y d\xF3nde cambia r\xE1pido
    float iso = k * 10.;
    float fw = max(fwidth(iso), 1e-4);
    float line = 1. - min(abs(fract(iso - .5) - .5) / fw, 1.);
    // donde las l\xEDneas quedar\xEDan a menos de ~2 p\xEDxeles (capa l\xEDmite) se apagan, si no se empastaban en blanco
    line *= 1. - smoothstep(.25, .55, fw);
    col = mix(col, col * 1.45 + .04, line * .45);
  } else col = mix(BG, vec3(.92, .94, .96), 1. - exp(-v * 22.));
  // textura de flujo encima: hasta \xB125 % de brillo seg\xFAn el ruido arrastrado por la corriente (el promedio de veinte
  // muestras deja poco contraste, por eso se estira)
  if (s < .5) col *= 1. + clamp((lic(g) - .5) * 2.4, -.5, .5) * .5;
  if (s > .5) col = mix(vec3(.36, .39, .43), vec3(.24, .26, .29), smoothstep(.5, 1., s));
  // contorno claro del cuerpo
  col = mix(col, vec3(.72, .76, .8), (1. - abs(s - .5) * 4.) * step(.25, s) * step(s, .75) * .8);
  o = vec4(col, 1.);
}`,Ta=`precision highp float; precision highp int;
uniform sampler2D S;
out vec4 o;
void main() {
  vec4 w = texelFetch(S, ivec2(gl_FragCoord.xy), 0);
  o = vec4(w.x, w.x * w.yz, w.w / .4 + .5 * w.x * dot(w.yz, w.yz));
}`,we=(t,e)=>new It({glslVersion:At,vertexShader:ga,fragmentShader:t,uniforms:e,depthTest:!1,depthWrite:!1});function st(t){return t.capabilities.isWebGL2&&(t.extensions.has("EXT_color_buffer_float")||t.extensions.has("EXT_color_buffer_half_float"))}function Re(t,{nx:e,ny:a}){let o=t.extensions.has("EXT_color_buffer_float"),s=o?Ye:Tt,r=(b=1)=>new et(e,a,{count:b,type:s,format:He,minFilter:Me,magFilter:Me,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1}),n=new Uint8Array(e*a),l=new ze(n,e,a,qt,Ze);l.needsUpdate=!0;let c=new Float32Array(e*a).fill(1),f=new Float32Array(e*a).fill(1),h=new Float32Array(e*a).fill(1),u=new Uint8Array(e*a*4).fill(255),p=new ze(u,e,a,He,Ze);p.needsUpdate=!0;let m=new Ce(e,a),M=new Fe(new $t(2,2));M.frustumCulled=!1;let g=new Ee;g.add(M);let E=new Ft,z=[r(3),r(3)],T=[r(),r(),r()],y=r(),x=we(ya,{A:{value:null},B:{value:null},C:{value:null},MASK:{value:l},N:{value:m},tau:{value:.6},U:{value:.08},smag:{value:0},init:{value:!1},sponge:{value:!0}}),j=we(ba,{A:{value:null},B:{value:null},C:{value:null},MASK:{value:l}}),I=we(Ma,{Q:{value:null},Q0:{value:null},GEO:{value:p},N:{value:m},dt:{value:.05},mu:{value:0},kap:{value:0},ca:{value:0},cb:{value:1},Winf:{value:new Je(1,1,0,1/1.4)},init:{value:!1}}),ne=we(Ea,{Q:{value:null}}),G=we(Ra,{F:{value:y.texture},MASK:{value:l},N:{value:m},box:{value:new Je},field:{value:0},pInf:{value:1/3},qInf:{value:1},uInf:{value:1},vScale:{value:1}}),i={mode:"lbm",M:.1,U:.08,tau:.6,cs:0,mu:0,chord:e*.38},F=0,L=0;function P(b,q){M.material=b;let v=t.getRenderTarget();t.setRenderTarget(q),t.render(g,E),t.setRenderTarget(v)}let W=(b,q)=>{b.uniforms.A.value=q.textures[0],b.uniforms.B.value=q.textures[1],b.uniforms.C.value=q.textures[2]};function Z(){F=L=0,i.mode==="lbm"?(x.uniforms.init.value=!0,W(x,z[1]),P(x,z[0]),x.uniforms.init.value=!1):(I.uniforms.init.value=!0,I.uniforms.Q.value=I.uniforms.Q0.value=T[1].texture,P(I,T[0]),I.uniforms.init.value=!1),U()}function re(){let b=i.M,v=.45/(2*(Math.max(b+1,Math.sqrt(1+.2*b*b)+.5*b)*1.15));return i.mu>0&&(v=Math.min(v,.1/(i.mu*2))),Math.min(v,i.dtMax??1/0)}function ee(b){let q=b.mode??i.mode,v=q!==i.mode;Object.assign(i,b,{mode:q}),x.uniforms.tau.value=i.tau,x.uniforms.U.value=i.U,x.uniforms.smag.value=18*i.cs*i.cs,x.uniforms.sponge.value=i.sponge??!0,i.inflow?I.uniforms.Winf.value.fromArray(i.inflow):I.uniforms.Winf.value.set(1,i.M*Math.cos(i.tilt??0),i.M*Math.sin(i.tilt??0),1/1.4),I.uniforms.mu.value=i.mu,I.uniforms.kap.value=i.mu/(.4*.72),v&&Z()}function Q(b=1){for(let q=0;q<b;q++){if(i.mode==="lbm")W(x,z[0]),P(x,z[1]),z=[z[1],z[0]],L+=1;else{let v=re(),N=I.uniforms;N.dt.value=v,N.Q.value=N.Q0.value=T[0].texture,N.ca.value=0,N.cb.value=1,P(I,T[1]),N.Q.value=T[1].texture,N.Q0.value=T[0].texture,N.ca.value=.5,N.cb.value=.5,P(I,T[2]),T=[T[2],T[0],T[1]],L+=v}F++}}function U(){i.mode==="lbm"?(W(j,z[0]),P(j,y)):(ne.uniforms.Q.value=T[0].texture,P(ne,y))}function V(){return i.mode==="lbm"?{U:i.U,p:1/3,q:.5*i.U*i.U}:{U:i.M,p:1/1.4,q:.5*i.M*i.M}}function K(b,[q,v,N,se]){let D=V(),d=G.uniforms;d.field.value=b,d.pInf.value=D.p,d.qInf.value=D.q,d.uInf.value=D.U,d.vScale.value=i.chord/(D.U*40),d.box.value.set(q,v,N,se),P(G,null)}function me(b=0,q=0,v=e,N=a){if(!o)return null;let se=new Float32Array(v*N*4);return t.readRenderTargetPixels(y,b,q,v,N,se),se}function ie(){let b=me();if(!b)return null;let q=0,v=0;if(i.mode==="ns"){for(let d=0;d<a;d++)for(let k=0;k<e;k++){let O=d*e+k;if(c[O]<=0)continue;let _=-(f[O]-(k>0?f[O-1]:1)),be=-(h[O]-(d>0?h[O-e]:1));q+=b[O*4+3]*_,v+=b[O*4+3]*be}let D=V();return{cd:q/(D.q*i.chord),cl:v/(D.q*i.chord)}}let N=(D,d)=>D>=0&&d>=0&&D<e&&d<a&&n[d*e+D]>127;for(let D=0;D<a;D++)for(let d=0;d<e;d++){if(N(d,D))continue;let k=b[(D*e+d)*4+3];N(d+1,D)&&(q+=k),N(d-1,D)&&(q-=k),N(d,D+1)&&(v+=k),N(d,D-1)&&(v-=k)}let se=V();return{cd:q/(se.q*i.chord),cl:v/(se.q*i.chord)}}function xe(b){let q=new ze(b,e,a,He,Ye);q.needsUpdate=!0;let v=we(Ta,{S:{value:q}});P(v,T[0]),v.dispose(),q.dispose(),F=L=0,U()}function ye(b,q,v=1){let N=e*v,se=a*v,D=(d,k)=>d<0||k<0||d>=N||k>=se||!b[k*N+d];for(let d=0;d<a;d++)for(let k=0;k<e;k++){let O=0,_=0,be=0;for(let ae=0;ae<v;ae++)for(let Ke=0;Ke<v;Ke++)D(k*v+Ke,d*v+ae)&&O++;for(let ae=0;ae<v;ae++)D(k*v+v-1,d*v+ae)&&D((k+1)*v,d*v+ae)&&_++,D(k*v+ae,d*v+v-1)&&D(k*v+ae,(d+1)*v)&&be++;let Qe=d*e+k;c[Qe]=O/(v*v),f[Qe]=_/v,h[Qe]=be/v}for(let d=0;d<e*a;d++)n[d]=c[d]<.5?255:0;for(let d=!0;d;){d=!1;for(let k=0;k<a;k++)for(let O=0;O<e;O++){let _=k*e+O;if(n[_])continue;(O>0&&n[_-1]?1:0)+(O<e-1&&n[_+1]?1:0)+(k>0&&n[_-e]?1:0)+(k<a-1&&n[_+e]?1:0)>=3&&(n[_]=255,d=!0,c[_]=f[_]=h[_]=0,O>0&&(f[_-1]=0),k>0&&(h[_-e]=0))}}for(let d=0;d<e*a;d++)u[d*4]=Math.round(c[d]*255),u[d*4+1]=Math.round(f[d]*255),u[d*4+2]=Math.round(h[d]*255),n[d]?n[d]=Math.max(128,Math.round((1-c[d])*255)):n[d]=Math.round((1-c[d])*255)>>1;l.needsUpdate=!0,p.needsUpdate=!0,q&&(i.chord=q)}return Z(),{nx:e,ny:a,exact:o,mask:n,setMask:ye,setFlow:ee,reset:Z,load:xe,step:Q,macro:U,render:K,read:me,forces:ie,get steps(){return F},get time(){return L},get flow(){return i},dispose(){for(let b of[...z,...T,y])b.dispose();for(let b of[x,j,I,ne,G])b.dispose();l.dispose(),p.dispose(),M.geometry.dispose()}}}function lt(t,e,a,{nx:o,ny:s,alpha:r=0,cut:n="perfil"}){let l=[];e.traverse(c=>{c.visible&&/^(tren|compuerta)/.test(c.name)&&(c.visible=!1,l.push(c))});try{let f=n==="ala"?Aa(e,a,o*4,s*4,r):ka(t,e,a,o*4,s*4,r);return{mask:f.mask,chord:Math.max(1,Math.round(f.chord/4)),scale:4}}finally{for(let c of l)c.visible=!0}}var qa=t=>{for(let e=t;e;e=e.parent)if(!e.visible)return!1;return!0};function ka(t,e,a,o,s,r){let n=a.max.x-a.min.x,l=a.max.z-a.min.z,c=a.getCenter(new te),f=n/.38,h=f*s/o,u=new Ut(-.42*f,.58*f,h/2,-h/2,.01,l*4+n);u.position.set(c.x,c.y,a.min.z-l-n*.1),u.up.set(0,1,0),u.lookAt(c),u.rotateZ(r*Math.PI/180),u.updateMatrixWorld();let p=new et(o,s,{depthBuffer:!0,minFilter:Me,magFilter:Me}),m=new Lt({color:16777215,side:Le}),M=new Ee;M.overrideMaterial=m;let g=e.parent;M.add(e);let E=t.getClearColor(new le),z=t.getClearAlpha(),T=t.getRenderTarget();t.setClearColor(0,1),t.setRenderTarget(p),t.render(M,u);let y=new Uint8Array(o*s*4);t.readRenderTargetPixels(p,0,0,o,s,y),t.setClearColor(E,z),t.setRenderTarget(T),g==null||g.add(e),p.dispose(),m.dispose();let x=new Uint8Array(o*s);for(let j=0;j<o*s;j++)x[j]=y[j*4]>127?1:0;return{mask:x,chord:Jt(x,o,s)}}function Jt(t,e,a){let o=e,s=-1;for(let r=0;r<a;r++)for(let n=0;n<e;n++)t[r*e+n]&&(o=Math.min(o,n),s=Math.max(s,n));return Math.max(1,s-o+1)}function Aa(t,e,a,o,s){let r=(e.min.z+e.max.z)/2-.4*((e.max.z-e.min.z)/2),n=[],l=new te,c=new te,f=new te;t.updateMatrixWorld(!0),t.traverse(i=>{if(!i.isMesh||!qa(i))return;let F=i.geometry.attributes.position,L=i.geometry.index,P=L?L.count:F.count;for(let W=0;W+2<P;W+=3){let Z=L?L.getX(W):W,re=L?L.getX(W+1):W+1,ee=L?L.getX(W+2):W+2;l.fromBufferAttribute(F,Z).applyMatrix4(i.matrixWorld),c.fromBufferAttribute(F,re).applyMatrix4(i.matrixWorld),f.fromBufferAttribute(F,ee).applyMatrix4(i.matrixWorld);let Q=[];for(let[U,V]of[[l,c],[c,f],[f,l]]){let K=U.z-r,me=V.z-r;if(K<0==me<0)continue;let ie=K/(K-me);Q.push(U.x+(V.x-U.x)*ie,U.y+(V.y-U.y)*ie)}Q.length===4&&n.push(Q)}});let h=new Uint8Array(a*o);if(!n.length)return{mask:h,chord:1};let u=1/0,p=-1/0,m=1/0,M=-1/0;for(let[i,F,L,P]of n)u=Math.min(u,i,L),p=Math.max(p,i,L),m=Math.min(m,F,P),M=Math.max(M,F,P);let g=(p-u)/.38/a,E=(u+p)/2,z=(m+M)/2,T=Math.cos(s*Math.PI/180),y=Math.sin(s*Math.PI/180),x=(i,F)=>{let L=-(i-E),P=F-z;return[(L*T+P*y)/g+.42*a,(-L*y+P*T)/g+o/2]},j=new Uint8Array(a*o),I=(i,F)=>{i>=0&&F>=0&&i<a&&F<o&&(j[F*a+i]=1)};for(let[i,F,L,P]of n){let[W,Z]=x(i,F),[re,ee]=x(L,P),Q=Math.max(1,Math.ceil(Math.hypot(re-W,ee-Z)*4));for(let U=0;U<=Q;U++){let V=Math.floor(W+(re-W)*U/Q),K=Math.floor(Z+(ee-Z)*U/Q);I(V,K),I(V+1,K),I(V-1,K),I(V,K+1),I(V,K-1)}}let ne=new Uint8Array(a*o),G=[];for(let i=0;i<a;i++)G.push(i,(o-1)*a+i);for(let i=0;i<o;i++)G.push(i*a,i*a+a-1);for(;G.length;){let i=G.pop();if(ne[i]||j[i])continue;ne[i]=1;let F=i%a,L=(i-F)/a;F>0&&G.push(i-1),F<a-1&&G.push(i+1),L>0&&G.push(i-a),L<o-1&&G.push(i+a)}for(let i=0;i<a*o;i++)h[i]=ne[i]?0:1;return{mask:h,chord:Jt(h,a,o)}}var A=1.4,ea=()=>new Promise(t=>setTimeout(t,0));function Sa(t,e){let a=(r,n)=>{let l=Math.sqrt(A*n.p/n.r);if(r>n.p){let f=2/((A+1)*n.r),h=(A-1)/(A+1)*n.p;return[(r-n.p)*Math.sqrt(f/(r+h)),Math.sqrt(f/(h+r))*(1-(r-n.p)/(2*(h+r)))]}let c=(A-1)/(2*A);return[2*l/(A-1)*((r/n.p)**c-1),1/(n.r*l)*(r/n.p)**(-(A+1)/(2*A))]},o=.5*(t.p+e.p);for(let r=0;r<40;r++){let[n,l]=a(o,t),[c,f]=a(o,e);o=Math.max(1e-8,o-(n+c+e.u-t.u)/(l+f))}let s=.5*(t.u+e.u)+.5*(a(o,e)[0]-a(o,t)[0]);return{p:o,u:s}}var Pe=(()=>{let t={r:1,u:0,p:1},e={r:.125,u:0,p:.1},{p:a,u:o}=Sa(t,e),s=Math.sqrt(A*t.p/t.r),r=Math.sqrt(A*e.p/e.r);return{L:t,R:e,p:a,u:o,aL:s,rL:t.r*(a/t.p)**(1/A),rR:e.r*((a/e.p+(A-1)/(A+1))/((A-1)/(A+1)*(a/e.p)+1)),shock:r*Math.sqrt((A+1)/(2*A)*(a/e.p)+(A-1)/(2*A)),tail:o-s*(a/t.p)**((A-1)/(2*A))}})();function La(t){let e=Pe;if(t<-e.aL)return e.L.r;if(t<e.tail){let a=2/(A+1)*(e.aL+t);return e.L.r*((e.aL-(A-1)/2*a)/e.aL)**(2/(A-1))}return t<e.u?e.rL:t<e.shock?e.rR:e.R.r}async function ct(t,{nx:e=400}={}){let o=Re(t,{nx:e,ny:4});o.setMask(new Uint8Array(e*4)),o.setFlow({mode:"ns",M:0,mu:0,inflow:[1,0,0,1],dtMax:.1});let s=new Float32Array(e*4*4);for(let m=0;m<4;m++)for(let M=0;M<e;M++){let g=M<e/2,E=(m*e+M)*4;s[E]=g?1:.125,s[E+3]=g?1:.1}o.load(s);let r=.2*e;for(;o.time<r-1e-9;)o.setFlow({dtMax:Math.min(.1,r-o.time)}),o.step(1),o.steps%100===0&&await ea();o.macro();let n=o.read();if(o.dispose(),!n)return null;let l=[],c=[],f=[],h=0,u=0;for(let m=0;m<e;m++){let M=(m+.5-e/2)/r,g=n[(e+m)*4],E=La(M);l.push((m+.5)/e),c.push(g),f.push(E),h+=Math.abs(g-E)/e,g>(Pe.rR+Pe.R.r)/2&&(u=m)}let p=e/2+Pe.shock*r;return{x:l,sim:c,exact:f,l1:h,shock:u+1,shockExact:p}}function We(t,e){let a=Math.tan(e*Math.PI/180),o=f=>2/Math.tan(f)*((t*t*Math.sin(f)**2-1)/(t*t*(A+Math.cos(2*f))+2)),s=Math.asin(1/t),r=s,n=-1/0;for(let f=s;f<Math.PI/2;f+=5e-4){let h=o(f);h>n&&(n=h,r=f)}if(n<a)return null;let l=s,c=r;for(let f=0;f<60;f++){let h=(l+c)/2;o(h)<a?l=h:c=h}return(l+c)/2*(180/Math.PI)}function ta(t,e){let a=e*Math.PI/180,o=2/Math.tan(a)*((t*t*Math.sin(a)**2-1)/(t*t*(A+Math.cos(2*a))+2));return Math.atan(o)*180/Math.PI}var ut=(t,e)=>{let a=(t*Math.sin(e*Math.PI/180))**2;return(A+1)*a/((A-1)*a+2)};function ft(t,e,a,o,s,r,n){let l=(y,x)=>t[(x*e+y)*4],c=[],f=y=>typeof r=="function"?r(y):r;for(let y=o;y<=s;y+=5)for(let x=a-8;x>f(y);x--)if(l(y,x)>n){c.push([y+.5,x+.5+(l(y,x)-n)/(l(y,x)-l(y,x+1))]);break}let h=c.length,u=c.reduce((y,x)=>y+x[0],0),p=c.reduce((y,x)=>y+x[1],0),m=c.reduce((y,x)=>y+x[0]*x[0],0),M=c.reduce((y,x)=>y+x[0]*x[1],0),g=(h*M-u*p)/(h*m-u*u),E=(p-g*u)/h,z=Math.round((o+s)/2),T=Math.round((f(z)+g*(z+.5)+E)/2);return{angle:Math.atan(g)*180/Math.PI,n:h,rho2:T>0&&T<a?l(z,T):NaN}}async function dt(t,{M:e=2,theta:a=10}={}){let o=We(e,a);if(!o)return null;let s=260,r=170,n=Re(t,{nx:s,ny:r}),l=20,c=30,f=new Uint8Array(s*r);for(let T=l-4;T<l;T++)for(let y=c;y<s;y++)f[T*s+y]=1;n.setMask(f,s-c),n.setFlow({mode:"ns",M:e,mu:0,tilt:-a*Math.PI/180}),n.reset();let h=Math.tan((o-a)*Math.PI/180),u=Math.min(s-c-10,(r-l-14)/h),p=Math.round(c+.4*u),m=Math.round(c+.9*u),M=2*s/(e*Math.cos(a*Math.PI/180));for(;n.time<M;)n.step(50),n.macro(),n.read(0,0,1,1),await ea();n.macro();let g=n.read();if(n.dispose(),!g)return null;let E=ut(e,o),z=ft(g,s,r,p,m,l,(1+E)/2);return{M:e,theta:a,beta:o,measured:z.angle+a,points:z.n,rho2:E,rho2Measured:z.rho2}}var S=t=>document.getElementById(t),w=(t,e=0)=>Number(t).toLocaleString("es-ES",{minimumFractionDigits:e,maximumFractionDigits:e}),wt=t=>{var e;return((e=window.mw54i18n)==null?void 0:e.t(t))??t};addEventListener("mw54:lang",()=>{try{xa()}catch{}});var he=(t,e,a)=>{let o=Math.min(1,Math.max(0,(a-t)/(e-t)));return o*o*(3-2*o)},na=9.80665,Se={hawk:{name:"Hawk 1:7 con MW54",glb:"../assets/mw54.glb",S:.34,m:7.5,AR:5.3,e:.8,cd0:.03,peak:1,sup:1,maxM:.3,step:.005,engines:1,thrust:()=>.054,h:()=>.1,note:"Una maqueta de 2 m vuela a menos de 300 km/h: el aire es incompresible y la resistencia la ponen el roce y la que induce la sustentaci\xF3n."},sr71:{name:"SR-71 Blackbird",glb:"../sr71/sr71.glb",S:167,m:5e4,AR:1.7,e:.7,cd0:.011,peak:2.4,sup:1.55,maxM:3.3,engines:2,thrust:t=>it(t,1).thrust,h:t=>it(t,1).h,note:"Ala en delta muy fina y aristas a lo largo del morro: a Mach 3,2 el cono de Mach se cierra a 18\xB0 y la temperatura de remanso pasa de 400 \xB0C."},f22:{name:"F-22 Raptor",glb:"../f22/f22.glb",S:78,m:29e3,AR:2.4,e:.75,cd0:.016,peak:2.3,sup:1.6,maxM:2.25,engines:2,thrust:t=>rt(t,1).thrust,h:t=>rt(t,1).h,note:"Ala en diamante de 42\xB0 de flecha: vuela en supercrucero, a Mach 1,5 o m\xE1s sin postquemador."},f14:{name:"F-14 Tomcat",glb:"../f14/f14.glb",S:52.5,m:27e3,AR:7.3,e:.8,cd0:.02,peak:2.5,sup:1.7,maxM:2.34,engines:2,thrust:t=>De(t,1).thrust,h:t=>De(t,1).h,sweep:t=>De(t,1).sweep,note:"El ala barre de 20\xB0 a 68\xB0: abierta da alargamiento para despegar de un portaaviones; cerrada esconde el ala dentro del cono de Mach."},sr72:{name:"SR-72 (concepto)",glb:"../sr72/sr72.glb",S:90,m:35e3,AR:1.3,e:.65,cd0:.01,peak:2.2,sup:1.4,maxM:6,engines:2,thrust:t=>nt(t,1).thrust,h:t=>nt(t,1).h,note:"Cuerpo sustentador en punta de flecha: por encima de Mach 5 el choque se pega al cuerpo y el aire se calienta tanto que la qu\xEDmica del aire empieza a contar."}};function Ha(t){let e,a;t<11?(e=288.15-6.5*t,a=101325*(e/288.15)**5.2559):t<20?(e=216.65,a=22632*Math.exp(-na*(t-11)*1e3/(287.05*e))):(e=216.65+(t-20),a=5474.9*(e/216.65)**-34.163);let o=a/(287.05*e);return{T:e,p:a,rho:o,a:Math.sqrt(1.4*287.05*e),mu:1458e-9*e**1.5/(e+110.4)}}function Ca(t,e){let a=e<.8?1:e<1.05?1+(t.peak-1)*he(.8,1.05,e):t.sup+(t.peak-t.sup)*Math.exp(-(e-1.05)*1.6),o=t.AR;t.sweep&&(o=t.AR*(Math.cos(t.sweep(e)*Math.PI/180)/Math.cos(20*Math.PI/180))**2);let s=1/(Math.PI*t.e*o),r=e<1?s:Math.max(s,Math.sqrt(e*e-1)/4);return{cd0:t.cd0*a,K:r,AR:o}}function gt(t,e){let a=t.h(e),o=Ha(a),s=Math.max(e,.02)*o.a,r=.5*o.rho*s*s,l=t.m*na/(r*t.S),{cd0:c,K:f,AR:h}=Ca(t,e),u=c+f*l*l,p=r*t.S*u,m=t.engines*t.thrust(e)*1e3,M=t.S**.5*2.2;return{h:a,air:o,V:s,q:r,CL:l,CD:u,cd0:c,Di:r*t.S*f*l*l,D:p,LD:l/u,thrust:m,AR:h,T0:o.T*(1+.2*e*e),Re:o.rho*s*M/o.mu,mu:e>1?Math.asin(1/e):null}}function Fa(t){return t<.3?["Incompresible","El aire apenas cambia de densidad: se aparta antes de llegar y rodea el avi\xF3n."]:t<.8?["Subs\xF3nico","El aire se comprime un poco; las perturbaciones viajan por delante del avi\xF3n y el flujo se prepara para pasar."]:t<1.2?["Trans\xF3nico","Sobre el ala ya hay zonas supers\xF3nicas que acaban en choques: la resistencia de onda sube de golpe."]:t<5?["Supers\xF3nico","El aire de delante no sabe que llega el avi\xF3n: lo cruza el cono de Mach y ah\xED se comprime y se calienta de golpe."]:["Hipers\xF3nico","El choque se pega al cuerpo y la capa de aire comprimido es tan caliente que el calor manda sobre la forma."]}var B=new Vt({antialias:!0,powerPreference:"high-performance"});B.setPixelRatio(Math.min(devicePixelRatio,2));B.outputColorSpace=kt;B.toneMapping=Rt;S("view").appendChild(B.domElement);Xt(B);var X=new Ee;X.background=new le(855826);X.environment=new Ot(B).fromScene(new Qt,.04).texture;X.environmentIntensity=.7;var ra=new Bt(16777215,2.2);ra.position.set(30,50,20);X.add(ra,new jt(12374783,2762274,.5));var Y=new zt(32,1,.01,2e3),fe=new _t(Y,B.domElement);fe.enableDamping=!0;var Ne=null,ia=new Ct({transparent:!0,depthWrite:!1,side:Le,blending:Xe,uniforms:{uColor:{value:new le(16751184)},uAlpha:{value:0}},vertexShader:"varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = uv.y; vec4 p = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",fragmentShader:"uniform vec3 uColor; uniform float uAlpha; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(1. - abs(dot(vN, vV)), 2.); float fade = smoothstep(0., .25, vT) * smoothstep(1., .55, vT); gl_FragColor = vec4(uColor * (0.25 + 1.4 * rim), uAlpha * (0.25 + rim) * fade); }"}),ht=new Fe(new Nt(1,1,96,1,!0),ia),Ge=new Dt;Ge.add(ht);X.add(Ge);var Oe=matchMedia("(max-width: 760px)").matches,_e=Oe?900:2200,ke=6,Ae=new Ht,$e=new Float32Array(_e*ke*2*3),Ie=new Float32Array(_e*ke*2*3);Ae.setAttribute("position",new at($e,3));Ae.setAttribute("color",new at(Ie,3));var sa=new Wt(Ae,new Pt({vertexColors:!0,transparent:!0,opacity:.85,depthWrite:!1,blending:Xe}));sa.frustumCulled=!1;X.add(sa);var za=Array.from({length:_e},()=>[Math.random(),Math.random()*2-1,Math.random()*2-1]),J=null,R=null,ve=null,ue=72;function la(t,e){let a=new Float32Array(ue),o=new Float32Array(ue),s=(e.min.y+e.max.y)/2,r=(e.min.z+e.max.z)/2,n=e.max.x-e.min.x,l=new te;t.traverse(f=>{if(!f.isMesh)return;let h=f.geometry.attributes.position,u=Math.max(1,Math.floor(h.count/6e3));for(let p=0;p<h.count;p+=u){l.fromBufferAttribute(h,p).applyMatrix4(f.matrixWorld);let m=Math.min(ue-1,Math.max(0,Math.floor((l.x-e.min.x)/n*ue)));a[m]=Math.max(a[m],Math.abs(l.y-s)),o[m]=Math.max(o[m],Math.abs(l.z-r))}});let c=f=>{let h=n/ue*.47,u=Array.from(f);for(let p=1;p<ue;p++)u[p]=Math.max(u[p],u[p-1]-h);for(let p=ue-2;p>=0;p--)u[p]=Math.max(u[p],u[p+1]-h);return u.map((p,m)=>{let M=u.slice(Math.max(0,m-3),m+4);return Math.max(u[m],M.reduce((g,E)=>g+E,0)/M.length)})};return{hy:c(a),hz:c(o),cy:s,cz:r}}var C=0,oe={},mt=new le(8368895),aa=new le(16777215),Da=new le(16747068);function ca(t,e){for(let a of t.userData.sweepers??[])a.obj.quaternion.copy(a.rest).multiply(new St().setFromAxisAngle(a.axis,-(e-20)*a.sign*Math.PI/180));t.updateMatrixWorld(!0)}var je=null,pt=0,pe=null;async function ua(t){let e=Se[t],a=++pt;if(document.querySelectorAll("[data-plane]").forEach(m=>m.toggleAttribute("aria-pressed",m.dataset.plane===t)),S("loading").hidden=!1,!oe[t]){let m=await Kt(e.glb,"../assets/draco/");m.scene.traverse(g=>{!g.isMesh||!(g.material.transmission>0)||(g.material.opacity=Math.min(g.material.opacity,1-.55*g.material.transmission),g.material.transmission=0,Object.assign(g.material,{transparent:!0,depthWrite:!1}))}),m.scene.traverse(g=>{/^tren/.test(g.name)&&(g.visible=!1)});let M=[];m.scene.traverse(g=>{let E=g.userData;E.control==="sweep"&&E.hinge&&M.push({obj:g,rest:g.quaternion.clone(),axis:new te(E.hinge[0],E.hinge[2],-E.hinge[1]).normalize(),sign:E.sign??1})}),m.scene.userData.sweepers=M,oe[t]=m.scene}if(a!==pt)return;let o=oe[t],s=Math.min(e.maxM,t==="hawk"?.15:Math.max(.85,e.maxM*.8));e.sweep&&ca(o,e.sweep(s)),X.add(o),o.updateMatrixWorld(!0);let r=new tt().setFromObject(o),n=r.max.x-r.min.x,l=Zt(X,n),c=J?oe[J]:null;if(c&&c!==o&&(c.visible=!1),await Yt(B,X,Y,{ready:Promise.resolve(),target:null}),c&&c!==o&&(c.visible=!0),a!==pt){X.remove(o,l.fill,l.rim);return}c&&c!==o&&X.remove(c),Ne&&X.remove(Ne.fill,Ne.rim),Ne=l,J=t,R=r,ve=la(o,R),je=e.sweep?e.sweep(s):null,S("loading").hidden=!0,Y.near=n/200,Y.far=n*60,Y.updateProjectionMatrix();let f=R.getCenter(new te),h=c?Y.position.clone().sub(fe.target).normalize():new te(-1.1,.55,1.25).normalize(),u={target:f.clone(),pos:f.clone().add(h.multiplyScalar(new te(-1.1,.55,1.25).length()*n*1.25))};c?pe={t0:performance.now(),from:{target:fe.target.clone(),pos:Y.position.clone()},to:u}:(fe.target.copy(u.target),Y.position.copy(u.pos)),fe.minDistance=n*.6,fe.maxDistance=n*6;let p=S("mach");p.max=e.maxM,p.step=e.step??.01,yt(Math.min(e.maxM,t==="hawk"?.15:Math.max(.85,e.maxM*.8))),xa(),de==="tunel"&&Ve(!0)}function yt(t){C=Number(t),S("mach").value=C,Pa()}function Pa(){let t=Se[J];if(t.sweep&&oe[J]){let n=t.sweep(C);(je===null||Math.abs(n-je)>.5)&&(ca(oe[J],n),R=new tt().setFromObject(oe[J]),ve=la(oe[J],R),je=n)}let e=gt(t,C),[a,o]=Fa(C);S("regime").innerHTML=`<b>${a}</b> \xB7 ${o}`,S("machOut").textContent=w(C,C<1?2:1);let s=[["Altitud",`${w(e.h,(e.h<1,1))} km`],["Velocidad",`${w(e.V*3.6)} km/h`],["Sonido a esa altura",`${w(e.air.a)} m/s \xB7 ${w(e.air.T-273.15)} \xB0C`],["Densidad del aire",`${w(e.air.rho,3)} kg/m\xB3`],["Presi\xF3n din\xE1mica",`${w(e.q/1e3,1)} kPa`],["Temperatura de remanso",`${w(e.T0-273.15)} \xB0C`],["Cono de Mach",e.mu?`${w(e.mu*180/Math.PI,1)}\xB0 de semi\xE1ngulo`:"no hay: subs\xF3nico"],["Reynolds",`${(e.Re/1e6).toLocaleString("es-ES",{maximumFractionDigits:e.Re>1e7?0:1})} millones`],["CL para vuelo nivelado",w(e.CL,3)],["CD (forma + onda / inducida)",`${w(e.cd0,4)} / ${w(e.CD-e.cd0,4)}`],["Finura L/D",w(e.LD,1)],["Resistencia",e.D>2e3?`${w(e.D/1e3,1)} kN`:`${w(e.D,1)} N`],["Empuje disponible",e.thrust>2e3?`${w(e.thrust/1e3,1)} kN`:`${w(e.thrust,1)} N`]];t.sweep&&s.splice(8,0,["Flecha del ala",`${w(t.sweep(C))}\xB0 \xB7 alargamiento ${w(e.AR,1)}`]),S("data").innerHTML=s.map(([n,l])=>`<dt>${n}</dt><dd>${l}</dd>`).join(""),S("note").textContent=t.note;let r=e.thrust-e.D;if(S("verdict").innerHTML=e.CL>1.4?"<b>Demasiado lento:</b> el ala no da la sustentaci\xF3n que pide el peso.":r<0?`<b>No llega:</b> le faltan ${e.D-e.thrust>2e3?w((e.D-e.thrust)/1e3,1)+" kN":w(e.D-e.thrust,1)+" N"} de empuje para sostener este Mach.`:`<b>Vuela:</b> le sobran ${r>2e3?w(r/1e3,1)+" kN":w(r,1)+" N"} de empuje para acelerar o subir.`,R){let l=(R.max.x-R.min.x)*1.6,c=e.mu??0;ia.uniforms.uAlpha.value=e.mu?.3:0,ht.scale.set(Math.tan(c)*l,l,Math.tan(c)*l),ht.position.set(0,-l/2,0),Ge.position.set(R.max.x,(R.min.y+R.max.y)/2,(R.min.z+R.max.z)/2),Ge.rotation.set(0,0,-Math.PI/2)}Mt(),de==="tunel"&&(ma(),pa())}var fa=Oe?{nx:256,ny:128}:{nx:384,ny:192},de="3d",$=null,da="perfil",ge=0,vt=4,Ue=0,Wa=0,Te=new Ce;function ma(){let t=$.flow.chord;if(C<.3){let a=Math.max(.515,.5+.24*t/1200);$.setFlow({mode:"lbm",M:C,U:.08,tau:a,cs:.15}),Ue=.08*t/((a-.5)/3)}else Ue=5e3,$.setFlow({mode:"ns",M:C,mu:C*t/Ue})}function pa(){let t=$.flow.mode==="ns",e=S("field3");e.textContent=t?"Choques":"Remolinos",e.dataset.field=t?"3":"2",ge>=2&&(ge=t?3:2),document.querySelectorAll("[data-field]").forEach(a=>a.toggleAttribute("aria-pressed",Number(a.dataset.field)===ge))}function Ve(t){if(!$||!J)return;let{mask:e,chord:a,scale:o}=lt(B,oe[J],R,{...fa,alpha:vt,cut:da});$.setMask(e,a,o),ma(),t&&$.reset(),pa()}var Na=["<b>Velocidad</b> \xB7 azul, m\xE1s lento que el aire libre; oscuro, igual; naranja, m\xE1s r\xE1pido.","<b>Presi\xF3n</b> (Cp) \xB7 naranja, el aire se frena y aprieta; azul, succi\xF3n. La diferencia entre arriba y abajo es la sustentaci\xF3n.","<b>Remolinos</b> (vorticidad) \xB7 el aire que gira: la capa l\xEDmite que se despega y la estela que deja el avi\xF3n.","<b>Choques</b> (schlieren num\xE9rico) \xB7 donde la densidad cambia de golpe: el choque del morro y los choques oblicuos donde la superficie se mete en el aire, y los abanicos de expansi\xF3n de Prandtl-Meyer, m\xE1s difusos, donde se aparta."];function bt(){let t=$.forces(),e=gt(Se[J],C),a=$.flow.mode==="ns",o=$.time*(a?C:$.flow.U)/$.flow.chord;S("tunnelInfo").innerHTML=`${Na[ge]} Corte 2D: es como un ala (o un fuselaje) infinitamente ancha con esta forma; las puntas y el flujo de un lado a otro no est\xE1n.${a?" La superficie corta las celdas de la malla como corta la forma real (celdas cortadas), as\xED que los choques salen con el \xE1ngulo de la forma lisa.":""}`;let s=[["M\xE9todo",a?"Navier-Stokes compresible \xB7 vol\xFAmenes finitos HLL":"Navier-Stokes incompresible \xB7 Lattice Boltzmann D2Q9"],["Malla",`${$.nx} \xD7 ${$.ny} celdas \xB7 cuerda de ${$.flow.chord}`],["Reynolds del t\xFAnel",`${w(Ue)} (el avi\xF3n real: ${w(e.Re/1e6)} millones)`],["Tiempo simulado",`${w(o,1)} cuerdas recorridas`]];if(t&&s.push(["Cl / Cd del corte (por presi\xF3n)",`${w(t.cl,2)} / ${w(t.cd,3)}`]),a&&C>1){let r=We(C,10);s.push(["Ondas de Mach (\u03BC = asen 1/M)",`${w(Math.asin(1/C)*180/Math.PI,1)}\xB0`]),s.push(["Choque que desv\xEDa 10\xB0 (\u03B8-\u03B2-M)",r?`\u03B2 = ${w(r,1)}\xB0 \xB7 densidad \xD7 ${w(ut(C,r),2)}`:"se separa: choque curvo delante"])}S("tunnelData").innerHTML=s.map(([r,n])=>`<dt>${r}</dt><dd>${n}</dd>`).join("")}var Be=!1;function ha(t){let e=Math.min(devicePixelRatio,2);t.width=t.clientWidth*e,t.height=t.clientHeight*e;let a=t.getContext("2d");return a.setTransform(e,0,0,e,0,0),a.clearRect(0,0,t.clientWidth,t.clientHeight),a.font="10px ui-monospace, Menlo, monospace",[a,t.clientWidth,t.clientHeight]}function $a(t){let[e,a,o]=ha(S("sodChart")),s=n=>8+n*(a-16),r=n=>o-18-n/1.05*(o-30);e.strokeStyle="#ff8a3c",e.lineWidth=1.5,e.beginPath(),t.x.forEach((n,l)=>l?e.lineTo(s(n),r(t.exact[l])):e.moveTo(s(n),r(t.exact[l]))),e.stroke(),e.fillStyle="#7fb2ff",t.x.forEach((n,l)=>{l%4===0&&e.fillRect(s(n)-1,r(t.sim[l])-1,2.2,2.2)}),e.fillStyle="#8b939c",e.fillText(wt("Sod \xB7 densidad en t = 0,2"),8,12),e.fillText("x 0",8,o-4),e.fillText("1",a-14,o-4)}function Ia(t,e){let[a,o,s]=ha(S("betaChart")),r=Math.asin(1/t)*180/Math.PI,n=[];for(let u=r;u<=90;u+=.25)n.push([ta(t,u),u]);let l=Math.max(...n.map(u=>u[0]))*1.08,c=u=>8+u/l*(o-16),f=u=>s-18-(u-r)/(90-r)*(s-30);a.strokeStyle="#ffffff55",a.lineWidth=1.2,a.beginPath(),n.forEach(([u,p],m)=>m?a.lineTo(c(u),f(p)):a.moveTo(c(u),f(p))),a.stroke();let h=(u,p,m,M)=>{a.beginPath(),a.arc(c(u),f(p),M?5:3,0,Math.PI*2),M?(a.strokeStyle=m,a.lineWidth=1.5,a.stroke()):(a.fillStyle=m,a.fill())};h(e.theta,e.beta,"#ff8a3c",!0),h(e.theta,e.measured,"#7fb2ff",!1),a.fillStyle="#8b939c",a.fillText(wt(`\u03B8-\u03B2-M a Mach ${w(t,1)} \xB7 \u03B2 seg\xFAn \u03B8`),8,12),a.fillText("\u03B8 0",8,s-4),a.fillText(`${w(l,0)}\xB0`,o-24,s-4)}async function ja(){if(Be)return;Be=!0;let t=S("checkRun");t.disabled=!0,S("checkOut").textContent="Corriendo el tubo de Sod\u2026";try{let e=await ct(B);if(!e){S("checkOut").textContent="Esta GPU no deja leer texturas de coma flotante: no se puede comparar.";return}$a(e);let a=C>=1.5&&C<=6?C:2;S("checkOut").textContent=`Corriendo el choque oblicuo a Mach ${w(a,1)}\u2026`;let o=await dt(B,{M:a,theta:10});Ia(a,o),S("checkOut").innerHTML=`<b>Sod:</b> error medio de densidad ${w(e.l1*100,2)} % \xB7 choque en ${w(e.shock/e.x.length,3)} (exacto ${w(e.shockExact/e.x.length,3)}).<br><b>Choque oblicuo a Mach ${w(a,1)}:</b> \u03B2 medido ${w(o.measured,1)}\xB0 frente a ${w(o.beta,1)}\xB0 de la teor\xEDa; densidad \xD7 ${w(o.rho2Measured,3)} frente a \xD7 ${w(o.rho2,3)}.`}finally{Be=!1,t.disabled=!1}}function va(t){t==="tunel"&&!$&&($=Re(B,fa)),de=t,document.querySelectorAll("[data-view]").forEach(e=>e.toggleAttribute("aria-pressed",e.dataset.view===de)),S("tunnel").hidden=de!=="tunel",fe.enabled=de==="3d",de==="tunel"&&(Ve(!0),bt())}st(B)?(document.querySelectorAll("[data-view]").forEach(t=>t.addEventListener("click",()=>va(t.dataset.view))),document.querySelectorAll("[data-cut]").forEach(t=>t.addEventListener("click",()=>{da=t.dataset.cut,document.querySelectorAll("[data-cut]").forEach(e=>e.toggleAttribute("aria-pressed",e===t)),Ve(!0)})),document.querySelectorAll("[data-field]").forEach(t=>t.addEventListener("click",()=>{ge=Number(t.dataset.field),document.querySelectorAll("[data-field]").forEach(e=>e.toggleAttribute("aria-pressed",e===t)),bt()})),S("alpha").addEventListener("input",t=>{vt=Number(t.target.value),S("alphaOut").textContent=`${vt}\xB0`,Ve(!1)}),S("checkRun").addEventListener("click",ja)):document.querySelector(".views").hidden=!0;new URLSearchParams(location.search).has("prueba")&&(window.__tunel={createTunnel:Re,silhouette:lt,checkSod:ct,checkOblique:dt,obliqueBeta:We,shockFit:ft,renderer:B,THREE:ot,model:()=>oe[J],box:()=>R});function Ua(){Be||$.step($.flow.mode==="ns"?Oe?3:6:Oe?6:12),$.macro(),B.getDrawingBufferSize(Te);let t=$.nx/$.ny,e=Math.min(Te.x,Te.y*t),a=e/t;$.render(ge,[(Te.x-e)/2,(Te.y-a)/2,e,a]),++Wa%40===0&&bt()}function Ba(t){if(!R)return;let e=R.max.x-R.min.x,a=R.max.z-R.min.z,o=(R.min.y+R.max.y)/2,s=(R.min.z+R.max.z)/2,r=R.max.x+e*.6,n=R.min.x-e*1.2,l=Math.max(a,e*.5)*.75,c=C>1?Math.tan(Math.asin(1/C)):0,f=e*(.25+.35*Math.min(C,3)),h=e*.025*(1+Math.min(C,3)*.3),u=new le;for(let p=0;p<_e;p++){let[m,M,g]=za[p],E=o+M*l*.55,z=s+g*l,T=r-((m*(r-n)+t*f)%(r-n)+(r-n))%(r-n);for(let y=0;y<ke;y++)for(let x=0;x<2;x++){let j=T+(y+x)*h,I=R.max.x-j,ne=Math.hypot(E-o,z-s),G=C>1?I>0?he(-e*.05,e*.05,I*c-ne):0:1,i=G>.5,F=E,L=z,P=0;if(G>0&&ve){let re=(j-R.min.x)/e*ue-.5,ee=Math.floor(re),Q=re-ee,U=(ie,xe)=>ie[Math.min(ue-1,Math.max(0,xe))],V=he(-e*.25,0,j-R.min.x)*he(e*.15,0,j-R.max.x),K=(U(ve.hy,ee)*(1-Q)+U(ve.hy,ee+1)*Q+e*.012)*V,me=(U(ve.hz,ee)*(1-Q)+U(ve.hz,ee+1)*Q+e*.012)*V;if(K>1e-6&&me>1e-6){let ie=E-o,xe=z-s,ye=Math.max(.001,Math.hypot(ie/K,xe/me)),b=Math.sqrt(ye*ye+1)/ye;F=E+ie*(b-1)*G,L=z+xe*(b-1)*G,P=Math.min(1,(b-1)*2.2)*G}}let W=((p*ke+y)*2+x)*3;$e[W]=j,$e[W+1]=F,$e[W+2]=L;let Z=(1-y/ke)*he(n,n+e*.4,j)*he(r,r-e*.3,j);C>1?u.copy(i?Da:mt).lerp(aa,i?P*.5:0):u.copy(mt).lerp(P>.35?aa:mt,Math.min(1,P*1.4)),Ie[W]=u.r*Z,Ie[W+1]=u.g*Z,Ie[W+2]=u.b*Z}}Ae.attributes.position.needsUpdate=!0,Ae.attributes.color.needsUpdate=!0}var qe=S("chart"),H=qe.getContext("2d"),ce=null;function xa(){let t=Se[J],e=120,a=Array.from({length:e+1},(o,s)=>{let r=Math.max(t.maxM*.08,t.maxM*s/e),n=gt(t,r);return[r,Math.min(n.LD,25),n.D]});ce={pts:a,maxLD:Math.max(...a.map(o=>o[1]))*1.1,maxD:Math.max(...a.map(o=>o[2]))*1.1,maxM:t.maxM},Mt()}function Mt(){if(!ce)return;let t=Math.min(devicePixelRatio,2),e=qe.clientWidth,a=qe.clientHeight;qe.width=e*t,qe.height=a*t,H.setTransform(t,0,0,t,0,0),H.clearRect(0,0,e,a);let o=r=>8+(e-16)*r/ce.maxM,s=(r,n,l)=>{H.beginPath(),ce.pts.forEach(([c,f,h],u)=>{let p=r===1?f:h,m=a-18-(a-30)*p/n;u?H.lineTo(o(c),m):H.moveTo(o(c),m)}),H.strokeStyle=l,H.lineWidth=1.6,H.stroke()};H.strokeStyle="#ffffff14",H.beginPath(),H.moveTo(8,a-18),H.lineTo(e-8,a-18),H.stroke(),ce.maxM>1&&(H.setLineDash([3,3]),H.beginPath(),H.moveTo(o(1),6),H.lineTo(o(1),a-18),H.stroke(),H.setLineDash([])),s(1,ce.maxLD,"#7fb2ff"),s(2,ce.maxD,"#ff8a3c"),H.fillStyle="#e9ecef",H.beginPath(),H.arc(o(C),a-18,3.5,0,Math.PI*2),H.fill(),H.font="10px ui-monospace, Menlo, monospace",H.fillStyle="#8b939c",H.fillText("Mach 0",8,a-4),H.fillText(wt(w(ce.maxM,1)),e-30,a-4),ce.maxM>1&&H.fillText("1",o(1)-3,a-4)}function Et(){let t=S("view"),e=t.clientWidth,a=t.clientHeight;B.setSize(e,a),Y.aspect=e/a,Y.updateProjectionMatrix(),Mt(),de==="3d"&&B.render(X,Y)}addEventListener("resize",Et);visualViewport==null||visualViewport.addEventListener("resize",Et);document.querySelectorAll("[data-plane]").forEach(t=>t.addEventListener("click",()=>ua(t.dataset.plane)));S("mach").addEventListener("input",t=>yt(t.target.value));var Ga=new Gt;function wa(){if(de==="tunel")Ua();else{let t=Ga.getElapsedTime();if(Ba(t),pe){let e=he(0,1,(performance.now()-pe.t0)/800);fe.target.lerpVectors(pe.from.target,pe.to.target,e),Y.position.lerpVectors(pe.from.pos,pe.to.pos,e),e>=1&&(pe=null)}fe.update(),B.render(X,Y)}requestAnimationFrame(wa)}Et();var oa=new URLSearchParams(location.search).get("avion");await ua(Se[oa]?oa:"sr71");var xt=new URLSearchParams(location.search);xt.has("mach")&&yt(Math.min(Number(S("mach").max),Math.max(Number(S("mach").min),Number(xt.get("mach")))));xt.get("vista")==="tunel"&&st(B)&&va("tunel");wa();
