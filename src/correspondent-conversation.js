import { createCorrespondentStory } from "./correspondent-story.js";

export const REPLY_LIMIT = 240;
export const OWNER_NAME_LIMIT = 40;

// Owns the paper transcript and the editable reply separately. The renderer
// receives one character at a time, through the same mechanism as native input.
export function createCorrespondentConversation({
  write,
  sync,
  reset,
  whenIdle,
  reducedMotion = () => false,
  onChange = () => {},
  onMessage = () => {},
  onCue = () => {},
}) {
  const story = createCorrespondentStory();
  const transcript = [];
  const inkSpans = [];
  let phase = "idle";
  let paused = true;
  let disposed = false;
  let printed = "";
  let draft = "";
  let caret = 0;
  let queue = [];
  let waiting = false;
  let generation = 0;
  let elapsed = 0;
  let delay = 500;
  let replyError = "";

  const requiresName = () => story.stage === "ownership" && !story.completed;

  const inkSnapshot = () => inkSpans.map((span) => ({ ...span }));
  function appendPrinted(value, speaker) {
    const start = printed.length;
    printed += value;
    if (speaker !== "elias" || !value.length) return;
    const previous = inkSpans.at(-1);
    if (previous?.end === start) previous.end = printed.length;
    else inkSpans.push({ start, end: printed.length });
  }

  function snapshot() {
    return {
      phase,
      paused,
      stage: story.stage,
      completed: phase === "complete",
      requiresName: requiresName(),
      ownerName: story.ownerName ?? null,
      suggestions: [...(story.suggestions ?? [])],
      replyLimit: requiresName() ? OWNER_NAME_LIMIT : REPLY_LIMIT,
      draftLength: requiresName() ? [...draft].length : draft.length,
      replyError,
      canReply: phase === "reply" && !paused && !disposed,
      speaker: queue.find((part) => part.speaker)?.speaker ?? "elias",
      draft,
      caret,
      printed,
      text: printed + draft,
      transcript: transcript.map((entry) => ({ ...entry })),
      inkSpans: inkSnapshot(),
      partial:
        queue[0]?.speaker && queue[0].offset
          ? {
              speaker: queue[0].speaker,
              text: queue[0].text.slice(0, queue[0].offset),
            }
          : null,
    };
  }
  const notify = () => onChange(snapshot());

  function record(speaker, text) {
    const entry = { speaker, text };
    transcript.push(entry);
    onMessage({ ...entry });
  }

  function queueMessages(messages) {
    let tail = printed;
    queue = [];
    for (const message of messages) {
      if (tail && !tail.endsWith("\n")) {
        queue.push({ text: "\n", offset: 0 });
        tail += "\n";
      }
      queue.push({ ...message, offset: 0, cued: false });
      tail += message.text;
    }
    // Feed a clean writing line for the visitor, using the physical roller.
    if (!story.completed) queue.push({ text: "\n", offset: 0 });
    phase = "printing";
    elapsed = 0;
    delay = 500;
    notify();
    settle(() => {});
  }

  function finishBatch() {
    phase = story.completed ? "complete" : "reply";
    sync(printed + draft, printed.length + caret, inkSnapshot());
    notify();
  }

  function finishPart() {
    const part = queue.shift();
    if (part.speaker) record(part.speaker, part.text);
    if (!queue.length) finishBatch();
    else {
      elapsed = 0;
      delay = part.speaker ? 400 : 60;
      notify();
    }
  }

  function settle(next) {
    const token = generation;
    waiting = true;
    Promise.resolve()
      .then(whenIdle)
      .then(() => {
        if (disposed || paused || token !== generation) return;
        waiting = false;
        next();
      });
  }

  function tick(milliseconds) {
    if (disposed || paused || phase !== "printing" || waiting) return;
    if (reducedMotion()) {
      skip();
      return;
    }
    elapsed += Math.max(0, Math.min(milliseconds, 100));
    if (elapsed < delay) return;
    elapsed = 0;
    const part = queue[0];
    if (!part) return finishBatch();
    if (part.offset === part.text.length) {
      settle(finishPart);
      return;
    }
    if (part.cue && !part.cued) {
      part.cued = true;
      onCue(part.cue);
    }
    const character = String.fromCodePoint(part.text.codePointAt(part.offset));
    // Native whitespace edits intentionally reconcile pending ink immediately.
    // An automatic writer must finish its queued slugs BEFORE that boundary,
    // otherwise a repeated letter could appear without its physical strike.
    if (/\s/.test(character) && !part.controlReady) {
      part.controlReady = true;
      settle(() => {
        elapsed = delay;
      });
      return;
    }
    part.controlReady = false;
    part.offset += character.length;
    appendPrinted(character, part.speaker);
    write(printed, printed.length, {
      inserted: [character],
      inputType: character === "\n" ? "insertLineBreak" : "insertText",
      inkSpans: inkSnapshot(),
    });
    delay = character === " " ? 70 : part.speaker === "machine" ? 75 : 105;
    if (/[.!?]/.test(character)) delay += 160;
    if (character === "\n") settle(() => {});
  }

  function skip() {
    if (disposed || phase !== "printing") return false;
    generation++;
    waiting = false;
    reset();
    for (const part of queue) {
      appendPrinted(part.text.slice(part.offset), part.speaker);
      if (part.speaker) record(part.speaker, part.text);
    }
    queue = [];
    finishBatch();
    return true;
  }

  return {
    get state() {
      return snapshot();
    },
    tick,
    skip,
    resume() {
      if (disposed) return;
      paused = false;
      if (phase === "idle") queueMessages(story.start());
      else notify();
    },
    pause() {
      if (disposed || paused) return;
      paused = true;
      generation++;
      waiting = false;
      if (queue[0]) queue[0].controlReady = false;
      notify();
    },
    setDraft(value, selection, options = {}) {
      if (disposed || paused || phase !== "reply") return false;
      draft = requiresName()
        ? [...value].slice(0, OWNER_NAME_LIMIT).join("")
        : value.slice(0, REPLY_LIMIT);
      caret = Math.max(0, Math.min(selection, draft.length));
      write(printed + draft, printed.length + caret, {
        ...options,
        inkSpans: inkSnapshot(),
      });
      notify();
      return true;
    },
    select(selection) {
      if (disposed || phase !== "reply") return;
      caret = Math.max(0, Math.min(selection, draft.length));
      sync(printed + draft, printed.length + caret, inkSnapshot());
    },
    submit() {
      if (disposed || paused || phase !== "reply" || !draft.trim())
        return false;
      const naming = requiresName();
      const messages = story.reply(draft);
      if (!messages.length) return false;
      replyError =
        naming && !story.completed
          ? "Enter a name or alias, up to 40 characters. You can always use Go back."
          : "";
      printed += draft;
      record("visitor", draft);
      draft = "";
      caret = 0;
      queueMessages(messages);
      return true;
    },
    dispose() {
      disposed = true;
      paused = true;
      generation++;
      queue = [];
      waiting = false;
    },
  };
}
