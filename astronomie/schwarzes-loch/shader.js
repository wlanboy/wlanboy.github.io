export const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Verfolgt jeden Lichtstrahl von der Kamera rückwärts. Längen in Schwarzschildradien, Scheibe in der Ebene y = 0.
export const STRAHLEN = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 farbe;
uniform vec2 uGroesse;
uniform vec3 uKamera;
uniform mat3 uBlick;       // Spalten: rechts, oben, vorn
uniform float uBrennweite;
uniform float uMitte;      // Verschiebung des Bildes nach oben, Anteil der Höhe
uniform float uZeit;       // in rs/c
uniform float uTemperatur; // Farbtemperatur an der heißesten Stelle
uniform float uInnen, uAussen;
uniform bool uAblenkung, uDoppler, uScheibe;

const int SCHRITTE = 320;
const float PERIODE = 90.0;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 hash3(vec3 p) { return vec3(hash(p), hash(p + 17.3), hash(p + 41.7)); }

float rauschen(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y),
    mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * rauschen(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}

// Farbe eines schwarzen Körpers, Näherung nach Tanner Helland, hier linear und auf gleiche Helligkeit gebracht
vec3 schwarzkoerper(float kelvin) {
  float t = clamp(kelvin, 1000.0, 40000.0) / 100.0;
  vec3 c;
  c.r = t <= 66.0 ? 1.0 : 1.2929 * pow(t - 60.0, -0.1332);
  c.g = t <= 66.0 ? 0.39008 * log(t) - 0.63184 : 1.1299 * pow(t - 60.0, -0.0755);
  c.b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : 0.54321 * log(t - 10.0) - 1.19625);
  c = pow(clamp(c, 0.0, 1.0), vec3(2.2));
  return c / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.05);
}

vec3 sternlage(vec3 d, float dichte, float schwelle, float radius) {
  vec3 p = d * dichte, zelle = floor(p);
  vec3 z = hash3(zelle);
  if (z.x < schwelle) return vec3(0.0);
  vec3 ort = normalize(zelle + 0.25 + 0.5 * hash3(zelle + 7.0));
  // Liegt der Stern zu nah am Zellrand, würde er abgeschnitten
  vec3 rand = abs(ort * dichte - zelle - 0.5);
  if (max(rand.x, max(rand.y, rand.z)) > 0.5 - 2.5 * radius * dichte) return vec3(0.0);
  float a = length(d - ort) / radius;
  float hell = 0.25 + 3.0 * pow(z.y, 7.0);
  return schwarzkoerper(mix(3200.0, 14000.0, z.z * z.z)) * hell * exp(-a * a);
}

vec3 himmel(vec3 d) {
  float pixel = 1.0 / (uBrennweite * uGroesse.y);
  vec3 c = sternlage(d, 38.0, 0.86, max(0.0013, pixel));
  c += 0.5 * sternlage(d.zxy, 75.0, 0.82, max(0.0009, pixel));
  // Band einer Galaxis, gegen die Scheibe gekippt
  vec3 pol = normalize(vec3(0.45, 0.8, 0.35));
  float h = dot(d, pol);
  float band = exp(-h * h * 22.0);
  if (band > 0.01) {
    float wolken = fbm(d * 4.0 + 3.0);
    float staub = smoothstep(0.42, 0.66, fbm(d * 7.0 + 20.0)) * exp(-h * h * 120.0);
    c += band * (1.0 - 0.8 * staub) * wolken * wolken * mix(vec3(0.10, 0.13, 0.22), vec3(0.24, 0.17, 0.12), wolken);
  }
  return c;
}

// Gasstruktur. Innen läuft das Gas schneller um, ein festes Muster würde sich endlos aufwickeln.
// Darum werden zwei Muster mit begrenztem Alter ineinander überblendet.
float struktur(float r, float phi, float omega) {
  float summe = 0.0;
  for (int i = 0; i < 2; i++) {
    float phase = uZeit / PERIODE + 0.5 * float(i);
    float alter = (fract(phase) - 0.5) * PERIODE + 130.0;
    float w = phi - omega * alter;
    vec3 q = vec3(r * 2.6, 1.7 * cos(w), 1.7 * sin(w)) + 31.0 * float(i) + 7.0 * mod(floor(phase), 64.0);
    summe += fbm(q) * (1.0 - abs(2.0 * fract(phase) - 1.0));
  }
  return summe;
}

// Farbe und Deckkraft der Scheibe am Ort p. lz und energie sind Erhaltungsgrößen des Strahls.
vec4 scheibe(vec3 p, float lz, float energie) {
  float r = length(p.xz);
  if (r < uInnen || r > uAussen) return vec4(0.0);
  float omega = sqrt(0.5 / (r * r * r));
  // Strahlungsfluss nach Shakura & Sunyaev, Höchstwert auf 1 gebracht
  float fluss = pow(uInnen / r, 3.0) * (1.0 - sqrt(uInnen / r)) / 0.05667;
  // Verhältnis von empfangener zu abgestrahlter Frequenz: Doppler-Effekt und Rotverschiebung.
  // Der Strahl läuft rückwärts, deshalb hat der Drehimpuls des Photons das umgekehrte Vorzeichen.
  float g = uDoppler ? energie > 0.0 ? sqrt(1.0 - 1.5 / r) / (energie + omega * lz) : 1.0 : 1.0;
  float s = struktur(r, atan(-p.z, p.x), omega);
  float gas = smoothstep(0.18, 0.75, s);
  float rand = smoothstep(uInnen, uInnen + 0.25, r) * (1.0 - smoothstep(uAussen * 0.6, uAussen, r));
  float deckung = rand * mix(0.35, 0.97, gas);
  // Der Fluss fällt nach außen steil ab. Die Wurzel staucht den Umfang, damit auch der Außenbereich sichtbar bleibt.
  float hell = pow(fluss, 0.7) * (0.25 + 2.6 * gas * gas) * pow(g, 4.0);
  return vec4(schwarzkoerper(uTemperatur * pow(fluss, 0.25) * g) * hell * 1.5, deckung);
}

void main() {
  vec2 b = (uv - 0.5) * vec2(uGroesse.x / uGroesse.y, 1.0);
  b.y -= uMitte;
  vec3 n = normalize(uBlick * vec3(b, uBrennweite));
  vec3 p = uKamera, v = n;
  float r = length(p);
  float energie = 1.0;
  if (uAblenkung) {
    // Vom Bezugssystem des ruhenden Beobachters in Schwarzschild-Koordinaten
    float f = 1.0 - 1.0 / r;
    vec3 e = p / r;
    float radial = dot(n, e);
    v = n + e * radial * (sqrt(f) - 1.0);
    energie = sqrt(f);
  }
  vec3 L = cross(p, v);
  float k = uAblenkung ? -1.5 * dot(L, L) : 0.0;
  float weit = max(80.0, 2.0 * r);
  vec3 licht = vec3(0.0);
  float durch = 1.0;
  bool frei = false;

  vec3 a = k * p / pow(r, 5.0);
  for (int i = 0; i < SCHRITTE; i++) {
    float dt = r * mix(0.05, 0.12, smoothstep(4.0, 20.0, r));
    vec3 alt = p;
    v += 0.5 * dt * a;
    p += dt * v;
    r = length(p);
    a = k * p / pow(r, 5.0);
    v += 0.5 * dt * a;
    if (r < 1.005) break;
    // Gerade Strahlen: Ein Schritt kann den Horizont streifen, deshalb zählt der nächste Punkt der Strecke
    if (!uAblenkung) {
      float t = clamp(-dot(alt, v), 0.0, dt);
      if (length(alt + t * v) < 1.0) break;
    }
    if (uScheibe && alt.y * p.y < 0.0) {
      vec4 s = scheibe(mix(alt, p, alt.y / (alt.y - p.y)), L.y, energie);
      licht += durch * s.a * s.rgb;
      durch *= 1.0 - s.a;
      if (durch < 0.01) break;
    }
    if (r > weit && dot(p, v) > 0.0) { frei = true; break; }
  }
  if (frei) licht += durch * himmel(normalize(v));
  farbe = vec4(min(licht, vec3(60.0)), 1.0);
}`;

export const VERKLEINERN = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 farbe;
uniform sampler2D uBild;
uniform vec2 uPixel;
void main() {
  farbe = 0.25 * (texture(uBild, uv + uPixel * vec2(-1, -1)) + texture(uBild, uv + uPixel * vec2(1, -1))
                + texture(uBild, uv + uPixel * vec2(-1, 1)) + texture(uBild, uv + uPixel * vec2(1, 1)));
}`;

export const VERGROESSERN = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 farbe;
uniform sampler2D uBild;
uniform vec2 uPixel;
void main() {
  vec4 s = 4.0 * texture(uBild, uv);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    if (x == 0 && y == 0) continue;
    s += (x == 0 || y == 0 ? 2.0 : 1.0) * texture(uBild, uv + uPixel * vec2(x, y));
  }
  farbe = s / 16.0;
}`;

export const AUSGABE = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 farbe;
uniform sampler2D uBild, uSchein;
void main() {
  vec3 c = texture(uBild, uv).rgb + 0.025 * texture(uSchein, uv).rgb;
  c *= 0.8;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // filmische Kurve (ACES-Näherung)
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float korn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  farbe = vec4(c + korn / 255.0, 1.0);
}`;
