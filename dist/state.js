import { DEFAULTS, calculateScenario } from "./model.js";
import { BUSINESS_DEFAULTS, calculateBusiness } from "./business.js";
export const STORAGE_KEY = "carbon-commons-v1";
export const defaults = { business: BUSINESS_DEFAULTS, policy: DEFAULTS };
export function validateInput(mode, input) {
  if (
    !Object.hasOwn(defaults, mode) ||
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  )
    throw new Error("Invalid scenario");
  const values = {};
  for (const key of Object.keys(defaults[mode])) {
    if (
      !Object.hasOwn(input, key) ||
      typeof input[key] !== "number" ||
      !Number.isFinite(input[key])
    )
      throw new Error("Invalid scenario");
    values[key] = input[key] === 0 ? 0 : input[key];
  }
  (mode === "business" ? calculateBusiness : calculateScenario)(values);
  return values;
}
export function freshState() {
  return {
    version: 1,
    business: { ...BUSINESS_DEFAULTS },
    policy: { ...DEFAULTS },
    saved: [],
  };
}
function hasUnknownKeys(value, expectedKeys) {
  return Object.keys(value).some((key) => !expectedKeys.includes(key));
}
const LEGACY_BUSINESS_KEYS = Object.freeze([
  "revenue",
  "operatingCost",
  "annualTonnes",
  "carbonPrice",
  "reductionPercent",
  "investment",
  "annualSavings",
]);
const DISCOUNTING_KEYS = Object.freeze(["horizonYears", "discountRate"]);

// Compatibility is limited to reading the complete, original seven inputs.
// New actions still use validateInput directly and require all current fields.
function restoreInput(mode, input) {
  if (
    mode === "business" &&
    input &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    DISCOUNTING_KEYS.every((key) => !Object.hasOwn(input, key)) &&
    LEGACY_BUSINESS_KEYS.every((key) => Object.hasOwn(input, key))
  ) {
    return validateInput(mode, { ...input, horizonYears: 5, discountRate: 0 });
  }
  return validateInput(mode, input);
}

export function loadState(storage) {
  const state = freshState();
  let requiresRecovery = false;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null || raw === "")
      return { state, warning: "", requiresRecovery: false };
    if (typeof raw !== "string") throw new Error("Unreadable saved format");
    const data = JSON.parse(raw);
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      data.version !== 1
    )
      throw new Error("Unknown saved format");
    if (hasUnknownKeys(data, Object.keys(state))) requiresRecovery = true;
    for (const mode of ["business", "policy"]) {
      try {
        state[mode] = restoreInput(mode, data[mode]);
        if (hasUnknownKeys(data[mode], Object.keys(defaults[mode])))
          requiresRecovery = true;
      } catch {
        requiresRecovery = true;
      }
    }
    if (Array.isArray(data.saved)) {
      const seen = new Set();
      const counts = { business: 0, policy: 0 };
      if (data.saved.length > 100) requiresRecovery = true;
      state.saved = data.saved.slice(0, 100).flatMap((s) => {
        try {
          if (
            !s ||
            typeof s.id !== "string" ||
            !s.id.trim() ||
            s.id.length > 80 ||
            seen.has(s.id) ||
            !Object.hasOwn(counts, s.mode) ||
            counts[s.mode] >= 3
          ) {
            requiresRecovery = true;
            return [];
          }
          const input = restoreInput(s.mode, s.input);
          if (
            hasUnknownKeys(s, ["id", "mode", "input", "name"]) ||
            hasUnknownKeys(s.input, Object.keys(defaults[s.mode]))
          )
            requiresRecovery = true;
          seen.add(s.id);
          counts[s.mode]++;
          const truncatedName =
            typeof s.name === "string" ? s.name.slice(0, 80) : "";
          const name = truncatedName.trim() ? truncatedName : "Saved scenario";
          if (name !== s.name) requiresRecovery = true;
          return [{ id: s.id, mode: s.mode, input, name }];
        } catch {
          requiresRecovery = true;
          return [];
        }
      });
    } else {
      requiresRecovery = true;
    }
    return {
      state,
      requiresRecovery,
      warning: requiresRecovery
        ? "Some saved assumptions or scenarios could not be restored. Valid records are shown; saved browser data has not been replaced."
        : "",
    };
  } catch {
    return {
      state,
      requiresRecovery: true,
      warning:
        "Saved scenarios could not be read. You can still use the lab and export your results. Saved browser data has not been replaced.",
    };
  }
}
export function saveState(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
export function buildHash(mode, input) {
  const values = validateInput(mode, input);
  return `#${mode}?${new URLSearchParams(Object.entries(values).map(([k, v]) => [k, String(v)]))}`;
}
export function parseHash(hash) {
  const [route, query] = (hash || "").replace(/^#/, "").split("?");
  const mode = ["business", "policy", "contribute"].includes(route)
    ? route
    : "business";
  if (!query || mode === "contribute") return { mode, input: null, error: "" };
  try {
    const params = new URLSearchParams(query);
    const candidate = {};
    const keys =
      mode === "business" && DISCOUNTING_KEYS.every((key) => !params.has(key))
        ? LEGACY_BUSINESS_KEYS
        : Object.keys(defaults[mode]);
    for (const key of keys) {
      const raw = params.get(key);
      if (raw === null || raw.trim() === "" || params.getAll(key).length !== 1)
        throw new Error("Incomplete scenario");
      candidate[key] = Number(raw);
    }
    return { mode, input: restoreInput(mode, candidate), error: "" };
  } catch {
    return {
      mode,
      input: null,
      error:
        "This scenario link contains invalid values. Your last valid scenario is shown.",
    };
  }
}
