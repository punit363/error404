export const OWNERSHIP_KEY = "field-and-ribbon:ownership";

let memory = null;
let storageUnavailable = false;

export function normalizeOwnerName(value) {
  if (typeof value !== "string" || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value))
    return null;
  const name = value.normalize("NFKC").replace(/\s+/gu, " ").trim();
  if (
    !name ||
    [...name].length > 40 ||
    !/\p{L}/u.test(name) ||
    !/^[\p{L}\p{M}\p{N} .\u2019'\-]+$/u.test(name)
  )
    return null;
  return name;
}

function persist(record) {
  memory = record;
  try {
    sessionStorage.setItem(OWNERSHIP_KEY, JSON.stringify(record));
    storageUnavailable = false;
    return true;
  } catch {
    // The current page can finish even when this tab cannot retain a name.
    storageUnavailable = true;
    return false;
  }
}

export function saveOwnership(value) {
  const name = normalizeOwnerName(value);
  return name ? persist({ name, confirmed: false }) : false;
}

export function readOwnership() {
  if (storageUnavailable) return memory ? { ...memory } : null;
  let raw;
  try {
    raw = sessionStorage.getItem(OWNERSHIP_KEY);
  } catch {
    storageUnavailable = true;
    return memory ? { ...memory } : null;
  }
  if (raw === null) return memory ? { ...memory } : null;
  try {
    const parsed = JSON.parse(raw);
    const name = normalizeOwnerName(parsed?.name);
    if (!name || typeof parsed?.confirmed !== "boolean") {
      memory = null;
      return null;
    }
    memory = { name, confirmed: parsed.confirmed };
    return { ...memory };
  } catch {
    memory = null;
    return null;
  }
}

export function confirmOwnership() {
  const record = readOwnership();
  return record ? persist({ name: record.name, confirmed: true }) : false;
}
