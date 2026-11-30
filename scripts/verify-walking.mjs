import assert from "node:assert/strict";
import { nextFootstep, walkingGait } from "../src/walking-gait.js";

function simulate({
  fps = 60,
  latency = 0,
  leaving = false,
  skip = false,
  resumeAt = 2.8,
} = {}) {
  const duration = leaving ? 3.8 : 4.8;
  const sounds = [];
  let lastFootfall = -1;
  for (let frame = 0; frame <= duration * fps; frame++) {
    const elapsed = frame / fps;
    if (skip && elapsed > 0.8 && elapsed < resumeAt) continue;
    const progress = leaving ? 1 - elapsed / duration : elapsed / duration;
    const step = nextFootstep({
      progress,
      elapsed,
      duration,
      leaving,
      latency,
      lastFootfall,
    });
    if (!step) continue;
    lastFootfall = step.index;
    if (!step.intensity) continue;
    const heard = elapsed + step.delay + latency;
    sounds.push({ ...step, elapsed, heard });
    assert.ok(step.delay >= 0, "No sound is scheduled in the past");
    const contactProgress = leaving ? 1 - heard / duration : heard / duration;
    const gait = walkingGait(contactProgress, heard);
    assert.ok(gait.weight > 0, "No steps during the stationary head turn");
    // Delayed hardware output must still meet the bottom of the camera bob.
    assert.ok(
      Math.abs(Math.cos(gait.stride * 2) + 1) < 0.006,
      `The audible step at ${heard.toFixed(3)}s must land on a head dip`,
    );
  }
  assert.equal(
    new Set(sounds.map(({ index }) => index)).size,
    sounds.length,
    "Repeated draws cannot duplicate a footstep",
  );
  return sounds;
}

for (const fps of [24, 60, 120]) {
  for (const latency of [0, 0.045, 0.16]) {
    const sounds = simulate({ fps, latency });
    assert.equal(
      sounds[0].index,
      0,
      "The first footstep must never be skipped",
    );
    assert.ok(
      Math.abs(sounds[0].heard - 0.5 / 1.9) < 0.012,
      "The first step must meet the first dip, rather than arrive 0.53s later",
    );
    assert.equal(sounds.length, 7, "Every approach footfall is audible");
    simulate({ fps, latency, leaving: true });
  }
}
const stalled = simulate({ skip: true });
simulate({ skip: true, latency: 0.16, resumeAt: 2.88 });
for (let resumeAt = 0.91; resumeAt < 3.3; resumeAt += 0.037) {
  for (const latency of [0, 0.045, 0.16])
    simulate({ skip: true, latency, resumeAt });
}
assert.ok(
  stalled.every(({ elapsed, heard }) => heard >= elapsed),
  "A stalled frame cannot replay old steps",
);
assert.equal(walkingGait(0.3, 1, false).weight, 0, "Still camera has no bob");
assert.equal(walkingGait(0, 0).weight, 0, "The room starts at rest");
assert.equal(
  walkingGait(0.9, 4.4).weight,
  0,
  "Arrival head turn is stationary",
);
assert.equal(
  nextFootstep({ progress: 1, elapsed: 0, duration: 0 }),
  null,
  "Immediate reduced-motion transitions have no footsteps",
);
console.log(
  "Walking sync passed: first step, every head dip, approach/return, 24/60/120fps, device latency, duplicate frames, stalls and still-camera arrival.",
);
