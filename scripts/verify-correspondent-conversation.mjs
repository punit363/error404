import assert from "node:assert/strict";
import {
  createCorrespondentConversation,
  REPLY_LIMIT,
  OWNER_NAME_LIMIT,
} from "../src/correspondent-conversation.js";

const OPENING = "Leave this place,\ngo back while you can";
function assertOpeningOnPaper(text) {
  assert.ok(text.startsWith(OPENING));
  assert.match(
    text.slice(OPENING.length),
    /^\n+$/,
    "The owner leaves a clean reply line",
  );
}
async function flush() {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

function fixture({ manualIdle = false, reduced = false } = {}) {
  const writes = [],
    syncs = [],
    messages = [],
    cues = [],
    acknowledgments = [];
  let resets = 0;
  const conversation = createCorrespondentConversation({
    write(text, caret, options) {
      writes.push({ text, caret, options: structuredClone(options) });
    },
    sync(text, caret, inkSpans = []) {
      syncs.push({ text, caret, inkSpans: structuredClone(inkSpans) });
    },
    reset() {
      resets++;
    },
    whenIdle() {
      let release;
      const promise = new Promise((resolve) => {
        release = resolve;
      });
      const acknowledgment = {
        resolved: false,
        release() {
          this.resolved = true;
          release();
        },
      };
      acknowledgments.push(acknowledgment);
      if (!manualIdle) acknowledgment.release();
      return promise;
    },
    reducedMotion: () => reduced,
    onMessage: (entry) => messages.push(entry),
    onCue: (cue) => cues.push(cue),
  });
  const frame = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      conversation.tick(100);
      await flush();
    }
  };
  async function until(predicate, limit = 6000) {
    await flush();
    for (let i = 0; i < limit; i++) {
      if (predicate()) return;
      await frame();
    }
    assert.fail(
      `Conversation did not settle: ${JSON.stringify(conversation.state)}`,
    );
  }
  return {
    conversation,
    writes,
    syncs,
    messages,
    cues,
    acknowledgments,
    frame,
    until,
    drain: () => until(() => conversation.state.phase !== "printing"),
    setManualIdle(value) {
      manualIdle = value;
    },
    get resets() {
      return resets;
    },
  };
}

const checks = [];
async function check(name, run) {
  await run();
  checks.push(name);
}

await check(
  "owner ink stays separate from visitor replies and machine intrusion",
  async () => {
    const scene = fixture();
    const { conversation, writes, syncs } = scene;
    conversation.resume();
    await scene.drain();
    assert.deepEqual(conversation.state.inkSpans, [
      { start: 0, end: OPENING.length },
    ]);
    const openingInk = structuredClone(writes[0].options.inkSpans);
    const prefix = conversation.state.printed;
    conversation.setDraft("I am here", 9, {
      inserted: ["e"],
      inputType: "insertText",
    });
    assert.ok(
      writes.at(-1).options.inkSpans.every(({ end }) => end <= prefix.length),
      "Visitor characters cannot acquire the owner's ink",
    );
    conversation.select(0);
    assert.deepEqual(syncs.at(-1).inkSpans, conversation.state.inkSpans);
    conversation.submit();
    conversation.skip();
    for (const reply of ["why", "yes"]) {
      conversation.setDraft(reply, reply.length);
      conversation.submit();
      conversation.skip();
    }
    const { printed, inkSpans } = conversation.state;
    const machineStart = printed.indexOf("NEW OWNER REQUIRED.");
    assert.ok(machineStart > 0);
    assert.ok(
      !inkSpans.some(
        ({ start, end }) => start <= machineStart && machineStart < end,
      ),
      "The machine's block capitals keep their own dark ink",
    );
    assert.deepEqual(
      writes[0].options.inkSpans,
      openingInk,
      "Later owner runs cannot mutate a queued stroke's original ink snapshot",
    );
    assert.deepEqual(
      syncs.at(-1).inkSpans,
      inkSpans,
      "Read at once retains owner colors",
    );
    conversation.dispose();
  },
);

await check(
  "owner opens automatically through individual physical strokes",
  async () => {
    const scene = fixture();
    const { conversation, writes } = scene;
    assert.equal(conversation.state.paused, true);
    conversation.resume();
    await scene.drain();
    assertOpeningOnPaper(conversation.state.printed);
    assert.equal(conversation.state.canReply, true);
    assert.deepEqual(conversation.state.transcript, [
      { speaker: "elias", text: OPENING },
    ]);
    let previous = "";
    for (const write of writes) {
      assert.equal(
        write.options.inserted.length,
        1,
        "The owner cannot print as one paste",
      );
      const [character] = write.options.inserted;
      assert.equal([...character].length, 1);
      assert.equal(write.text, previous + character);
      assert.equal(write.caret, write.text.length);
      previous = write.text;
    }
    assert.equal(writes.length, [...conversation.state.printed].length);
    conversation.dispose();
  },
);

await check(
  "reply suggestions remain data until the visitor types",
  async () => {
    const scene = fixture();
    const { conversation, writes } = scene;
    conversation.resume();
    await scene.drain();
    const before = conversation.state;
    const strokes = writes.length;
    const suggestion = before.suggestions[0];
    assert.equal(suggestion, "Who are you?");
    assert.equal(before.requiresName, false);
    assert.equal(before.replyLimit, REPLY_LIMIT);
    before.suggestions[0] = "Changed outside the controller";
    await scene.frame(20);
    assert.equal(conversation.state.suggestions[0], suggestion);
    assert.equal(conversation.state.text, before.text);
    assert.equal(conversation.state.draft, "");
    assert.equal(writes.length, strokes);
    assert.equal(conversation.submit(), false);
    for (const character of suggestion) {
      const value = conversation.state.draft + character;
      assert.equal(
        conversation.setDraft(value, value.length, {
          inserted: [character],
          inputType: "insertText",
        }),
        true,
      );
    }
    assert.equal(conversation.state.printed, before.printed);
    assert.equal(conversation.state.draft, suggestion);
    assert.equal(conversation.state.stage, "opening");
    assert.equal(conversation.submit(), true);
    await scene.drain();
    assert.equal(conversation.state.stage, "identity");
    assert.deepEqual(
      conversation.state.transcript.filter(
        ({ speaker }) => speaker === "visitor",
      ),
      [{ speaker: "visitor", text: suggestion }],
    );
    conversation.dispose();
  },
);

await check("visitor draft never edits the printed owner prefix", async () => {
  const scene = fixture();
  const { conversation, syncs } = scene;
  conversation.resume();
  assert.equal(conversation.setDraft("interrupt", 9), false);
  assert.equal(conversation.submit(), false);
  await scene.drain();
  const prefix = conversation.state.printed;
  assert.equal(
    conversation.setDraft("My reply", 4, {
      inserted: ["y"],
      inputType: "insertText",
    }),
    true,
  );
  assert.equal(conversation.state.printed, prefix);
  assert.equal(conversation.state.text, prefix + "My reply");
  conversation.select(-400);
  assert.equal(syncs.at(-1).caret, prefix.length);
  conversation.select(9999);
  assert.equal(syncs.at(-1).caret, prefix.length + "My reply".length);
  conversation.setDraft("", 0, { inputType: "deleteContentBackward" });
  assert.equal(conversation.state.text, prefix);
  const snapshot = conversation.state;
  snapshot.transcript[0].text = "Changed outside the controller";
  assert.equal(conversation.state.transcript[0].text, OPENING);
  conversation.setDraft("x".repeat(REPLY_LIMIT + 80), 9999);
  assert.equal(conversation.state.draft.length, REPLY_LIMIT);
  assert.equal(conversation.state.caret, REPLY_LIMIT);
  conversation.setDraft(" \n ", 3);
  assert.equal(conversation.submit(), false);
  assert.equal(conversation.state.phase, "reply");
  conversation.dispose();
});

await check(
  "four freeform replies reach ownership and only a chosen name completes it",
  async () => {
    const scene = fixture();
    const { conversation, cues } = scene;
    conversation.resume();
    await scene.drain();
    for (const reply of [
      "I am in a basement.",
      "I came looking for a typewriter.",
    ]) {
      conversation.setDraft(reply, reply.length);
      assert.equal(conversation.submit(), true);
      assert.equal(
        conversation.submit(),
        false,
        "Double Send must not advance another beat",
      );
      assert.equal(conversation.setDraft("interruption", 12), false);
      await scene.drain();
    }
    const third = "I will stay. What happened?";
    conversation.setDraft(third, third.length);
    conversation.submit();
    await scene.until(() => cues.length === 1);
    assert.equal(conversation.state.partial?.speaker, "machine");
    const pausedText = conversation.state.text;
    const pausedPartial = conversation.state.partial;
    conversation.pause();
    await scene.frame(30);
    assert.equal(conversation.state.text, pausedText);
    assert.deepEqual(conversation.state.partial, pausedPartial);
    assert.equal(conversation.setDraft("typing while away", 17), false);
    conversation.resume();
    await scene.drain();
    assert.deepEqual(
      cues,
      ["intrusion"],
      "Resuming cannot repeat the blackout cue",
    );
    assert.equal(conversation.state.stage, "witness");
    assert.equal(
      conversation.state.transcript.filter(
        (entry) => entry.speaker === "machine",
      ).length,
      1,
    );
    const witness = "I found Elias Venn. He was here.";
    conversation.setDraft(witness, witness.length);
    conversation.submit();
    assert.equal(
      conversation.state.completed,
      false,
      "A witness statement cannot complete ownership",
    );
    await scene.drain();
    assert.equal(conversation.state.completed, false);
    assert.equal(conversation.state.stage, "ownership");
    assert.equal(conversation.state.requiresName, true);
    assert.equal(conversation.state.ownerName, null);
    assert.equal(conversation.state.canReply, true);
    assert.equal(conversation.state.replyLimit, OWNER_NAME_LIMIT);
    assert.deepEqual(conversation.state.suggestions, []);
    assert.ok(
      conversation.state.printed.includes("TYPE YOUR NAME OR CHOSEN ALIAS."),
    );
    assert.equal(
      conversation.state.transcript.filter(
        (entry) => entry.speaker === "visitor",
      ).length,
      4,
    );
    conversation.setDraft("𐐀".repeat(OWNER_NAME_LIMIT + 1), 9999);
    assert.equal(conversation.state.draft, "𐐀".repeat(OWNER_NAME_LIMIT));
    assert.equal(conversation.state.draftLength, OWNER_NAME_LIMIT);
    assert.equal(conversation.state.caret, OWNER_NAME_LIMIT * 2);
    conversation.setDraft("", 0);
    for (const invalid of [
      "I refuse",
      "How do I leave?",
      "Elias Venn was here",
    ]) {
      conversation.setDraft(invalid, invalid.length);
      assert.equal(conversation.submit(), true);
      await scene.drain();
      assert.equal(conversation.state.stage, "ownership");
      assert.equal(conversation.state.requiresName, true);
      assert.equal(conversation.state.completed, false);
      assert.equal(conversation.state.ownerName, null);
      assert.match(conversation.state.replyError, /name or alias/);
    }
    const owner = "Mira Desai";
    const nameStart = conversation.state.printed.length;
    conversation.setDraft(owner, owner.length);
    assert.equal(conversation.submit(), true);
    assert.equal(
      conversation.state.completed,
      false,
      "The ending remains printing until its physical strokes settle",
    );
    await scene.drain();
    const completed = conversation.state;
    assert.equal(completed.completed, true);
    assert.equal(completed.canReply, false);
    assert.equal(completed.requiresName, false);
    assert.equal(completed.ownerName, owner);
    assert.equal(completed.replyError, "");
    assert.deepEqual(completed.suggestions, []);
    assert.ok(completed.printed.includes("I can stop typing now."));
    assert.deepEqual(completed.transcript.at(-3), {
      speaker: "visitor",
      text: owner,
    });
    assert.ok(
      !completed.inkSpans.some(
        ({ start, end }) => start < nameStart + owner.length && end > nameStart,
      ),
      "The chosen visitor name keeps its dark ink",
    );
    const ownerLine = completed.printed.indexOf(
      "You are the machine's new owner.",
    );
    assert.ok(
      completed.inkSpans.some(
        ({ start, end }) => start <= ownerLine && ownerLine < end,
      ),
      "Elias still speaks in blood-red ink at checkout",
    );
    assert.equal(conversation.setDraft("after ending", 12), false);
    assert.equal(conversation.submit(), false);
    conversation.dispose();
  },
);

await check("partial skip records every message exactly once", async () => {
  const scene = fixture();
  const { conversation, messages } = scene;
  conversation.resume();
  await scene.until(() => conversation.state.partial?.text.length >= 4);
  assert.equal(conversation.skip(), true);
  assertOpeningOnPaper(conversation.state.printed);
  assert.deepEqual(messages, [{ speaker: "elias", text: OPENING }]);
  assert.equal(conversation.skip(), false);
  conversation.pause();
  conversation.resume();
  await scene.frame(20);
  assert.equal(messages.length, 1);
  assertOpeningOnPaper(conversation.state.printed);
  assert.equal(scene.resets, 1);
  conversation.dispose();
});

await check(
  "reduced motion presents complete messages without letter animation",
  async () => {
    const scene = fixture({ reduced: true });
    const { conversation, writes, syncs } = scene;
    conversation.resume();
    await scene.drain();
    assert.equal(writes.length, 0);
    assertOpeningOnPaper(syncs.at(-1).text);
    assert.equal(conversation.state.canReply, true);
    assert.equal(conversation.state.transcript.length, 1);
    conversation.dispose();
  },
);

await check(
  "printer acknowledgments gate whitespace, line feeds and the reply turn",
  async () => {
    const scene = fixture({ manualIdle: true });
    const { conversation, acknowledgments, writes } = scene;
    conversation.resume();
    await flush();
    await scene.frame(20);
    assert.equal(
      writes.length,
      0,
      "A previous visitor stroke must settle before owner typing",
    );
    acknowledgments[0].release();
    const spaces = [...OPENING]
      .map((character, index) => (/\s/.test(character) ? index : -1))
      .filter((index) => index >= 0);
    for (const boundary of spaces) {
      await scene.until(() =>
        acknowledgments.some((acknowledgment) => !acknowledgment.resolved),
      );
      const pending = acknowledgments.find(
        (acknowledgment) => !acknowledgment.resolved,
      );
      const before = conversation.state.printed;
      const strokeCount = writes.length;
      assert.equal(
        before,
        OPENING.slice(0, boundary),
        "Each space waits after all preceding letters",
      );
      await scene.frame(20);
      assert.equal(
        conversation.state.printed,
        before,
        "Whitespace cannot cancel an unacknowledged slug",
      );
      assert.equal(writes.length, strokeCount);
      pending.release();
      await flush();
      await scene.frame();
      assert.equal(writes.at(-1).options.inserted[0], OPENING[boundary]);
      assert.equal(conversation.state.printed, OPENING.slice(0, boundary + 1));
      if (OPENING[boundary] === "\n") {
        await scene.until(() =>
          acknowledgments.some((acknowledgment) => !acknowledgment.resolved),
        );
        acknowledgments
          .find((acknowledgment) => !acknowledgment.resolved)
          .release();
        await flush();
      }
    }
    await scene.until(() =>
      acknowledgments.some((acknowledgment) => !acknowledgment.resolved),
    );
    assert.equal(conversation.state.printed, OPENING);
    assert.equal(conversation.state.transcript.length, 0);
    await scene.frame(20);
    assert.equal(
      conversation.state.canReply,
      false,
      "The last physical strike has not acknowledged completion",
    );
    assert.equal(conversation.state.printed, OPENING);
    for (let i = 0; i < 100 && conversation.state.phase === "printing"; i++) {
      for (const acknowledgment of acknowledgments)
        if (!acknowledgment.resolved) acknowledgment.release();
      await scene.frame();
    }
    assert.equal(conversation.state.canReply, true);
    assertOpeningOnPaper(conversation.state.printed);
    assert.equal(conversation.state.transcript.length, 1);
    assert.ok(
      acknowledgments.length >= spaces.length + 4,
      "The roller feed acknowledges both its preceding slugs and its own motion",
    );
    conversation.dispose();
  },
);

await check(
  "pause at a whitespace boundary requires a fresh printer acknowledgment",
  async () => {
    const scene = fixture({ manualIdle: true });
    const { conversation, acknowledgments } = scene;
    conversation.resume();
    await flush();
    acknowledgments[0].release();
    await scene.until(() => acknowledgments.length === 2);
    assert.equal(conversation.state.printed, "Leave");
    conversation.pause();
    conversation.resume();
    await scene.until(() => acknowledgments.length === 3);
    acknowledgments[1].release();
    await scene.frame(20);
    assert.equal(
      conversation.state.printed,
      "Leave",
      "The canceled acknowledgment cannot authorize a space",
    );
    acknowledgments[2].release();
    await flush();
    await scene.frame();
    assert.equal(conversation.state.printed, "Leave ");
    scene.setManualIdle(false);
    await scene.drain();
    assertOpeningOnPaper(conversation.state.printed);
    conversation.dispose();
  },
);

await check(
  "stale acknowledgments cannot mutate paused, skipped or disposed turns",
  async () => {
    const paused = fixture({ manualIdle: true });
    paused.conversation.resume();
    await flush();
    paused.conversation.pause();
    paused.acknowledgments[0].release();
    await paused.frame(20);
    assert.equal(paused.conversation.state.text, "");
    assert.equal(paused.conversation.state.paused, true);
    paused.conversation.resume();
    paused.setManualIdle(false);
    await paused.drain();
    assertOpeningOnPaper(paused.conversation.state.printed);
    assert.equal(paused.messages.length, 1);
    paused.conversation.dispose();

    const skipped = fixture({ manualIdle: true });
    skipped.conversation.resume();
    await flush();
    skipped.acknowledgments[0].release();
    await skipped.until(() => skipped.acknowledgments.length === 2);
    skipped.conversation.skip();
    skipped.conversation.setDraft("My own next line", 16);
    const skippedState = skipped.conversation.state;
    skipped.acknowledgments[1].release();
    await skipped.frame(20);
    assert.deepEqual(skipped.conversation.state, skippedState);
    assert.equal(skipped.messages.length, 1);
    skipped.conversation.dispose();

    const disposed = fixture({ manualIdle: true });
    disposed.conversation.resume();
    await flush();
    disposed.conversation.dispose();
    disposed.acknowledgments[0].release();
    disposed.conversation.resume();
    await disposed.frame(20);
    assert.equal(disposed.writes.length, 0);
    assert.equal(disposed.messages.length, 0);
    assert.equal(disposed.conversation.state.canReply, false);
    assert.equal(disposed.conversation.setDraft("too late", 8), false);
    assert.equal(disposed.conversation.submit(), false);
    assert.equal(disposed.conversation.skip(), false);
  },
);

console.log(`Correspondent conversation passed: ${checks.join("; ")}.`);
