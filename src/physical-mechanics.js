import { gsap } from "gsap";

export function createPhysicalMechanics(
  machine,
  paper,
  { motionEnabled, changed, onMechanism = () => {} },
) {
  const keys = new Map();
  const activeBars = new Set();
  const jobs = [];
  const timelines = new Set();
  const movingParts = new Set();
  const idleWaiters = new Set();
  let idleCheckQueued = false;
  const feed = { value: 0 };
  let epoch = 0,
    disposed = false,
    feedTween,
    carriageTween,
    handleTween;
  let latestText = "",
    latestSelection = 0,
    latestInk = [];
  const restHandle = machine.returnLever.rotation.clone();
  const ribbonY = machine.ribbonLift.position.y;

  function isActive() {
    return Boolean(
      activeBars.size > 0 || jobs.length > 0 || movingParts.size > 0,
    );
  }
  function settleIdle(force = false) {
    if (!force && isActive()) return;
    for (const resolve of idleWaiters) resolve();
    idleWaiters.clear();
  }
  function queueIdleCheck() {
    if (!idleWaiters.size || idleCheckQueued) return;
    idleCheckQueued = true;
    // GSAP completes its parent bookkeeping after onComplete. Wait until
    // that boundary before testing all mechanisms, including a queued repeat.
    queueMicrotask(() => {
      idleCheckQueued = false;
      settleIdle();
    });
  }
  function whenIdle() {
    if (disposed || !isActive()) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.add(resolve));
  }
  function trackMotion(build) {
    const part = {};
    movingParts.add(part);
    const finish = () => {
      movingParts.delete(part);
      queueIdleCheck();
    };
    return build(finish);
  }

  function keyFor(character) {
    if (typeof character !== "string") return;
    return (
      machine.keys.get(character.toLowerCase()) || machine.keys.get(character)
    );
  }
  function stateFor(key) {
    if (!keys.has(key)) keys.set(key, { depth: 0, held: false, tween: null });
    return keys.get(key);
  }
  function moveKey(key, depth, duration) {
    if (!key || !motionEnabled()) return;
    const state = stateFor(key);
    state.tween?.kill();
    state.tween = trackMotion((finish) =>
      gsap.to(state, {
        depth,
        duration,
        ease: "power2.out",
        onUpdate() {
          key.setDepression(state.depth);
          changed();
        },
        onComplete: finish,
        onInterrupt: finish,
      }),
    );
  }
  function keyDown(character) {
    const key = keyFor(character);
    if (!key || !motionEnabled()) return;
    stateFor(key).held = true;
    moveKey(key, 1, 0.035);
  }
  function keyUp(character) {
    const key = keyFor(character);
    if (!key) return;
    stateFor(key).held = false;
    moveKey(key, 0, 0.11);
  }
  function pulse(character) {
    const key = keyFor(character);
    if (!key || stateFor(key).held || !motionEnabled()) return;
    const state = stateFor(key);
    state.tween?.kill();
    const timeline = trackMotion((finish) =>
      gsap
        .timeline({
          onUpdate() {
            key.setDepression(state.depth);
            changed();
          },
          onComplete: finish,
          onInterrupt: finish,
        })
        .to(state, { depth: 1, duration: 0.035, ease: "power1.out" })
        .to(state, { depth: 0, duration: 0.11, ease: "power2.out" }),
    );
    state.tween = timeline;
  }

  function placeWriting(
    text,
    selection,
    animate = true,
    sound = false,
    inkSpans = [],
  ) {
    const oldFeed = paper.targetFeed;
    const pose = paper.setWriting(text, selection, inkSpans);
    feedTween?.kill();
    carriageTween?.kill();
    const feeding = Math.abs(pose.feed - oldFeed) > 0.001;
    if (feeding && sound) onMechanism("return");
    const duration = animate && motionEnabled() ? (feeding ? 0.44 : 0.085) : 0;
    const applyFeed = () => {
      paper.setFeed(feed.value);
      machine.platen.rotation.x = -feed.value / machine.platenRadius;
      for (const wheel of machine.pressureWheels || [])
        wheel.rotation.x = feed.value / 0.066;
      changed();
    };
    if (!duration) {
      feed.value = pose.feed;
      applyFeed();
      machine.carriage.position.x = pose.carriage;
      handleTween?.kill();
      machine.returnLever.rotation.copy(restHandle);
      changed();
      queueIdleCheck();
      return;
    }
    feedTween = trackMotion((finish) =>
      gsap.to(feed, {
        value: pose.feed,
        duration,
        ease: feeding ? "power2.inOut" : "power1.out",
        onUpdate: applyFeed,
        onComplete: finish,
        onInterrupt: finish,
      }),
    );
    carriageTween = trackMotion((finish) =>
      gsap.to(machine.carriage.position, {
        x: pose.carriage,
        duration,
        ease: feeding ? "power2.inOut" : "power1.out",
        onUpdate: changed,
        onComplete: finish,
        onInterrupt: finish,
      }),
    );
    if (feeding && duration) {
      handleTween?.kill();
      handleTween = trackMotion((finish) =>
        gsap
          .timeline({
            onUpdate: changed,
            onComplete: finish,
            onInterrupt: finish,
          })
          .to(machine.returnLever.rotation, {
            y: restHandle.y - 0.79,
            duration: 0.15,
            ease: "power2.inOut",
          })
          .to(machine.returnLever.rotation, {
            y: restHandle.y,
            duration: 0.28,
            ease: "power2.out",
          }),
      );
    }
    changed();
  }

  function play(job, bar) {
    activeBars.add(bar);
    pulse(job.character);
    if (/^[A-Z!@#$%^&*()_+{}:"<>?]$/.test(job.character)) pulse("shift");
    const travel = { value: 0 };
    let timeline;
    timeline = gsap
      .timeline({
        onUpdate() {
          bar.setTravel(travel.value);
          changed();
        },
        onComplete() {
          bar.setTravel(0);
          activeBars.delete(bar);
          timelines.delete(timeline);
          changed();
          drain();
          queueIdleCheck();
        },
      })
      .to(travel, { value: 1, duration: 0.09, ease: "power2.in" })
      .call(() => {
        // The ink becomes visible when the solid slug reaches the sheet. The
        // native textarea has already accepted it, including during fast input.
        // GSAP runs a timeline callback before its parent onUpdate at this
        // boundary, so commit the physical contact pose before painting ink.
        bar.setTravel(1);
        machine.group.updateWorldMatrix(true, true);
        onMechanism("strike", job.character);
        if (job.epoch === epoch)
          placeWriting(job.text, job.selection, true, true, job.inkSpans);
        changed();
      })
      .to(travel, { value: 1, duration: 0.04 })
      .to(travel, { value: 0, duration: 0.13, ease: "power2.out" });
    timelines.add(timeline);
    gsap.killTweensOf(machine.ribbonLift.position);
    gsap
      .timeline({ onUpdate: changed })
      .to(machine.ribbonLift.position, { y: ribbonY + 0.09, duration: 0.04 })
      .to(machine.ribbonLift.position, {
        y: ribbonY,
        duration: 0.1,
        delay: 0.035,
      });
    for (const [index, spool] of machine.spools.entries())
      gsap.to(spool.rotation, {
        y: spool.rotation.y + (index ? -0.055 : 0.055),
        duration: 0.15,
        onUpdate: changed,
      });
  }
  function drain() {
    if (disposed || !motionEnabled()) return;
    while (jobs.length) {
      const job = jobs[0];
      const bar =
        machine.typebars.get(job.character.toLowerCase()) ||
        machine.typebars.get(job.character) ||
        machine.typebars.get("e");
      if (!bar || activeBars.has(bar)) break;
      jobs.shift();
      play(job, bar);
    }
  }

  function write(
    text,
    selection,
    { inserted = [], inputType = "", inkSpans = [] } = {},
  ) {
    if (disposed) return;
    latestText = text;
    latestSelection = selection;
    latestInk = inkSpans.map(({ start, end }) => ({ start, end }));
    const normal =
      inserted.length === 1 &&
      inserted[0] !== "\n" &&
      inserted[0] !== " " &&
      !/^delete|^history|Paste|Drop/.test(inputType);
    if (normal && motionEnabled()) {
      jobs.push({
        character: inserted[0],
        text,
        selection,
        epoch,
        inkSpans: latestInk,
      });
      drain();
    } else {
      epoch++;
      jobs.length = 0;
      if (inserted[0] === " ") {
        pulse(" ");
        onMechanism("space");
      } else if (inputType.startsWith("delete")) {
        pulse("backspace");
        onMechanism("backspace");
      } else if (inserted.length && inserted[0] !== "\n" && motionEnabled()) {
        // Paste/IME batches get one real stroke, never an artificial backlog.
        jobs.push({
          character: inserted.find((c) => !/\s/.test(c)) || "e",
          text,
          selection,
          epoch,
          inkSpans: latestInk,
        });
        drain();
      } else if (inserted.some((character) => !/\s/.test(character)))
        onMechanism("strike", inserted[0]);
      placeWriting(text, selection, true, true, latestInk);
    }
  }

  function syncSelection(text, selection, inkSpans = []) {
    latestText = text;
    latestSelection = selection;
    latestInk = inkSpans.map(({ start, end }) => ({ start, end }));
    epoch++;
    jobs.length = 0;
    placeWriting(text, selection, true, false, latestInk);
  }
  function reset() {
    epoch++;
    jobs.length = 0;
    for (const timeline of timelines) timeline.kill();
    timelines.clear();
    for (const bar of activeBars) bar.setTravel(0);
    activeBars.clear();
    for (const [key, state] of keys) {
      state.tween?.kill();
      state.depth = 0;
      state.held = false;
      key.setDepression(0);
    }
    handleTween?.kill();
    machine.returnLever.rotation.copy(restHandle);
    gsap.killTweensOf(machine.ribbonLift.position);
    machine.ribbonLift.position.y = ribbonY;
    for (const spool of machine.spools) gsap.killTweensOf(spool.rotation);
    placeWriting(latestText, latestSelection, false, false, latestInk);
    movingParts.clear();
    changed();
    settleIdle(true);
  }
  placeWriting("", 0, false);
  return {
    write,
    whenIdle,
    keyDown,
    keyUp,
    syncSelection,
    reset,
    setFocus(value) {
      paper.setFocus(value);
      changed();
    },
    get active() {
      return isActive();
    },
    destroy() {
      reset();
      feedTween?.kill();
      carriageTween?.kill();
      disposed = true;
    },
  };
}
