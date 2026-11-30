import assert from "node:assert/strict";

const originalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  "sessionStorage",
);
let moduleIndex = 0;

function useStorage(value) {
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value,
  });
}

function fakeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function freshModule() {
  return import(`../src/ownership.js?ownership-check=${moduleIndex++}`);
}

try {
  useStorage(fakeStorage());
  const ownership = await freshModule();
  const { normalizeOwnerName: normalize, OWNERSHIP_KEY: key } = ownership;
  assert.equal(key, "field-and-ribbon:ownership");
  assert.equal(normalize("  Ada   Lovelace  "), "Ada Lovelace");
  assert.equal(normalize("Ａｄａ　Lovelace"), "Ada Lovelace");
  assert.equal(normalize("डॉ. मीरा ७"), "डॉ. मीरा ७");
  assert.equal(normalize("Élodie O’Neill-Smith"), "Élodie O’Neill-Smith");
  assert.equal(normalize("D'Arcy"), "D'Arcy");
  assert.equal(normalize("A".repeat(40)), "A".repeat(40));
  assert.equal(normalize("𐐀".repeat(40)), "𐐀".repeat(40));
  assert.equal(normalize("A".repeat(41)), null);
  assert.equal(normalize("𐐀".repeat(41)), null);
  for (const invalid of [
    null,
    42,
    {},
    "",
    "   ",
    "123",
    "--.'",
    "A\nB",
    "A\tB",
    "A\rB",
    "A\u0000B",
    "A\u2028B",
    "A\u200bB",
    "<img src=x onerror=alert(1)>",
    "Ada_2",
    "Ada/2",
    "Ada😀",
  ]) {
    assert.equal(
      normalize(invalid),
      null,
      `Rejected name: ${JSON.stringify(invalid)}`,
    );
  }

  assert.equal(ownership.readOwnership(), null);
  assert.equal(ownership.confirmOwnership(), false);
  assert.equal(ownership.saveOwnership("  Ada   Lovelace  "), true);
  assert.deepEqual(ownership.readOwnership(), {
    name: "Ada Lovelace",
    confirmed: false,
  });
  const detached = ownership.readOwnership();
  detached.name = "Changed externally";
  assert.equal(ownership.readOwnership().name, "Ada Lovelace");
  assert.equal(ownership.saveOwnership("<script>"), false);
  assert.equal(ownership.readOwnership().name, "Ada Lovelace");
  assert.equal(ownership.confirmOwnership(), true);
  assert.equal(ownership.confirmOwnership(), true);
  assert.deepEqual(ownership.readOwnership(), {
    name: "Ada Lovelace",
    confirmed: true,
  });
  assert.deepEqual(JSON.parse(sessionStorage.getItem(key)), {
    name: "Ada Lovelace",
    confirmed: true,
  });
  const nextPage = await freshModule();
  assert.deepEqual(nextPage.readOwnership(), {
    name: "Ada Lovelace",
    confirmed: true,
  });

  for (const raw of [
    "{",
    "null",
    "[]",
    '"Ada"',
    "{}",
    '{"name":"Ada"}',
    '{"name":"Ada","confirmed":"yes"}',
    '{"name":"<script>","confirmed":true}',
    '{"name":"A\\nB","confirmed":false}',
  ]) {
    useStorage(fakeStorage({ [key]: raw }));
    assert.equal(
      (await freshModule()).readOwnership(),
      null,
      `Ignored corrupt record: ${raw}`,
    );
  }

  const throwingStorage = {
    getItem() {
      throw new Error("Storage is blocked");
    },
    setItem() {
      throw new Error("Storage is blocked");
    },
  };
  useStorage(throwingStorage);
  const blocked = await freshModule();
  assert.equal(blocked.readOwnership(), null);
  assert.equal(blocked.saveOwnership("Mira"), false);
  assert.deepEqual(blocked.readOwnership(), { name: "Mira", confirmed: false });
  assert.equal(blocked.confirmOwnership(), false);
  assert.deepEqual(blocked.readOwnership(), { name: "Mira", confirmed: true });
  assert.equal(
    (await freshModule()).readOwnership(),
    null,
    "Memory cannot cross a new page",
  );

  useStorage({
    getItem() {
      return JSON.stringify({ name: "Previous Alias", confirmed: true });
    },
    setItem() {
      throw new Error("Quota exceeded");
    },
  });
  const quotaLimited = await freshModule();
  assert.equal(quotaLimited.saveOwnership("New Alias"), false);
  assert.deepEqual(quotaLimited.readOwnership(), {
    name: "New Alias",
    confirmed: false,
  });

  delete globalThis.sessionStorage;
  const unavailable = await freshModule();
  assert.equal(unavailable.readOwnership(), null);
  assert.equal(unavailable.saveOwnership("Nisha"), false);
  assert.deepEqual(unavailable.readOwnership(), {
    name: "Nisha",
    confirmed: false,
  });
  assert.equal(unavailable.confirmOwnership(), false);
  assert.deepEqual(unavailable.readOwnership(), {
    name: "Nisha",
    confirmed: true,
  });

  console.log(
    "Ownership checks passed: Unicode names, safe storage, invalid records, confirmation and blocked-storage recovery.",
  );
} finally {
  if (originalStorage)
    Object.defineProperty(globalThis, "sessionStorage", originalStorage);
  else delete globalThis.sessionStorage;
}
