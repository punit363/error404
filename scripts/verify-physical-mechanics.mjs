import assert from "node:assert/strict";
import { Euler } from "three";
import { gsap } from "gsap";
import { createPhysicalMechanics } from "../src/physical-mechanics.js";
import { layoutWriting, LINE_FEED } from "../src/physical-paper.js";

// Exercise the production orchestrator and GSAP timelines. Only the model's
// actuator API and the paper's paint/feed API are explicit recording doubles;
// geometry/contact topology is covered by verify-physical-model.mjs.
// Remove the wall-clock renderer, then drive GSAP's root at fixed 1ms steps.
gsap.ticker.remove(gsap.updateRoot);
gsap.ticker.sleep();
let clock = gsap.globalTimeline.time();
function advance(seconds) {
  const until = clock + seconds;
  while (clock < until - 1e-9) {
    clock = Math.min(until, clock + 0.001);
    gsap.updateRoot(clock);
  }
  gsap.ticker.sleep();
}
function close(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    `${message}: ${actual} != ${expected}`,
  );
}

function fixture() {
  const machine = {
    keys: new Map(),
    typebars: new Map(),
    group: { updateWorldMatrix() {} },
    ribbonLift: { position: { y: 0.4 } },
    returnLever: { rotation: new Euler(0.1, 0.2, 0.3) },
    carriage: { position: { x: 0 } },
    platen: { rotation: new Euler() },
    platenRadius: 0.32,
    pressureWheels: [{ rotation: new Euler() }, { rotation: new Euler() }],
    spools: [{ rotation: new Euler() }, { rotation: new Euler() }],
  };
  for (const character of [..."abcde ", "backspace", "shift"]) {
    machine.keys.set(character, {
      depression: 0,
      maximum: 0,
      setDepression(depth) {
        this.depression = depth;
        this.maximum = Math.max(this.maximum, depth);
      },
    });
  }
  for (const character of "abcde") {
    machine.typebars.set(character, {
      travel: 0,
      contacts: 0,
      setTravel(value) {
        if (value >= 1 && this.travel < 1) this.contacts++;
        this.travel = value;
      },
    });
  }
  const writes = [];
  const sounds = [];
  const paper = {
    targetFeed: 0,
    feed: 0,
    text: "",
    selection: 0,
    focus: false,
    inkSpans: [],
    onWrite: null,
    setWriting(text, selection, inkSpans = []) {
      this.onWrite?.(text, selection, inkSpans);
      this.text = text;
      this.selection = selection;
      this.inkSpans = structuredClone(inkSpans);
      writes.push(text);
      const { row, column } = layoutWriting(text, selection);
      this.targetFeed = row * LINE_FEED;
      return { feed: this.targetFeed, carriage: 1.2 - column * 0.075 };
    },
    setFeed(value) {
      this.feed = value;
    },
    setFocus(value) {
      this.focus = value;
    },
  };
  let moving = true;
  const mechanics = createPhysicalMechanics(machine, paper, {
    motionEnabled: () => moving,
    changed() {},
    onMechanism(kind, character) {
      sounds.push({ kind, character });
      if (kind === "strike" && moving)
        close(
          machine.typebars.get(character.toLowerCase())?.travel ?? 1,
          1,
          "The impact sound coincides with slug contact",
        );
    },
  });
  gsap.ticker.sleep();
  return {
    machine,
    paper,
    mechanics,
    writes,
    sounds,
    disableMotion() {
      moving = false;
    },
    contacts() {
      return [...machine.typebars.values()].reduce(
        (total, bar) => total + bar.contacts,
        0,
      );
    },
    destroy() {
      paper.onWrite = null;
      mechanics.destroy();
      gsap.globalTimeline.clear();
      gsap.ticker.sleep();
    },
  };
}

const checks = [];
const failures = [];
function check(name, run) {
  const scene = fixture();
  try {
    run(scene);
    checks.push(name);
  } catch (error) {
    failures.push({ name, error });
  } finally {
    scene.destroy();
  }
}
async function checkAsync(name, run) {
  const scene = fixture();
  try {
    await run(scene);
    checks.push(name);
  } catch (error) {
    failures.push({ name, error });
  } finally {
    scene.destroy();
  }
}
async function flushCompletions() {
  await Promise.resolve();
  await Promise.resolve();
}

try {
  check("held key depression and release", ({ machine, mechanics }) => {
    const key = machine.keys.get("a");
    mechanics.keyDown("a");
    advance(0.04);
    close(key.depression, 1, "Physical key remains down while held");
    advance(0.2);
    close(key.depression, 1, "Held key does not spring back by itself");
    mechanics.keyUp("a");
    advance(0.12);
    close(key.depression, 0, "Physical key springs back on release");
  });

  check(
    "ink waits for actual slug contact",
    ({ machine, paper, mechanics, sounds }) => {
      const bar = machine.typebars.get("a");
      paper.onWrite = (text) => {
        if (text === "a")
          close(
            bar.travel,
            1,
            "Ink is applied only after the physical slug arrives",
          );
        paper.onWrite = null;
      };
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      advance(0.06);
      assert.equal(
        paper.text,
        "",
        "The paper cannot print during the outward swing",
      );
      assert.equal(sounds.length, 0, "The impact cannot sound before contact");
      assert.ok(
        bar.travel > 0 && bar.travel < 1,
        "The solid arm is in transit",
      );
      advance(0.04);
      assert.equal(paper.text, "a", "The contact applies the committed text");
      assert.deepEqual(sounds, [{ kind: "strike", character: "a" }]);
      close(bar.travel, 1, "The slug holds at its paper contact");
      advance(0.2);
      close(bar.travel, 0, "The arm springs all the way back");
    },
  );

  check(
    "queued strikes retain their own ink snapshot at paper contact",
    ({ mechanics, paper }) => {
      const ownerInk = [{ start: 0, end: 1 }];
      mechanics.write("a", 1, {
        inserted: ["a"],
        inputType: "insertText",
        inkSpans: ownerInk,
      });
      mechanics.write("aa", 2, {
        inserted: ["a"],
        inputType: "insertText",
        inkSpans: [],
      });
      ownerInk[0].end = 0;
      advance(0.06);
      assert.deepEqual(
        paper.inkSpans,
        [],
        "Ink remains unchanged before the first slug arrives",
      );
      advance(0.04);
      assert.equal(paper.text, "a");
      assert.deepEqual(
        paper.inkSpans,
        [{ start: 0, end: 1 }],
        "The first impact uses its copied ink, not the newer queued job",
      );
      advance(0.5);
      assert.equal(paper.text, "aa");
      assert.deepEqual(
        paper.inkSpans,
        [],
        "The next impact uses its own snapshot",
      );
    },
  );
  check(
    "owner ink survives sync, reset, paste and reduced motion",
    ({ mechanics, paper, disableMotion }) => {
      const ownerInk = [{ start: 0, end: 1 }];
      mechanics.write("ab", 2, {
        inserted: ["a", "b"],
        inputType: "insertFromPaste",
        inkSpans: ownerInk,
      });
      assert.deepEqual(paper.inkSpans, [{ start: 0, end: 1 }]);
      ownerInk[0].start = 1;
      advance(0.3);
      assert.deepEqual(
        paper.inkSpans,
        [{ start: 0, end: 1 }],
        "Paste acknowledgement retains its ink at impact",
      );
      mechanics.syncSelection("ab", 1, [{ start: 0, end: 1 }]);
      mechanics.reset();
      assert.deepEqual(
        paper.inkSpans,
        [{ start: 0, end: 1 }],
        "Reset restores the last ink snapshot with its writing",
      );
      disableMotion();
      mechanics.write("abc", 3, {
        inserted: ["c"],
        inputType: "insertText",
        inkSpans: [{ start: 0, end: 1 }],
      });
      assert.deepEqual(paper.inkSpans, [{ start: 0, end: 1 }]);
      mechanics.syncSelection("abc", 0);
      assert.deepEqual(
        paper.inkSpans,
        [],
        "Legacy unannotated writes still use the default ink",
      );
    },
  );

  check(
    "sound follows editing, not caret movement or reset",
    ({ mechanics, sounds }) => {
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      advance(0.3);
      mechanics.write("a ", 2, { inserted: [" "], inputType: "insertText" });
      mechanics.write("a", 1, { inputType: "deleteContentBackward" });
      mechanics.write("a\n", 2, {
        inserted: ["\n"],
        inputType: "insertLineBreak",
      });
      assert.deepEqual(
        sounds.map(({ kind }) => kind),
        ["strike", "space", "backspace", "return"],
      );
      sounds.length = 0;
      mechanics.syncSelection("a\n", 0);
      mechanics.reset();
      advance(0.5);
      assert.equal(sounds.length, 0, "Caret changes and resets are silent");
    },
  );

  check(
    "reduced motion keeps mechanical audio feedback",
    ({ mechanics, sounds, disableMotion }) => {
      disableMotion();
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      mechanics.write("a\n", 2, {
        inserted: ["\n"],
        inputType: "insertLineBreak",
      });
      assert.deepEqual(
        sounds.map(({ kind }) => kind),
        ["strike", "return"],
      );
    },
  );

  check(
    "rapid repeated and different characters preserve every job",
    ({ machine, paper, mechanics, contacts, writes }) => {
      let text = "";
      const expectedWrites = [];
      for (const character of "aaabbccadbeeaab") {
        text += character;
        expectedWrites.push(text);
        mechanics.write(text, text.length, {
          inserted: [character],
          inputType: "insertText",
        });
        advance(0.008);
      }
      advance(5);
      assert.equal(
        paper.text,
        text,
        "The latest native value eventually reaches the paper",
      );
      assert.equal(paper.selection, text.length);
      assert.equal(
        contacts(),
        text.length,
        "No repeated-key or different-key strike is lost",
      );
      assert.deepEqual(
        writes.filter(Boolean),
        expectedWrites,
        "Every queued native value prints in order",
      );
      assert.ok(
        [...machine.typebars.values()].every((bar) => bar.travel === 0),
      );
      assert.ok(!mechanics.active, "The completed queue becomes idle");
    },
  );

  check(
    "Enter feeds paper, rotates platen, and sweeps the return handle",
    ({ machine, paper, mechanics, contacts }) => {
      mechanics.write("ab", 2, {
        inserted: ["a", "b"],
        inputType: "insertFromPaste",
      });
      advance(0.4);
      const before = contacts();
      const handleY = machine.returnLever.rotation.y;
      mechanics.write("ab\n", 3, {
        inserted: ["\n"],
        inputType: "insertLineBreak",
      });
      advance(0.15);
      assert.ok(
        paper.feed > 0 && paper.feed < LINE_FEED,
        "The real paper-feed API advances over time",
      );
      assert.ok(
        Math.abs(machine.returnLever.rotation.y - handleY) > 0.6,
        "The return handle actually pivots",
      );
      close(
        machine.platen.rotation.x,
        -paper.feed / machine.platenRadius,
        "Platen rotation follows physical feed",
      );
      for (const wheel of machine.pressureWheels)
        close(
          wheel.rotation.x,
          paper.feed / 0.066,
          "Margin pressure wheels counter-rotate against actual paper feed",
        );
      advance(0.35);
      close(paper.feed, LINE_FEED, "One newline completes one line feed");
      close(
        machine.carriage.position.x,
        1.2,
        "The carriage returns to the line origin",
      );
      close(
        machine.returnLever.rotation.y,
        handleY,
        "The handle returns to rest",
      );
      assert.equal(contacts(), before, "Enter does not fire a printable slug");
    },
  );

  check(
    "Space and Backspace never produce a false print strike",
    ({ machine, paper, mechanics, contacts }) => {
      mechanics.write(" ", 1, { inserted: [" "], inputType: "insertText" });
      advance(0.04);
      assert.ok(
        machine.keys.get(" ").maximum > 0.95,
        "Space actuates its physical cap",
      );
      advance(0.2);
      close(
        machine.keys.get(" ").depression,
        0,
        "Space springs back after its pulse",
      );
      mechanics.write("", 0, { inputType: "deleteContentBackward" });
      advance(0.04);
      assert.ok(
        machine.keys.get("backspace").maximum > 0.95,
        "Backspace actuates its physical cap",
      );
      advance(0.3);
      close(
        machine.keys.get("backspace").depression,
        0,
        "Backspace springs back after its pulse",
      );
      assert.equal(paper.text, "");
      assert.equal(
        contacts(),
        0,
        "Neither spacing nor erasing makes a slug impact",
      );
    },
  );

  check(
    "reset clears active and held motion but preserves latest writing",
    ({ machine, paper, mechanics, contacts }) => {
      mechanics.keyDown("a");
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      mechanics.write("aa", 2, { inserted: ["a"], inputType: "insertText" });
      mechanics.write("aab", 3, { inserted: ["b"], inputType: "insertText" });
      advance(0.04);
      assert.ok(mechanics.active);
      mechanics.reset();
      assert.equal(
        paper.text,
        "aab",
        "The authoritative draft survives an interrupted queue",
      );
      assert.equal(paper.selection, 3);
      assert.ok(
        [...machine.keys.values()].every((key) => key.depression === 0),
        "Held keys release",
      );
      assert.ok(
        [...machine.typebars.values()].every((bar) => bar.travel === 0),
        "Active arms return to rest",
      );
      close(
        machine.ribbonLift.position.y,
        0.4,
        "The ribbon guide returns to rest",
      );
      const before = contacts();
      advance(1);
      assert.equal(
        contacts(),
        before,
        "Cancelled jobs cannot fire after reset",
      );
      assert.equal(
        paper.text,
        "aab",
        "Stale callbacks cannot overwrite the preserved draft",
      );
      assert.ok(!mechanics.active);
    },
  );

  check(
    "reduced motion keeps native writing immediate without actuators",
    ({ machine, paper, mechanics, disableMotion, contacts }) => {
      disableMotion();
      mechanics.keyDown("a");
      mechanics.write("a\n", 2, {
        inserted: ["a", "\n"],
        inputType: "insertFromPaste",
      });
      assert.equal(paper.text, "a\n");
      close(paper.feed, LINE_FEED, "Reduced-motion feed is immediate");
      advance(0.5);
      assert.equal(contacts(), 0);
      assert.ok(
        [...machine.keys.values()].every((key) => key.depression === 0),
      );
    },
  );

  await checkAsync(
    "print completion waits for contact and spring-back",
    async ({ mechanics, paper }) => {
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      let settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      advance(0.06);
      await flushCompletions();
      assert.equal(paper.text, "");
      assert.equal(settled, false, "A travelling slug is not idle");
      advance(0.05);
      await flushCompletions();
      assert.equal(paper.text, "a");
      assert.equal(settled, false, "Ink contact precedes mechanical rest");
      advance(0.18);
      await flushCompletions();
      assert.equal(settled, true, "The completed strike releases the waiter");
    },
  );
  await checkAsync(
    "print completion follows repeated jobs and paper returns",
    async ({ mechanics, paper }) => {
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      mechanics.write("aa", 2, { inserted: ["a"], inputType: "insertText" });
      let settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      advance(0.28);
      await flushCompletions();
      assert.equal(settled, false, "A queued repeated key keeps printing busy");
      advance(0.28);
      await flushCompletions();
      assert.equal(settled, true);
      assert.equal(paper.text, "aa");

      mechanics.write("aa\n", 3, {
        inserted: ["\n"],
        inputType: "insertLineBreak",
      });
      settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      advance(0.2);
      await flushCompletions();
      assert.equal(settled, false, "The paper and return handle still move");
      advance(0.25);
      await flushCompletions();
      assert.equal(settled, true);
      close(paper.feed, LINE_FEED, "The full feed completes before the waiter");
    },
  );
  await checkAsync(
    "print completion includes a spacebar's spring-back",
    async ({ mechanics }) => {
      mechanics.write(" ", 1, { inserted: [" "], inputType: "insertText" });
      let settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      advance(0.1);
      await flushCompletions();
      assert.equal(settled, false, "A returning spacebar is still moving");
      advance(0.06);
      await flushCompletions();
      assert.equal(settled, true);
    },
  );
  await checkAsync(
    "reset and disposal release pending print waiters",
    async ({ mechanics, paper }) => {
      mechanics.write("a", 1, { inserted: ["a"], inputType: "insertText" });
      let settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      advance(0.04);
      mechanics.reset();
      await flushCompletions();
      assert.equal(settled, true, "Pausing a print cannot strand its waiter");
      assert.equal(paper.text, "a");

      mechanics.write("ab", 2, { inserted: ["b"], inputType: "insertText" });
      settled = false;
      mechanics.whenIdle().then(() => (settled = true));
      mechanics.destroy();
      await flushCompletions();
      assert.equal(settled, true, "Disposal cannot strand its waiter");
      mechanics.write("abc", 3, { inserted: ["c"], inputType: "insertText" });
      assert.equal(
        paper.text,
        "ab",
        "A disposed printer ignores future writes",
      );
      await mechanics.whenIdle();
    },
  );
  await checkAsync(
    "idle and reduced-motion print completion is immediate",
    async ({ mechanics, paper, disableMotion }) => {
      await mechanics.whenIdle();
      disableMotion();
      mechanics.write("a\n", 2, {
        inserted: ["a", "\n"],
        inputType: "insertFromPaste",
      });
      await mechanics.whenIdle();
      assert.equal(paper.text, "a\n");
      close(
        paper.feed,
        LINE_FEED,
        "No animated feed remains in reduced motion",
      );
      assert.equal(mechanics.active, false);
    },
  );

  for (const { name, error } of failures)
    console.error(`${name}: ${error.message}`);
  assert.equal(
    failures.length,
    0,
    `${failures.length} physical mechanics check(s) failed`,
  );
  console.log(`Physical mechanics passed: ${checks.join("; ")}.`);
} finally {
  gsap.globalTimeline.clear();
  gsap.ticker.sleep();
}
