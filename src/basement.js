import { gsap } from "gsap";
import { bulbStateAt } from "./room-opening.js";
import { createPhysicalScene } from "./physical-scene.js";
import { loadRoomSurfaceAssets } from "./room-surface-assets.js";
import { createBasementAudio } from "./basement-audio.js";
import { nextFootstep } from "./walking-gait.js";
import { createCorrespondentConversation } from "./correspondent-conversation.js";
import { saveOwnership } from "./ownership.js";

const shiftedVirtualCharacters = {
  1: "!",
  2: "@",
  3: "#",
  4: "$",
  5: "%",
  6: "^",
  7: "&",
  8: "*",
  9: "(",
  0: ")",
  "-": "_",
  "=": "+",
  "[": "{",
  "]": "}",
  ";": ":",
  "'": '"',
  ",": "<",
  ".": ">",
  "/": "?",
  "\\": "|",
  "`": "~",
};

export async function initBasement() {
  const paper = document.querySelector("#paper-interface");
  const textarea = document.querySelector("#message");
  const approach = document.querySelector("#approach");
  const status = document.querySelector("#scene-status");
  const roomCaption = document.querySelector(".room-caption");
  const deskCaption = document.querySelector("#desk-caption");
  const sceneHost = document.querySelector("#basement-scene");
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const motionToggle = document.querySelector("#motion-toggle");
  const lightToggle = document.querySelector("#light-toggle");
  const soundToggle = document.querySelector("#sound-toggle");
  const sendReply = document.querySelector("#send-reply");
  const skipPrinting = document.querySelector("#skip-printing");
  const storyTurn = document.querySelector("#story-turn");
  const storyEnding = document.querySelector("#story-ending");
  const conversationDialog = document.querySelector("#conversation-dialog");
  const conversationLog = document.querySelector("#conversation-log");
  const announcement = document.querySelector("#story-announcement");
  const fallbackTranscript = document.querySelector("#fallback-transcript");
  const replySuggestions = document.querySelector("#reply-suggestions");
  const replyOptions = document.querySelector("#reply-options");
  const replyError = document.querySelector("#reply-error");
  document.querySelector(".reply-actions").append(storyEnding);
  const abort = new AbortController();
  const { signal } = abort;
  const openedAt = performance.now();
  const pointer = { x: 0, y: 0 };
  const head = { x: 0, y: 0 };
  const travel = { progress: 0, elapsed: 0, duration: 0 };
  let state = "room",
    stillCamera = media.matches,
    steadyLight = media.matches,
    currentLight = { power: 1, heat: 1 },
    lastValue = textarea.value,
    composing = false,
    timeline,
    tilted = false,
    reading = false,
    virtualShift = false,
    lastFootfall = -1,
    visual,
    conversation,
    sceneFailed = false,
    storyBlackout = 0,
    knownOwner = false,
    previousPhase = "idle",
    ownershipRecorded = false,
    checkoutRemaining = null,
    checkoutTarget = "/checkout/",
    shownSuggestions = "",
    soundWanted = true,
    windowActive = document.hasFocus();
  const audio = createBasementAudio({ onStateChange: syncSound });
  const cameraMotion = () => !media.matches && !stillCamera;
  const [, surfaceMaps] = await Promise.all([
    document.fonts.ready,
    loadRoomSurfaceAssets(),
  ]);
  function nativeVisual() {
    return {
      draw() {},
      resize() {},
      write() {},
      syncSelection() {},
      keyDown() {},
      keyUp() {},
      reset() {},
      setFocus() {},
      setView() {},
      setStoryLight() {},
      dispose() {},
      whenIdle: () => Promise.resolve(),
    };
  }
  function showNativeStory() {
    sceneFailed = true;
    storyBlackout = 0;
    document.body.classList.add("scene-fallback");
    sceneHost.replaceChildren();
    roomCaption.hidden = true;
    deskCaption.hidden = paper.hidden = false;
    document.querySelector("#fallback-writing").hidden = false;
    document.querySelector("#tilt-view").disabled = true;
    document.querySelector("#read-paper").disabled = true;
    setState("desk");
    audio.dispose();
    soundToggle.disabled = true;
    soundToggle.textContent = "Sound unavailable";
    if (conversation) resumeConversation();
  }
  try {
    visual = createPhysicalScene(sceneHost, {
      surfaceMaps,
      motionEnabled: () => !media.matches,
      onApproach: enterDesk,
      onPaper: focusPaper,
      onVirtualKey: virtualKey,
      onMechanism: (kind, character) => audio.mechanism(kind, character),
      onContextLost() {
        conversation?.pause();
        visual?.dispose();
        visual = nativeVisual();
        showNativeStory();
      },
    });
  } catch (error) {
    console.warn("The room is unavailable; opening the readable story.", error);
    visual = nativeVisual();
    sceneFailed = true;
  }

  function restoreStoryLight() {
    if (!storyBlackout) return;
    storyBlackout = 0;
    visual.setStoryLight(null);
  }

  function renderFallback(snapshot) {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    for (const { start, end } of snapshot.inkSpans) {
      fragment.append(
        document.createTextNode(snapshot.printed.slice(offset, start)),
      );
      const ownerText = document.createElement("span");
      ownerText.className = "owner-ink";
      ownerText.textContent = snapshot.printed.slice(start, end);
      fragment.append(ownerText);
      offset = end;
    }
    fragment.append(document.createTextNode(snapshot.printed.slice(offset)));
    fallbackTranscript.replaceChildren(fragment);
  }

  function updateConversation(snapshot) {
    document.body.dataset.storyStage = snapshot.stage;
    if (textarea.value !== snapshot.draft) textarea.value = snapshot.draft;
    lastValue = snapshot.draft;
    textarea.readOnly = !snapshot.canReply;
    textarea.maxLength = snapshot.requiresName ? 80 : snapshot.replyLimit;
    textarea.setAttribute(
      "aria-label",
      snapshot.requiresName
        ? "Enter a name or alias on the typewriter"
        : "Write on the typewriter paper",
    );
    sendReply.textContent = snapshot.requiresName
      ? "Claim the machine"
      : "Send reply";
    sendReply.disabled = !snapshot.canReply || !snapshot.draft.trim();
    sendReply.hidden = snapshot.completed;
    document.querySelector("#focus-paper").hidden = snapshot.completed;
    document.querySelector("#focus-paper").disabled = !snapshot.canReply;
    skipPrinting.hidden = snapshot.phase !== "printing" || snapshot.paused;
    storyEnding.hidden = !snapshot.completed;
    document.querySelector("#reply-help").textContent = snapshot.completed
      ? "Your name is on the page. Opening checkout..."
      : snapshot.requiresName
        ? "Type a name or alias to become the machine's owner. This is part of the story."
        : "Write your reply on the paper. Enter starts a new line.";
    replySuggestions.hidden =
      !snapshot.canReply ||
      snapshot.requiresName ||
      !snapshot.suggestions.length;
    const suggestionsKey = snapshot.suggestions.join("\n");
    if (suggestionsKey !== shownSuggestions) {
      shownSuggestions = suggestionsKey;
      replyOptions.replaceChildren(
        ...snapshot.suggestions.map((suggestion) => {
          const item = document.createElement("li");
          item.textContent = suggestion;
          return item;
        }),
      );
    }
    replyError.hidden = !snapshot.canReply || !snapshot.replyError;
    replyError.textContent = snapshot.replyError;
    document.querySelector("#paper-count").textContent =
      `${snapshot.draftLength} / ${snapshot.replyLimit}`;
    storyTurn.textContent = snapshot.completed
      ? "It has your name now."
      : snapshot.paused
        ? "The page is waiting."
        : snapshot.phase === "reply"
          ? snapshot.requiresName
            ? "The machine is waiting for a name."
            : "Your turn. Type your answer."
          : snapshot.speaker === "machine"
            ? "The machine has taken over."
            : knownOwner
              ? "Elias is writing."
              : "Something is writing.";
    if (snapshot.completed && !ownershipRecorded) {
      ownershipRecorded = true;
      checkoutTarget = saveOwnership(snapshot.ownerName)
        ? "/checkout/"
        : "/checkout/#name-needed";
      storyEnding.href = checkoutTarget;
      checkoutRemaining = 1.2;
      document.querySelector("#location-note").textContent =
        "The machine has a new owner.";
    }
    if (snapshot.phase !== previousPhase)
      visual.setFocus(snapshot.canReply && document.activeElement === textarea);
    if (
      previousPhase === "printing" &&
      snapshot.canReply &&
      state === "desk" &&
      finePointer.matches &&
      !conversationDialog.open &&
      [
        document.body,
        textarea,
        skipPrinting,
        document.querySelector("#focus-paper"),
      ].includes(document.activeElement)
    )
      textarea.focus({ preventScroll: true });
    previousPhase = snapshot.phase;
    if (sceneFailed) renderFallback(snapshot);
  }

  conversation = createCorrespondentConversation({
    write(text, selection, options) {
      visual.write(text, selection, options);
      if (sceneFailed) {
        renderFallback(conversation.state);
        fallbackTranscript.scrollTop = fallbackTranscript.scrollHeight;
      }
    },
    sync: (text, selection, inkSpans) =>
      visual.syncSelection(text, selection, inkSpans),
    reset: () => visual.reset(),
    whenIdle: () => visual.whenIdle(),
    reducedMotion: () => media.matches || sceneFailed,
    onChange: updateConversation,
    onMessage(entry) {
      if (entry.speaker === "elias" && entry.text.includes("Elias Venn"))
        knownOwner = true;
      const label =
        entry.speaker === "visitor"
          ? "You"
          : entry.speaker === "machine"
            ? "The machine"
            : knownOwner
              ? "Elias Venn"
              : "The correspondent";
      const item = document.createElement("li");
      item.className = "conversation-entry";
      item.dataset.speaker = entry.speaker;
      const speaker = document.createElement("strong");
      speaker.className = "conversation-speaker";
      speaker.textContent = label;
      const text = document.createElement("p");
      text.className = "conversation-text";
      text.textContent = entry.text;
      item.append(speaker, text);
      conversationLog.append(item);
      if (entry.speaker !== "visitor")
        announcement.textContent = `${label}: ${entry.text}`;
    },
    onCue(cue) {
      if (
        cue === "intrusion" &&
        !media.matches &&
        !steadyLight &&
        !sceneFailed
      ) {
        storyBlackout = 0.72;
        visual.setStoryLight(0);
        audio.setLight(0);
      }
    },
  });

  function resize() {
    visual.resize();
    draw();
  }

  function draw() {
    // The writing view holds its light steady, just like the rendered bulb.
    audio.setLight(
      storyBlackout > 0 ? 0 : travel.progress > 0 ? 1 : currentLight.power,
    );
    audio.setProximity(travel.progress);
    if ((state === "approaching" || state === "leaving") && cameraMotion()) {
      const footfall = nextFootstep({
        ...travel,
        leaving: state === "leaving",
        latency: audio.outputLatency,
        lastFootfall,
      });
      if (footfall) {
        lastFootfall = footfall.index;
        if (footfall.intensity)
          audio.step(footfall.index, footfall.intensity, footfall.delay);
      }
    }
    visual.draw(
      travel.progress,
      head.x,
      head.y,
      currentLight,
      cameraMotion(),
      travel.elapsed,
    );
  }

  function tick(_time, delta) {
    if (document.hidden) return;
    if (
      checkoutRemaining !== null &&
      state === "desk" &&
      windowActive &&
      !conversationDialog.open
    ) {
      checkoutRemaining -= Math.min(delta / 1000, 0.1);
      if (checkoutRemaining <= 0) {
        checkoutRemaining = null;
        location.assign(checkoutTarget);
        return;
      }
    }
    if (storyBlackout > 0) {
      const remaining = storyBlackout - Math.min(delta / 1000, 0.1);
      if (remaining <= 0) restoreStoryLight();
      else storyBlackout = remaining;
    }
    if (state === "desk" && windowActive && !conversationDialog.open)
      conversation.tick(delta);
    if (state === "room" && !media.matches && !(stillCamera && steadyLight)) {
      const amount = 1 - Math.exp(-Math.min(delta / 1000, 0.1) / 0.14);
      head.x += (pointer.x - head.x) * amount;
      head.y += (pointer.y - head.y) * amount;
      currentLight = steadyLight
        ? { power: 1, heat: 1 }
        : bulbStateAt((performance.now() - openedAt) / 1000);
    }
    draw();
  }

  function setState(next) {
    state = next;
    document.body.dataset.state = next;
  }

  function enterDesk() {
    if (state !== "room") return;
    windowActive = true;
    setState("approaching");
    approach.disabled = true;
    status.textContent = "Approaching the typewriter.";
    const duration = cameraMotion() ? 4.8 : 0;
    travel.duration = duration;
    travel.elapsed = 0;
    lastFootfall = -1;
    timeline?.kill();
    gsap.to(roomCaption, { opacity: 0, duration: duration ? 0.35 : 0 });
    timeline = gsap.to(travel, {
      progress: 1,
      duration,
      ease: "none",
      onUpdate() {
        travel.elapsed = this.time();
        draw();
      },
      onComplete() {
        setState("desk");
        roomCaption.hidden = true;
        deskCaption.hidden = false;
        paper.hidden = false;
        status.textContent = "The typewriter has something to say.";
        document.querySelector("#location-note").textContent =
          "The same machine. A different kind of conversation.";
        draw();
        resumeConversation();
      },
    });
  }

  function leaveDesk() {
    if (state !== "desk") return;
    if (sceneFailed) {
      location.assign("/");
      return;
    }
    conversation.pause();
    restoreStoryLight();
    setState("leaving");
    textarea.blur();
    resetMechanisms();
    paper.hidden = true;
    deskCaption.hidden = true;
    roomCaption.hidden = false;
    approach.disabled = true;
    status.textContent = "Stepping away from the desk.";
    const duration = cameraMotion() ? 3.8 : 0;
    travel.duration = duration;
    travel.elapsed = 0;
    lastFootfall = -1;
    timeline?.kill();
    timeline = gsap.to(travel, {
      progress: 0,
      duration,
      ease: "none",
      onUpdate() {
        travel.elapsed = this.time();
        draw();
      },
      onComplete() {
        setState("room");
        currentLight =
          steadyLight || media.matches
            ? { power: 1, heat: 1 }
            : bulbStateAt((performance.now() - openedAt) / 1000);
        approach.disabled = false;
        gsap.to(roomCaption, { opacity: 1, duration: duration ? 0.28 : 0 });
        status.textContent = "The basement is quiet.";
        document.querySelector("#location-note").textContent =
          "Below the shop. Beyond the catalogue.";
        approach.focus({ preventScroll: true });
        draw();
      },
    });
  }

  function commitWriting(inputType = "") {
    if (!conversation.state.canReply) {
      textarea.value = lastValue = conversation.state.draft;
      return;
    }
    const value = textarea.value,
      before = lastValue;
    lastValue = value;
    // Comparing both ends covers caret edits and selected-text replacements,
    // including a completed IME composition, without delaying native input.
    let start = 0,
      endBefore = before.length,
      endAfter = value.length;
    while (
      start < endBefore &&
      start < endAfter &&
      before[start] === value[start]
    )
      start++;
    while (
      endBefore > start &&
      endAfter > start &&
      before[endBefore - 1] === value[endAfter - 1]
    ) {
      endBefore--;
      endAfter--;
    }
    const inserted = [...value.slice(start, endAfter)];
    conversation.setDraft(value, textarea.selectionStart, {
      inserted,
      inputType,
    });
  }

  function focusPaper() {
    if (state !== "desk" || !conversation.state.canReply) return;
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    conversation.select(textarea.selectionStart);
  }
  function resetMechanisms() {
    virtualShift = false;
    visual.reset();
  }
  function virtualKey(character) {
    if (state !== "desk" || !conversation.state.canReply) return;
    if (character.startsWith("shift")) {
      virtualShift = !virtualShift;
      if (virtualShift) visual.keyDown("shift");
      else visual.keyUp("shift");
      return;
    }
    textarea.focus({ preventScroll: true });
    let start = textarea.selectionStart,
      end = textarea.selectionEnd;
    const deleting = character === "backspace";
    if (deleting && start === end) start = Math.max(0, start - 1);
    const value = deleting
      ? ""
      : character === "Enter"
        ? "\n"
        : virtualShift
          ? (shiftedVirtualCharacters[character] ?? character.toUpperCase())
          : character;
    if (
      textarea.value.length - (end - start) + value.length >
      textarea.maxLength
    )
      return;
    textarea.setRangeText(value, start, end, "end");
    commitWriting(deleting ? "deleteContentBackward" : "insertText");
    virtualShift = false;
    visual.keyUp("shift");
  }
  textarea.addEventListener("focus", () => visual.setFocus(true), { signal });
  textarea.addEventListener("blur", () => visual.setFocus(false), { signal });
  document
    .querySelector("#focus-paper")
    .addEventListener("click", focusPaper, { signal });
  function submitReply() {
    if (!composing && conversation.submit()) visual.setFocus(false);
  }
  sendReply.addEventListener("click", submitReply, { signal });
  skipPrinting.addEventListener(
    "click",
    () => {
      restoreStoryLight();
      conversation.skip();
    },
    { signal },
  );
  document.querySelector("#read-conversation").addEventListener(
    "click",
    () => {
      conversation.pause();
      visual.reset();
      restoreStoryLight();
      const snapshot = conversation.state;
      for (const entry of [
        snapshot.partial,
        snapshot.draft ? { speaker: "visitor", text: snapshot.draft } : null,
      ].filter(Boolean)) {
        const item = document.createElement("li");
        item.className = "conversation-entry conversation-preview";
        item.dataset.speaker = entry.speaker;
        const label = document.createElement("strong");
        label.className = "conversation-speaker";
        label.textContent =
          entry.speaker === "visitor"
            ? "Your unfinished reply"
            : "Still being written";
        const text = document.createElement("p");
        text.className = "conversation-text";
        text.textContent = entry.text;
        item.append(label, text);
        conversationLog.append(item);
      }
      conversationDialog.showModal();
    },
    { signal },
  );
  function resumeConversation() {
    if (
      state === "desk" &&
      windowActive &&
      !document.hidden &&
      !conversationDialog.open
    )
      conversation.resume();
  }
  conversationDialog.addEventListener(
    "close",
    () => {
      conversationLog
        .querySelectorAll(".conversation-preview")
        .forEach((entry) => entry.remove());
      resumeConversation();
    },
    { signal },
  );
  document.querySelector("#tilt-view").addEventListener(
    "click",
    (event) => {
      tilted = !tilted;
      event.currentTarget.setAttribute("aria-pressed", String(tilted));
      visual.setView(tilted ? 1 : 0, reading ? 1 : 0);
    },
    { signal },
  );
  document.querySelector("#read-paper").addEventListener(
    "click",
    (event) => {
      reading = !reading;
      event.currentTarget.setAttribute("aria-pressed", String(reading));
      event.currentTarget.textContent = reading ? "See machine" : "Read paper";
      visual.setView(tilted ? 1 : 0, reading ? 1 : 0);
    },
    { signal },
  );

  textarea.addEventListener(
    "compositionstart",
    () => {
      composing = true;
    },
    { signal },
  );
  textarea.addEventListener(
    "compositionend",
    () => {
      composing = false;
      commitWriting("insertCompositionText");
    },
    { signal },
  );
  textarea.addEventListener(
    "input",
    (event) => {
      if (!composing && !event.isComposing) commitWriting(event.inputType);
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (conversationDialog.open) return;
      if (
        event.key === "Enter" &&
        (event.ctrlKey || event.metaKey) &&
        document.activeElement === textarea &&
        !composing &&
        !event.isComposing
      ) {
        event.preventDefault();
        submitReply();
        return;
      }
      if (
        state === "desk" &&
        conversation.state.canReply &&
        document.activeElement === textarea &&
        !composing &&
        !event.isComposing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key !== "Enter"
      )
        visual.keyDown(event.key);
      if (
        event.key === "Enter" &&
        document.activeElement === document.body &&
        state === "room"
      ) {
        event.preventDefault();
        enterDesk();
      }
      if (
        event.key === "Escape" &&
        state === "desk" &&
        !composing &&
        !event.isComposing
      )
        leaveDesk();
    },
    { signal },
  );
  document.addEventListener(
    "keyup",
    (event) => {
      visual.keyUp(event.key);
      if (
        state === "desk" &&
        conversation.state.canReply &&
        /^(Arrow|Home|End|Page)/.test(event.key)
      )
        conversation.select(textarea.selectionStart);
    },
    { signal },
  );
  approach.addEventListener("click", enterDesk, { signal });
  document
    .querySelector("#leave-desk")
    .addEventListener("click", leaveDesk, { signal });

  function syncSettings() {
    if (steadyLight || media.matches) restoreStoryLight();
    motionToggle.setAttribute(
      "aria-pressed",
      String(stillCamera || media.matches),
    );
    lightToggle.setAttribute(
      "aria-pressed",
      String(steadyLight || media.matches),
    );
    if (steadyLight || media.matches) currentLight = { power: 1, heat: 1 };
    if (stillCamera || media.matches)
      pointer.x = pointer.y = head.x = head.y = 0;
    if (media.matches) resetMechanisms();
    if (!cameraMotion() && timeline?.isActive()) timeline.progress(1);
    draw();
  }
  motionToggle.addEventListener(
    "click",
    () => {
      stillCamera = media.matches || !stillCamera;
      syncSettings();
      status.textContent = stillCamera
        ? "Camera movement is off."
        : "Camera movement is on.";
    },
    { signal },
  );
  lightToggle.addEventListener(
    "click",
    () => {
      steadyLight = media.matches || !steadyLight;
      syncSettings();
      status.textContent = steadyLight
        ? "The light is steady."
        : "The bulb flickers on and off.";
    },
    { signal },
  );
  function syncSound() {
    soundToggle.setAttribute("aria-pressed", String(soundWanted));
    soundToggle.textContent = soundWanted ? "Sound on" : "Sound off";
    soundToggle.title = soundWanted
      ? audio.enabled
        ? "Mute room sounds"
        : "Sound starts on your first interaction. Click to mute."
      : "Enable room sounds";
  }
  soundToggle.addEventListener(
    "click",
    async () => {
      soundToggle.disabled = true;
      soundWanted = !soundWanted;
      const enabling = soundWanted;
      // Keep this call in the click handler so browser audio permissions
      // receive the original user gesture, including on mobile Safari.
      const enabled = await audio.setEnabled(enabling);
      syncSound();
      soundToggle.disabled = !audio.supported;
      status.textContent = enabled
        ? "Room sound is on."
        : enabling
          ? "Sound is enabled and will start when the browser allows playback."
          : "Room sound is off.";
    },
    { signal },
  );
  function startDefaultSound(event) {
    if (
      !soundWanted ||
      !audio.supported ||
      audio.enabled ||
      event.target?.closest?.("#sound-toggle")
    )
      return;
    // Browsers require a trusted gesture. Sound is armed by default and starts
    // directly inside the first pointer/key event, without an extra sound click.
    void audio.enable();
  }
  document.addEventListener("pointerdown", startDefaultSound, {
    signal,
    capture: true,
    passive: true,
  });
  document.addEventListener("keydown", startDefaultSound, {
    signal,
    capture: true,
  });
  media.addEventListener(
    "change",
    () => {
      stillCamera = steadyLight = media.matches;
      syncSettings();
    },
    { signal },
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!finePointer.matches || state !== "room" || !cameraMotion()) return;
      if (event.target.closest("button, a, .basement-footer, .room-caption")) {
        pointer.x = pointer.y = 0;
        return;
      }
      pointer.x = (event.clientX / innerWidth - 0.5) * 2;
      pointer.y = (0.5 - event.clientY / innerHeight) * 2;
    },
    { signal, passive: true },
  );
  window.addEventListener(
    "blur",
    () => {
      pointer.x = pointer.y = 0;
      windowActive = false;
      conversation.pause();
      restoreStoryLight();
      resetMechanisms();
      audio.pause();
    },
    { signal },
  );
  window.addEventListener(
    "focus",
    () => {
      windowActive = true;
      void audio.resume();
      resumeConversation();
    },
    { signal },
  );
  window.addEventListener("resize", resize, { signal, passive: true });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        conversation.pause();
        restoreStoryLight();
        resetMechanisms();
        audio.pause();
      } else {
        void audio.resume();
        resumeConversation();
      }
    },
    { signal },
  );
  window.addEventListener(
    "pagehide",
    (event) => {
      conversation.pause();
      audio.pause();
      if (event.persisted) return;
      abort.abort();
      gsap.ticker.remove(tick);
      timeline?.kill();
      gsap.killTweensOf(roomCaption);
      conversation.dispose();
      audio.dispose();
      visual.dispose();
    },
    { signal },
  );
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) {
        void audio.resume();
        resumeConversation();
      }
    },
    { signal },
  );

  resize();
  syncSettings();
  syncSound();
  soundToggle.disabled = !audio.supported;
  if (!audio.supported) soundToggle.textContent = "Sound unavailable";
  if (sceneFailed) showNativeStory();
  approach.disabled = sceneFailed;
  gsap.ticker.add(tick);
}
