export const pitch = {
  length: 105,
  width: 68,
  goalWidth: 7.32,
  goalHeight: 2.44,
  lineWidth: 0.12,
  penaltyArea: { depth: 16.5, width: 40.32 },
  goalArea: { depth: 5.5, width: 18.32 },
  penaltySpot: 11,
  spotRadius: 0.15,
  circleRadius: 9.15,
  cornerRadius: 1,
  runoff: { x: 6.5, z: 6 },
}

export const grass = {
  light: 0x598937,
  dark: 0x497932,
  dry: 0x8c7638,
  stripeWidth: pitch.length / 20,
  // Вектор поперёк полос в плоскости XZ. [0, 1] развернёт стрижку на 90°.
  mowingAxis: [1, 0] as const,
}
