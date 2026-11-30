const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Original, generated sounds: no recordings, requests or background timers.
export function createBasementAudio({ onStateChange } = {}) {
  let context;
  let master;
  let draft;
  let hum;
  let draftFilter;
  let dry;
  let reflection;
  let noise;
  let grit;
  let body;
  let metal;
  let bell;
  let requested = false;
  let paused = false;
  let disposed = false;
  let reported = false;
  let light = true;
  let proximity = 0;
  let seed = 0x404caffe;
  let footSeed = 0xf007404;
  const footsteps = [];
  const voices = new Set();
  const loops = [];
  const graph = [];

  const AudioContextClass = () =>
    globalThis.AudioContext || globalThis.webkitAudioContext;
  const isEnabled = () =>
    !disposed && requested && !paused && context?.state === "running";
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const footRandom = () => {
    footSeed ^= footSeed << 13;
    footSeed ^= footSeed >>> 17;
    footSeed ^= footSeed << 5;
    return (footSeed >>> 0) / 4294967296;
  };

  function report() {
    const enabled = isEnabled();
    if (enabled === reported) return;
    reported = enabled;
    try {
      onStateChange?.(enabled);
    } catch {
      // A UI callback must not break audio cleanup or a browser state change.
    }
  }

  function buffer(seconds, sample) {
    const result = context.createBuffer(
      1,
      Math.ceil(context.sampleRate * seconds),
      context.sampleRate,
    );
    const samples = result.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = sample(i / context.sampleRate, i, samples.length);
    }
    return result;
  }

  function resonantBuffer(seconds, modes) {
    return buffer(seconds, (time) =>
      modes.reduce(
        (sum, [frequency, level, decay]) =>
          sum +
          Math.sin(time * frequency * Math.PI * 2) *
            level *
            Math.exp(-time * decay),
        0,
      ),
    );
  }

  function buildFootsteps() {
    const bandNoise = (lower, upper) => {
      const high = 1 - Math.exp((-Math.PI * 2 * upper) / context.sampleRate);
      const low = 1 - Math.exp((-Math.PI * 2 * lower) / context.sampleRate);
      let filtered = 0;
      let floor = 0;
      return () => {
        filtered += high * (footRandom() * 2 - 1 - filtered);
        floor += low * (filtered - floor);
        return filtered - floor;
      };
    };
    const normalize = (result) => {
      const samples = result.getChannelData(0);
      let peak = 0;
      for (const value of samples) peak = Math.max(peak, Math.abs(value));
      if (peak) {
        for (let i = 0; i < samples.length; i++) samples[i] *= 0.8 / peak;
      }
      return result;
    };
    for (let variant = 0; variant < 6; variant++) {
      const heelNoise = bandNoise(145, 2300 + footRandom() * 900);
      const heelDecay = 0.0055 + footRandom() * 0.002;
      const heel = normalize(
        buffer(0.066, (time) => {
          // A hard shoe contact, not a pitched membrane or resonant thump.
          const attack = 1 - Math.exp(-time / 0.00012);
          const contact = Math.exp(-time / heelDecay);
          const compression = 0.12 * Math.exp(-time / 0.014);
          const end = clamp((0.066 - time) / 0.008, 0, 1);
          return heelNoise() * attack * (contact + compression) * end;
        }),
      );
      const soleNoise = bandNoise(260, 3300 + footRandom() * 1400);
      const grains = [0, 0.012, 0.029, 0.047, 0.068].map((time, index) => ({
        time: time + (index ? footRandom() * 0.004 : 0),
        level: (0.65 + footRandom() * 0.35) * (1 - index * 0.13),
        decay: 0.003 + footRandom() * 0.003,
      }));
      const sole = normalize(
        buffer(0.096, (time) => {
          let pressure = 0;
          for (const grain of grains) {
            const age = time - grain.time;
            if (age >= 0) {
              pressure +=
                grain.level *
                (1 - Math.exp(-age / 0.0003)) *
                Math.exp(-age / grain.decay);
            }
          }
          return soleNoise() * pressure * clamp((0.096 - time) / 0.008, 0, 1);
        }),
      );
      footsteps.push({ heel, sole });
    }
  }

  function track(...nodes) {
    graph.push(...nodes);
    return nodes[0];
  }

  function loop(sourceBuffer, gain, frequency, type) {
    const source = track(context.createBufferSource());
    const filter = track(context.createBiquadFilter());
    const level = track(context.createGain());
    source.buffer = sourceBuffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.55;
    level.gain.value = gain;
    source.connect(filter).connect(level).connect(dry);
    source.start();
    loops.push(source);
    return { level, filter };
  }

  function stopVoices() {
    for (const voice of [...voices]) voice.finish(true);
  }

  function mute() {
    if (!context || !master) return;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setValueAtTime(0, context.currentTime);
    stopVoices();
    if (reflection?.buffer && context.state !== "closed") {
      // Discard the room tail as well as sources before suspending its clock.
      const impulse = reflection.buffer;
      reflection.buffer = null;
      reflection.buffer = impulse;
    }
  }

  function releaseContext() {
    if (!context) return;
    mute();
    const previous = context;
    previous.onstatechange = null;
    for (const source of loops) {
      try {
        source.stop();
      } catch {
        // A failed or closed context may have already released its sources.
      }
    }
    for (const node of graph) node.disconnect();
    loops.length = 0;
    graph.length = 0;
    footsteps.length = 0;
    context = master = draft = hum = draftFilter = dry = reflection = undefined;
    noise = grit = body = metal = bell = undefined;
    if (previous.state !== "closed") previous.close().catch(() => {});
  }

  function updateLevel() {
    if (!context || !master) return;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(
      isEnabled() ? 0.58 : 0,
      context.currentTime,
      0.012,
    );
  }

  function updateRoom() {
    if (!context || !draft || !hum) return;
    const now = context.currentTime;
    draft.gain.setTargetAtTime(0.026 - proximity * 0.01, now, 0.2);
    draftFilter.frequency.setTargetAtTime(240 + proximity * 75, now, 0.2);
    // This is deliberately a hard electrical gate, independent of room air.
    hum.gain.cancelScheduledValues(now);
    hum.gain.setValueAtTime(light ? 0.011 + proximity * 0.003 : 0, now);
  }

  function build() {
    dry = track(context.createGain());
    const highpass = track(context.createBiquadFilter());
    const lowpass = track(context.createBiquadFilter());
    const limiter = track(context.createDynamicsCompressor());
    master = track(context.createGain());
    highpass.type = "highpass";
    highpass.frequency.value = 32;
    lowpass.type = "lowpass";
    lowpass.frequency.value = 8200;
    limiter.threshold.value = -15;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    master.gain.value = 0;
    dry.connect(highpass);
    highpass.connect(lowpass).connect(limiter).connect(master);
    master.connect(context.destination);

    reflection = track(context.createConvolver());
    const wet = track(context.createGain());
    reflection.normalize = false;
    reflection.buffer = buffer(0.52, (time, index) => {
      const early =
        index === Math.round(context.sampleRate * 0.019)
          ? 0.34
          : index === Math.round(context.sampleRate * 0.043)
            ? -0.2
            : 0;
      return early + (random() * 2 - 1) * Math.exp(-time * 14) * 0.028;
    });
    wet.gain.value = 0.18;
    reflection.connect(wet).connect(highpass);

    noise = buffer(1.2, () => random() * 2 - 1);
    let previous = 0;
    grit = buffer(1.1, () => {
      previous = previous * 0.82 + (random() * 2 - 1) * 0.18;
      return previous * 2.1;
    });
    body = resonantBuffer(0.2, [
      [86, 0.46, 36],
      [173, 0.26, 44],
      [317, 0.15, 56],
    ]);
    metal = resonantBuffer(0.24, [
      [547, 0.32, 39],
      [893, 0.22, 30],
      [1493, 0.14, 50],
      [2237, 0.09, 62],
    ]);
    bell = resonantBuffer(0.8, [
      [1487, 0.37, 7],
      [3979, 0.13, 11],
      [7283, 0.045, 17],
    ]);
    const air = loop(noise, 0, 240, "lowpass");
    draft = air.level;
    draftFilter = air.filter;
    const electrical = buffer(1, (time) => {
      const phase = time * Math.PI * 2;
      return (
        Math.sin(phase * 60) * 0.23 +
        Math.sin(phase * 120) * 0.2 +
        Math.sin(phase * 240) * 0.05 +
        (random() * 2 - 1) * 0.12
      );
    });
    hum = loop(electrical, 0, 430, "lowpass").level;
    buildFootsteps();
    updateRoom();
    context.onstatechange = () => {
      if (!isEnabled()) mute();
      else updateLevel();
      report();
    };
  }

  function play(
    sourceBuffer,
    {
      gain = 0.1,
      duration,
      delay = 0,
      rate = 1,
      highpass = 80,
      lowpass = 6800,
      pan = 0,
      reflected = true,
      attack = 0.0015,
    } = {},
  ) {
    if (!isEnabled()) return;
    // Bound polyphony even if held keys or assistive input fire very quickly.
    if (voices.size >= 32) voices.values().next().value.finish(true);
    const source = context.createBufferSource();
    const high = context.createBiquadFilter();
    const low = context.createBiquadFilter();
    const envelope = context.createGain();
    const panner = context.createStereoPanner?.();
    const nodes = [source, high, low, envelope, ...(panner ? [panner] : [])];
    const start = context.currentTime + delay;
    const length = Math.min(
      duration ?? sourceBuffer.duration,
      sourceBuffer.duration / rate,
    );
    source.buffer = sourceBuffer;
    source.playbackRate.value = rate;
    high.type = "highpass";
    high.frequency.value = highpass;
    low.type = "lowpass";
    low.frequency.value = lowpass;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + attack);
    envelope.gain.exponentialRampToValueAtTime(
      Math.max(0.00001, gain * 0.08),
      start + Math.max(0.002, length - 0.012),
    );
    envelope.gain.linearRampToValueAtTime(0, start + length);
    source.connect(high).connect(low).connect(envelope);
    const output = panner || envelope;
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1);
      envelope.connect(panner);
    }
    output.connect(dry);
    if (reflected) output.connect(reflection);
    let finished = false;
    const voice = {
      finish(stop) {
        if (finished) return;
        finished = true;
        source.onended = null;
        if (stop) {
          try {
            source.stop();
          } catch {
            // A source may already have ended during suspension or disposal.
          }
        }
        for (const node of nodes) node.disconnect();
        voices.delete(voice);
      },
    };
    voices.add(voice);
    source.onended = () => voice.finish(false);
    source.start(start);
    source.stop(start + length + 0.004);
  }

  async function enable() {
    if (disposed || !AudioContextClass()) return false;
    requested = true;
    if (paused) return false;
    try {
      if (context?.state === "closed") releaseContext();
      if (!context) {
        const Context = AudioContextClass();
        context = new Context({ latencyHint: "interactive" });
        build();
      }
      // Keep both construction and resume in the initiating user gesture.
      const pending = context.resume();
      await pending;
      updateLevel();
      report();
      return isEnabled();
    } catch {
      requested = false;
      mute();
      report();
      releaseContext();
      return false;
    }
  }

  async function setEnabled(value) {
    if (value) return enable();
    requested = false;
    mute();
    report();
    if (context && context.state !== "closed") {
      try {
        await context.suspend();
      } catch {
        // Muting the graph already silences a context that cannot suspend.
      }
    }
    return false;
  }

  function setLight(power) {
    const next = power > 0;
    const changed = light !== next;
    if (!changed) return;
    light = next;
    updateRoom();
    if (!isEnabled()) return;
    play(noise, {
      gain: next ? 0.013 : 0.009,
      duration: next ? 0.026 : 0.014,
      highpass: 1700,
      lowpass: 6200,
      reflected: false,
    });
  }

  function setProximity(progress) {
    const next = Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;
    if (next === proximity) return;
    proximity = next;
    updateRoom();
  }

  function step(footIndex = 0, intensity = 1, delay = 0) {
    if (!isEnabled()) return;
    const weight = Number.isFinite(intensity) ? clamp(intensity, 0, 1) : 0;
    if (!weight) return;
    const wait = Number.isFinite(delay) ? Math.max(0, delay) : 0;
    const foot = Number.isFinite(footIndex) ? Math.trunc(footIndex) : 0;
    const variant =
      (Math.abs(foot) + Math.floor(footRandom() * footsteps.length)) %
      footsteps.length;
    const { heel, sole } = footsteps[variant];
    const variation = 0.92 + footRandom() * 0.16;
    const rate = 0.97 + footRandom() * 0.07;
    const pan = foot % 2 ? 0.1 : -0.1;
    play(heel, {
      gain: 0.19 * variation * weight,
      delay: wait,
      rate,
      highpass: 120,
      lowpass: 5600,
      pan,
      attack: 0.0002,
      reflected: false,
    });
    play(sole, {
      gain: 0.061 * variation * weight,
      delay: wait + 0.014 + footRandom() * 0.006,
      rate,
      highpass: 260,
      lowpass: 4800,
      pan,
      attack: 0.0003,
      reflected: false,
    });
  }

  function mechanism(kind, character = "") {
    if (!isEnabled()) return;
    const level = 0.42 + proximity * 0.58;
    const rate = 0.9 + random() * 0.2;
    const pan = ((String(character).charCodeAt(0) || 65) % 11) / 55 - 0.1;
    if (kind === "return") {
      play(grit, {
        gain: 0.075 * level,
        duration: 0.32,
        rate: 0.85,
        highpass: 380,
        lowpass: 3300,
        pan: -0.08,
      });
      for (let i = 0; i < 6; i++) {
        play(noise, {
          gain: (0.036 - i * 0.003) * level,
          duration: 0.016,
          delay: i * 0.031,
          rate: 0.8 + i * 0.06,
          highpass: 1100,
          lowpass: 4600,
          pan: -0.12 + i * 0.04,
        });
      }
      play(bell, { gain: 0.032 * level, delay: 0.16, highpass: 1100 });
      play(body, { gain: 0.1 * level, delay: 0.22, rate: 0.8 });
      return;
    }
    if (kind !== "strike" && kind !== "space" && kind !== "backspace") return;
    const strike = kind === "strike";
    play(noise, {
      gain: (strike ? 0.13 : 0.075) * level,
      duration: strike ? 0.037 : 0.024,
      rate,
      highpass: strike ? 730 : 420,
      lowpass: kind === "space" ? 2600 : 6200,
      pan,
    });
    play(body, {
      gain: (kind === "space" ? 0.15 : 0.11) * level,
      duration: 0.105,
      delay: 0.004,
      rate,
      pan,
    });
    play(metal, {
      gain: (strike ? 0.062 : 0.035) * level,
      delay: strike ? 0.012 : 0.006,
      duration: 0.18,
      rate,
      highpass: 400,
      pan,
    });
    if (strike) {
      play(noise, {
        gain: 0.039 * level,
        duration: 0.023,
        delay: 0.04,
        highpass: 1200,
        lowpass: 3900,
        rate: rate * 0.8,
        pan,
      });
    }
  }

  async function pause() {
    paused = true;
    mute();
    report();
    if (context && context.state !== "closed") {
      try {
        await context.suspend();
      } catch {
        // The immediate mute also covers browsers rejecting suspend().
      }
    }
    return false;
  }

  async function resume() {
    paused = false;
    if (!requested || !context || disposed || context.state === "closed")
      return false;
    try {
      await context.resume();
      updateLevel();
      report();
      return isEnabled();
    } catch {
      mute();
      report();
      return false;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    requested = false;
    mute();
    report();
    releaseContext();
  }

  return {
    enable,
    setEnabled,
    get enabled() {
      return isEnabled();
    },
    get supported() {
      return !disposed && Boolean(AudioContextClass());
    },
    get outputLatency() {
      if (!isEnabled()) return 0;
      try {
        const stamp = context.getOutputTimestamp?.();
        const now = globalThis.performance?.now();
        if (
          stamp?.performanceTime > 0 &&
          Number.isFinite(stamp.contextTime) &&
          Number.isFinite(now)
        ) {
          const rendered =
            stamp.contextTime + (now - stamp.performanceTime) / 1000;
          const latency = context.currentTime - rendered;
          if (Number.isFinite(latency) && latency >= 0) return latency;
        }
      } catch {
        // Older engines can expose the method without supporting timestamps.
      }
      return (
        (Number.isFinite(context.baseLatency)
          ? Math.max(0, context.baseLatency)
          : 0) +
        (Number.isFinite(context.outputLatency)
          ? Math.max(0, context.outputLatency)
          : 0)
      );
    },
    setLight,
    setProximity,
    step,
    mechanism,
    pause,
    resume,
    dispose,
  };
}
