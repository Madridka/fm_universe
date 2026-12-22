uniform vec2 halfPitch;
uniform vec2 penaltyArea;
uniform vec2 goalArea;
uniform float lineWidth, circleRadius, spotRadius, cornerRadius, penaltySpot;

// Покрытие пикселя полосой краски. При сильном уменьшении сохраняем
// суммарную яркость тонкой линии даже между центрами двух пикселей.
float stroke(float d) {
  float pixel = max(length(vec2(dFdx(d), dFdy(d))), 0.0001);
  float width = max(lineWidth, pixel * 0.74);
  float covered = clamp(0.5 + (0.5 * width - abs(d)) / (pixel * 1.24), 0.0, 1.0);
  return covered * min(1.0, lineWidth / width);
}

float spot(vec2 p) {
  float d = length(p);
  return 1.0 - smoothstep(spotRadius, spotRadius + 0.7 * fwidth(d), d);
}

float paint(vec2 p) {
  vec2 infield = halfPitch - abs(p);
  float boundary = min(infield.x, infield.y);
  float mid = stroke(p.x) * step(0.0, infield.y);
  float center = max(stroke(length(p) - circleRadius), spot(p));

  // Здесь начало координат в середине ближайших ворот.
  vec2 box = vec2(infield.x, abs(p.y));
  float area = stroke(max(box.x - penaltyArea.x, box.y - penaltyArea.y));
  float small = stroke(max(box.x - goalArea.x, box.y - goalArea.y));
  vec2 fromSpot = box - vec2(penaltySpot, 0.0);
  float arc = stroke(length(fromSpot) - circleRadius) * step(penaltyArea.x, box.x);
  float corner = stroke(length(infield) - cornerRadius) * step(0.0, boundary);

  float ends = max(max(small, area), max(arc, spot(fromSpot))) * step(0.0, box.x);
  return max(max(mid, center), max(stroke(boundary), max(ends, corner)));
}
