uniform vec3 lightGrass, darkGrass, dryGrass;
uniform vec2 mowingAxis;
uniform float stripeWidth;
uniform bool showGrass, grassDetail, showMarkings;

// Вблизи камеры прослеживаем луч сквозь сантиметровый слой ворса.
// Каждая выборка описывает срез травы на своей высоте, верхушки тоньше оснований.
float pile(vec2 p) {
  vec3 eye = cameraPosition - vec3(p.x, 0.0, p.y);
  float strength = 0.71 * (1.0 - smoothstep(0.9, 3.8, length(eye)));
  if (strength <= 0.0) return 1.0;
  vec2 lean = textureLod(map, p / 8.0, 0.0).ba - 0.5;
  vec2 slope = eye.xz / max(eye.y, 0.2) + lean * 0.62;
  vec2 drift = 0.012 * slope / max(1.0, length(slope) / 5.0);
  float value = 0.46;
  for (int i = 0; i < 20; ++i) {
    float h = float(i) / 19.0;
    vec2 fiber = textureLod(map, (p + h * drift) / 1.76, 0.0).ba;
    float cover = smoothstep(0.41, 0.63, fiber.x - 0.39 * h);
    value = mix(value, 0.30 + h * 0.85 + fiber.y * 0.44, cover);
  }
  return mix(1.0, value * 1.08, strength);
}

// Каждый канал локальной текстуры хранит независимый слой.
// Разные масштабы и поворот скрывают повторение даже на плане сверху.
vec3 turf(vec2 p) {
  // Однотонный газон и самостоятельная разметка обходятся без выборок травы.
  if (!showGrass || !grassDetail) {
    float line = showMarkings ? paint(p) : 0.0;
    if (!showGrass && line <= 0.0) discard;
    vec3 base = showGrass ? mix(darkGrass, lightGrass, 0.5) : vec3(0.0);
    return mix(base, vec3(1.03, 1.04, 1.07), line);
  }
  vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
  float large = texture2D(map, q / 246.0).r - 0.5;
  float patchiness = texture2D(map, p / 73.1).r - 0.5;
  float tuft = texture2D(map, q / 28.7).r - 0.5;
  vec3 fine = texture2D(map, p / 8.0).rgb - 0.5;
  float blades = texture2D(map, q / 3.2).g - 0.5;
  float tips = texture2D(map, p / 0.85).g - 0.5;

  float cut = dot(p, mowingAxis) + 0.015 * tuft;
  float wave = sin(cut * 3.14159265 / stripeWidth);
  float edge = 0.017 + fwidth(wave) * 0.5;
  float band = smoothstep(-edge, edge, wave);
  vec3 grass = mix(darkGrass, lightGrass, band);
  grass *= 1.0 + 0.15 * large + 0.28 * patchiness + 0.46 * tuft
         + 0.5 * fine.r + 0.35 * fine.g + 0.7 * blades + 0.96 * tips;

  // Наиболее вытоптанные зоны — у ворот и вокруг центральной отметки.
  vec2 end = vec2(halfPitch.x - abs(p.x), p.y);
  vec2 wear = (end - vec2(1.0, 0.0)) / vec2(2.7, 4.7);
  float worn = exp(-dot(wear, wear)) + 0.25 * exp(-0.15 * dot(p, p));
  grass = mix(grass, dryGrass, worn * clamp(0.22 + 0.65 * patchiness + tuft + fine.r, 0.0, 0.65));

  vec2 border = abs(p) / halfPitch;
  float spill = 1.0 - smoothstep(0.72, 1.25, max(border.x, border.y));
  grass *= 0.64 + 0.36 * spill;
  float line = showMarkings ? paint(p + 0.008 * fine.rg + 0.009 * vec2(blades, tips)) : 0.0;
  float chalk = 0.98 + 0.20 * tuft + 0.36 * fine.r + 0.46 * blades + 0.63 * tips;
  vec3 surface = mix(grass, vec3(1.03, 1.04, 1.07) * chalk, line);
  return surface * pile(p);
}
