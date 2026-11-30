import assert from "node:assert/strict";

const originalGlobals = new Map(
  ["document", "location", "history", "sessionStorage"].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ]),
);
let page = 0;

function setGlobal(key, value) {
  Object.defineProperty(globalThis, key, { configurable: true, value });
}

// Only the native element operations used by checkout are doubled. The module
// itself, its event handlers and the ownership/storage helpers run unchanged.
function element() {
  const listeners = new Map();
  const attributes = new Map();
  return {
    hidden: true,
    textContent: "",
    value: "",
    open: false,
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    setAttribute(name, value) {
      attributes.set(name, value);
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    focus() {
      document.activeElement = this;
    },
    fire(type) {
      let prevented = false;
      const listener = listeners.get(type);
      assert.ok(listener, `${type} handler is connected`);
      listener({
        preventDefault() {
          prevented = true;
        },
      });
      return prevented;
    },
  };
}

async function openCheckout(url) {
  const elements = new Map(
    [
      "ownership-summary",
      "ownership-missing",
      "confirm-possession",
      "possession-receipt",
      "checkout-status",
      "checkout-introduction",
      "checkout-name",
      "checkout-name-error",
      "checkout-owner",
      "ownership-recovery-form",
      "ownership-recovery",
    ].map((id) => [id, element()]),
  );
  setGlobal("document", {
    activeElement: null,
    querySelector(selector) {
      const node = elements.get(selector.slice(1));
      assert.ok(node, `Known checkout element: ${selector}`);
      return node;
    },
  });
  setGlobal("location", new URL(url));
  const replacements = [];
  setGlobal("history", {
    state: { checkout: true },
    replaceState(state, title, path) {
      replacements.push({ state, title, path });
      setGlobal("location", new URL(path, location));
    },
  });
  await import(`../src/checkout.js?checkout-check=${page++}`);
  return {
    node: (id) => elements.get(id),
    replacements,
    submitName(name) {
      elements.get("checkout-name").value = name;
      assert.equal(
        elements.get("ownership-recovery-form").fire("submit"),
        true,
      );
    },
  };
}

try {
  const key = "field-and-ribbon:ownership";
  const staleRecord = JSON.stringify({
    name: "Previous Alias",
    confirmed: true,
  });
  let failedWrites = 0;
  setGlobal("sessionStorage", {
    getItem() {
      return staleRecord;
    },
    setItem() {
      failedWrites++;
      throw new Error("Read-only storage");
    },
  });

  const recovery = await openCheckout("http://localhost/checkout/#name-needed");
  assert.equal(
    recovery.node("ownership-summary").hidden,
    true,
    "An old owner cannot bypass recovery",
  );
  assert.equal(recovery.node("ownership-missing").hidden, false);
  assert.equal(recovery.node("ownership-recovery").open, true);
  assert.equal(recovery.node("checkout-owner").textContent, "");

  recovery.submitName("<script>");
  assert.equal(
    recovery.node("checkout-name").getAttribute("aria-invalid"),
    "true",
  );
  assert.equal(document.activeElement, recovery.node("checkout-name"));
  assert.equal(recovery.node("ownership-summary").hidden, true);
  assert.equal(failedWrites, 0, "Invalid names never write ownership");

  recovery.submitName("  New   Alias  ");
  assert.equal(failedWrites, 1);
  assert.equal(
    recovery.node("checkout-name").getAttribute("aria-invalid"),
    null,
  );
  assert.equal(recovery.node("ownership-missing").hidden, true);
  assert.equal(recovery.node("ownership-summary").hidden, false);
  assert.equal(recovery.node("checkout-owner").textContent, "New Alias");
  assert.equal(recovery.node("confirm-possession").hidden, false);
  assert.equal(recovery.node("possession-receipt").hidden, true);
  assert.equal(document.activeElement, recovery.node("confirm-possession"));
  assert.equal(
    location.hash,
    "#name-needed",
    "A failed write keeps reloads in recovery",
  );
  assert.equal(recovery.replacements.length, 0);
  recovery.node("confirm-possession").fire("click");
  assert.equal(failedWrites, 2);
  assert.equal(recovery.node("checkout-owner").textContent, "New Alias");
  assert.equal(recovery.node("confirm-possession").hidden, true);
  assert.equal(recovery.node("possession-receipt").hidden, false);
  assert.equal(
    sessionStorage.getItem(key),
    staleRecord,
    "Confirmation never replaces the new name with readable stale data",
  );

  const reload = await openCheckout(location.href);
  assert.equal(reload.node("ownership-summary").hidden, true);
  assert.equal(reload.node("ownership-recovery").open, true);

  const values = new Map([[key, staleRecord]]);
  setGlobal("sessionStorage", {
    getItem(name) {
      return values.get(name) ?? null;
    },
    setItem(name, value) {
      values.set(name, value);
    },
  });
  const writable = await openCheckout(
    "http://localhost/checkout/?view=story#name-needed",
  );
  writable.submitName("Nisha");
  assert.equal(location.href, "http://localhost/checkout/?view=story");
  assert.deepEqual(writable.replacements, [
    { state: { checkout: true }, title: "", path: "/checkout/?view=story" },
  ]);
  assert.deepEqual(JSON.parse(values.get(key)), {
    name: "Nisha",
    confirmed: false,
  });
  writable.node("confirm-possession").fire("click");
  assert.deepEqual(JSON.parse(values.get(key)), {
    name: "Nisha",
    confirmed: true,
  });
  const persistedPage = await openCheckout(location.href);
  assert.equal(persistedPage.node("ownership-missing").hidden, true);
  assert.equal(persistedPage.node("ownership-summary").hidden, false);
  assert.equal(persistedPage.node("checkout-owner").textContent, "Nisha");
  assert.equal(persistedPage.node("confirm-possession").hidden, true);
  assert.equal(persistedPage.node("possession-receipt").hidden, false);

  console.log(
    "Checkout checks passed: forced recovery over stale storage, invalid alias rejection, memory-only resubmission/confirmation, retained recovery fragment and persisted reload.",
  );
} finally {
  for (const [key, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
}
