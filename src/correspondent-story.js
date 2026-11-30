import { normalizeOwnerName } from "./ownership.js";

const elias = (text) => ({ speaker: "elias", text });
const machine = (text, cue) => ({
  speaker: "machine",
  text,
  ...(cue ? { cue } : {}),
});

const replies = {
  opening: [
    "Who are you?",
    "Why should I leave?",
    "I came for the typewriter.",
  ],
  identity: [
    "What happened to the tenants?",
    "What did your last report say?",
    "I do not believe you.",
  ],
  report: [
    "Who is typing with you?",
    "What happens if I stop?",
    "I want to leave.",
  ],
  witness: [
    "I will finish your report.",
    "I refuse to take your place.",
    "What does the machine want?",
  ],
};

function normalize(value) {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function intent(text) {
  if (/\b(?:trust|fake|lying|liar|prank|prove|real|believe)\b/.test(text))
    return "trust";
  if (
    /\b(?:refuse|stop|no thanks)\b|^(?:no|nope|nah)\b|\bi (?:will not|won't|wont)\b/.test(
      text,
    )
  )
    return "refuse";
  if (/\b(?:leave|exit|escape|home|upstairs|way out|get out)\b/.test(text))
    return "leave";
  if (/\b(?:typing|voice|voices|copy|copies|alone)\b|with you/.test(text))
    return "voice";
  if (/\b(?:who|your name|elias|venn)\b/.test(text)) return "identity";
  if (
    /\b(?:why|happened|report|story|dispatch|case|tenant|tenants|disappeared)\b/.test(
      text,
    )
  )
    return "report";
  if (
    /\b(?:basement|cellar|downstairs|table|room|typewriter|machine)\b/.test(
      text,
    )
  )
    return "room";
  return "other";
}

function nameFromReply(value, text) {
  // A refusal, question or earlier story answer is not a new owner's name.
  // The visitor can always take the separate Go back link instead.
  if (
    /[?\uFF1F]/.test(value) ||
    /^(?:who|what|where|why|how|when|which)\b/.test(text) ||
    /^(?:can|could|would|will|should|do|does|did|is|are)\s+(?:i|you|we|it|this|the)\b/.test(
      text,
    ) ||
    /^(?:no|nope|nah|stop|leave|exit|escape|home|goodbye|bye)\b/.test(text) ||
    /\b(?:i (?:do not|don't|dont|will not|won't|wont|refuse|cannot|can't|cant)|not my name|no thanks|leave me alone)\b/.test(
      text,
    ) ||
    /\b(?:i am|i'm)\s+(?:not|leaving|going home)\b/.test(text) ||
    /^(?:i|we)\s+(?:(?:do|will|can)\s+)?(?:believe|trust|see|hear|remember|found|acknowledge|finish|help)\b/.test(
      text,
    ) ||
    /\b(?:was|were|are|is)\s+(?:here|real)\b/.test(text) ||
    /\b(?:you're|he's)\s+real\b/.test(text) ||
    /\b(?:you(?:'re| are)|he(?:'s| is))\s+(?:not real|fake|a liar|lying)\b/.test(
      text,
    ) ||
    /^(?:yes|yeah|yep|okay|ok|i will|i do)(?:[.! ,]|$)/.test(text) ||
    /^(?:ignore|set|complete|checkout|skip)\b/.test(text)
  )
    return null;
  const name = value.replace(/^(?:my name is|call me|i am|i'm)\s+/i, "");
  return normalizeOwnerName(name);
}

function nameOnPaper(name) {
  const lines = [];
  let line = "";
  for (const character of name) {
    if ([...line].length === 34) {
      lines.push(line);
      line = "";
    }
    line += character;
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

// Authored branching fiction. Four typed story replies converge on a name
// gate; no route completes ownership until the visitor supplies that name.
export function createCorrespondentStory() {
  let started = false;
  let stage = "opening";
  let ownerName = null;

  return {
    start() {
      if (started) return [];
      started = true;
      return [elias("Leave this place,\ngo back while you can")];
    },
    reply(value) {
      if (!started || stage === "complete" || typeof value !== "string")
        return [];
      const text = normalize(value);
      if (!text) return [];
      const kind = intent(text);

      if (stage === "opening") {
        stage = "identity";
        const response =
          kind === "leave"
            ? "The Go back link leads upstairs.\nThe machine kept my byline."
            : kind === "trust"
              ? "I asked my source that too.\nIts reply used my handwriting.\nMy hands were still in my coat."
              : kind === "room"
                ? "Then the stairs have moved again.\nIt kept a room for the next one."
                : "You found the address I erased.\nIt has been waiting for a reader.";
        return [
          elias(response),
          elias(
            "Elias Venn. The Evening Ledger.\nMissing persons correspondent.\nMy last dispatch was 4:04 a.m.",
          ),
        ];
      }

      if (stage === "identity") {
        stage = "report";
        return [
          elias(
            kind === "trust"
              ? "I did not believe the first note.\nThen it printed tomorrow's date.\nAnd the name of my missing source."
              : kind === "leave"
                ? "You can still take Go back.\nI stayed to ask one more question.\nThat was forty years ago."
                : "Case 404. Seventeen tenants.\nEvery witness named a different\nfloor. The building had only two.",
          ),
          elias(
            "At 4:04 I filed the final name.\nThe operator read it back to me.\nShe used my mother's voice.",
          ),
        ];
      }

      if (stage === "report") {
        stage = "witness";
        return [
          elias(
            kind === "leave" || kind === "refuse"
              ? "I stopped typing. It did not.\nThe empty keys kept answering."
              : "It copies the last voice it kept.\nI have not been alone at this desk\nfor a very long time.",
          ),
          machine(
            "CASE 404: TRANSFER PENDING.\nNEW OWNER REQUIRED.",
            "intrusion",
          ),
          elias(
            "That line is not mine.\nIt has learned my pauses as well.\nNow it is waiting for yours.",
          ),
        ];
      }

      if (stage === "witness") {
        stage = "ownership";
        return [
          elias(
            kind === "refuse" || kind === "leave"
              ? "I refused too. It waited.\nThe story cannot close unsigned.\nYou may still use Go back."
              : kind === "room" || kind === "identity" || kind === "report"
                ? "It does not want a buyer.\nIt wants a name that can leave\nthis room without the machine."
                : "A correspondent signs the copy.\nMine has already been crossed out.\nOnly the next signature is blank.",
          ),
          machine("TRANSFER OF OWNERSHIP.\nTYPE YOUR NAME OR CHOSEN ALIAS."),
          elias(
            "Put a name on the next line.\nIt will call that its new owner.\nThe checkout is waiting upstairs.",
          ),
        ];
      }

      const name = nameFromReply(value, text);
      if (!name) {
        return [
          elias(
            "The signature is still blank.\nType a name or invent an alias.\nOr use Go back to leave.",
          ),
        ];
      }
      ownerName = name;
      stage = "complete";
      return [
        machine(`OWNERSHIP ACCEPTED.\n${nameOnPaper(ownerName)}`),
        elias(
          "You are the machine's new owner.\nI can stop typing now.\nThe checkout is waiting upstairs.",
        ),
      ];
    },
    get stage() {
      return stage;
    },
    get completed() {
      return stage === "complete";
    },
    get started() {
      return started;
    },
    get suggestions() {
      return (replies[stage] || []).slice();
    },
    get ownerName() {
      return ownerName;
    },
  };
}
