// Electrical contact snaps open/closed. Only the tiny tungsten filament keeps
// heat briefly after a cut; this never fades the illumination of the room.
const powerCuts = [
  [1.8, 1.92],
  [2.08, 2.26],
  [7.4, 7.49],
  [7.66, 7.99],
  [13.6, 14.13],
  [20.1, 20.23],
  [20.4, 20.49],
  [20.65, 21.3],
  [31.2, 31.28],
  [31.46, 31.64],
  [38.9, 39.08],
];

export function bulbStateAt(seconds) {
  const t = ((seconds % 41.5) + 41.5) % 41.5;
  const cut = powerCuts.find(([start, end]) => t >= start && t < end);
  if (!cut) return { power: 1, heat: 1 };
  const cooling = Math.max(0, 1 - (t - cut[0]) / 0.14);
  // A faint local filament catches just before the contact restores power.
  const ignition = Math.max(0, 1 - (cut[1] - t) / 0.028) * 0.35;
  return { power: 0, heat: Math.max(cooling * cooling, ignition) };
}
