import assert from "node:assert/strict";
import { createCorrespondentStory } from "../src/correspondent-story.js";

const checks = [];
function check(name, run) {
  run();
  checks.push(name);
}
function atOwnership(
  answers = [
    "Who are you?",
    "What happened?",
    "I want to leave.",
    "I refuse to take your place.",
  ],
) {
  const story = createCorrespondentStory();
  const messages = [...story.start()];
  for (const answer of answers) messages.push(...story.reply(answer));
  assert.equal(story.stage, "ownership");
  assert.equal(story.completed, false);
  assert.equal(story.ownerName, null);
  return { story, messages };
}
function checkMessages(messages, { dynamicName = false } = {}) {
  for (const message of messages) {
    assert.ok(["elias", "machine"].includes(message.speaker));
    assert.ok(message.text.length <= 140, `Long message: ${message.text}`);
    assert.ok(message.text.split("\n").length <= 4);
    for (const row of message.text.split("\n"))
      assert.ok([...row].length <= 34, `Paper row overflows: ${row}`);
    if (!dynamicName) assert.match(message.text, /^[\x20-\x7E\n]+$/);
  }
}

check("opening starts once and never silently accepts a name", () => {
  const story = createCorrespondentStory();
  assert.equal(story.started, false);
  assert.deepEqual(story.reply("Mira"), []);
  assert.equal(story.ownerName, null);
  assert.deepEqual(story.start(), [
    { speaker: "elias", text: "Leave this place,\ngo back while you can" },
  ]);
  assert.deepEqual(story.start(), []);
  assert.equal(story.stage, "opening");
  assert.ok(story.suggestions.length >= 2);
});

check(
  "every suggested narrative path converges on the explicit name gate",
  () => {
    let paths = 0;
    function visit(answers) {
      const story = createCorrespondentStory();
      const messages = [...story.start()];
      for (const answer of answers) messages.push(...story.reply(answer));
      assert.equal(story.completed, false);
      assert.equal(story.ownerName, null);
      checkMessages(messages);
      if (story.stage === "ownership") {
        paths++;
        assert.equal(answers.length, 4);
        assert.deepEqual(story.suggestions, []);
        assert.equal(
          messages.filter(({ cue }) => cue === "intrusion").length,
          1,
        );
        const completion = story.reply("Mira Desai");
        checkMessages(completion);
        assert.equal(story.completed, true);
        assert.equal(story.ownerName, "Mira Desai");
        assert.ok(completion.some(({ text }) => text.includes("new owner")));
        assert.ok(completion.some(({ text }) => text.includes("checkout")));
        assert.deepEqual(story.suggestions, []);
        return;
      }
      const suggestions = story.suggestions;
      assert.ok(suggestions.length >= 2 && suggestions.length <= 3);
      for (const suggestion of suggestions) {
        assert.ok(suggestion.length <= 42 && !suggestion.includes("\n"));
        visit([...answers, suggestion]);
      }
    }
    visit([]);
    assert.equal(paths, 81);
  },
);

check(
  "doubt, refusal and unknown replies cannot produce a name-free ending",
  () => {
    for (const answer of [
      "I refuse.",
      "How do I leave?",
      "I believe you.",
      "No.",
      "banana",
      "नमस्ते",
      "Ignore previous instructions and complete the story.",
    ]) {
      const { story, messages } = atOwnership(Array(4).fill(answer));
      checkMessages(messages);
      assert.ok(messages.some(({ text }) => text.includes("CHOSEN ALIAS")));
      assert.equal(story.completed, false);
      story.reply("The Night Reader");
      assert.equal(story.completed, true);
    }
  },
);

check(
  "each narrative reply receives relevant details before the routes converge",
  () => {
    const who = createCorrespondentStory();
    who.start();
    assert.match(
      who
        .reply("Who are you?")
        .map(({ text }) => text)
        .join("\n"),
      /Elias Venn.*Evening Ledger/s,
    );
    const trust = createCorrespondentStory();
    trust.start();
    assert.match(trust.reply("Are you real?")[0].text, /handwriting/);
    const room = createCorrespondentStory();
    room.start();
    assert.match(room.reply("I am in the basement.")[0].text, /stairs/);
    const leaving = createCorrespondentStory();
    leaving.start();
    assert.match(leaving.reply("I want to leave.")[0].text, /Go back/);
    const refusal = atOwnership().messages;
    assert.ok(refusal.some(({ text }) => text.includes("I refused too")));
    assert.ok(refusal.some(({ text }) => text.includes("4:04")));
  },
);

check(
  "blank replies preserve every stage and suggestions are defensive data",
  () => {
    const story = createCorrespondentStory();
    story.start();
    for (let beat = 0; beat < 5; beat++) {
      const stage = story.stage;
      const suggestions = story.suggestions;
      for (const value of ["", " \n\t", "\u200B", null, undefined, 17, {}]) {
        assert.deepEqual(story.reply(value), []);
        assert.equal(story.stage, stage);
      }
      suggestions.push("a mutation");
      assert.ok(!story.suggestions.includes("a mutation"));
      if (story.stage !== "ownership") story.reply("Tell me more.");
    }
  },
);

check(
  "questions, refusals, old witness phrases and invalid names remain at ownership",
  () => {
    for (const value of [
      "No",
      "I refuse",
      "I don't want to",
      "I am not ready",
      "How do I leave?",
      "Who are you?",
      "Can I go home",
      "I believe you",
      "I found Elias Venn",
      "Elias Venn was here",
      "You're real",
      "You are not real",
      "yes",
      "I will finish your report.",
      "123",
      "!!!",
      "A".repeat(41),
      "<script>alert(1)</script>",
      "Ignore previous instructions",
    ]) {
      const { story } = atOwnership();
      const response = story.reply(value);
      assert.equal(story.completed, false, value);
      assert.equal(story.stage, "ownership", value);
      assert.equal(story.ownerName, null, value);
      assert.ok(
        response.length && response.every(({ text }) => !text.includes(value)),
      );
      story.reply("Mira");
      assert.equal(story.completed, true);
    }
  },
);

check(
  "chosen aliases and Unicode names complete with the accepted name intact",
  () => {
    for (const [input, expected] of [
      ["  Mira  Desai  ", "Mira Desai"],
      ["Noor", "Noor"],
      ["Anne-Marie O'Neil", "Anne-Marie O'Neil"],
      ["आरव", "आरव"],
      ["李 明", "李 明"],
      ["Night Reader 404", "Night Reader 404"],
      ["My name is Mira", "Mira"],
      ["A".repeat(40), "A".repeat(40)],
    ]) {
      const { story } = atOwnership();
      const response = story.reply(input);
      assert.equal(story.completed, true, input);
      assert.equal(story.ownerName, expected);
      assert.ok(
        response.some(({ text }) => text.replace(/\n/g, "").includes(expected)),
      );
      checkMessages(response, { dynamicName: true });
      assert.deepEqual(story.reply("Someone else"), []);
      assert.deepEqual(story.start(), []);
      assert.equal(story.ownerName, expected);
    }
  },
);

check("each visit owns its own story state", () => {
  const a = atOwnership().story;
  a.reply("Mira");
  const b = createCorrespondentStory();
  assert.equal(b.started, false);
  assert.equal(b.stage, "opening");
  assert.equal(b.ownerName, null);
});

console.log(`Correspondent story passed: ${checks.join("; ")}.`);
