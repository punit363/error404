export const FOOTFALL_RATE = 1.9;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function smoothstep(value, min, max) {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
}

// One phase drives both the camera's two footfalls per stride and their sound.
export function walkingGait(progress, elapsed, enabled = true) {
  const walk = smoothstep(progress, 0, 0.78);
  const weight = enabled
    ? smoothstep(walk, 0, 0.1) * (1 - smoothstep(walk, 0.82, 1))
    : 0;
  return { walk, weight, stride: elapsed * Math.PI * FOOTFALL_RATE };
}

export function nextFootstep({
  progress,
  elapsed,
  duration,
  leaving = false,
  latency = 0,
  lastFootfall = -1,
}) {
  if (!(duration > 0)) return null;
  const outputDelay = Number.isFinite(latency) ? clamp(latency, 0, 0.5) : 0;
  // Schedule on the audio clock slightly ahead of the next render frame.
  // Compensate reported device latency so the audible heel meets the dip.
  const index = Math.floor(
    (elapsed + outputDelay + 0.06) * FOOTFALL_RATE - 0.5,
  );
  if (index < 0 || index <= lastFootfall) return null;
  const contact = (index + 0.5) / FOOTFALL_RATE;
  const contactProgress = clamp(
    progress + ((contact - elapsed) / duration) * (leaving ? -1 : 1),
    0,
    1,
  );
  const { weight } = walkingGait(contactProgress, contact);
  return {
    index,
    // Never replay missed footsteps after a stalled or background frame.
    intensity:
      contact < elapsed + outputDelay - 0.008 || weight < 0.0001
        ? 0
        : 0.5 + weight * 0.5,
    delay: Math.max(0, contact - elapsed - outputDelay),
  };
}
