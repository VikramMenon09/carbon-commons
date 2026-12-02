import { loadState, saveState, validateInput } from "./state.js";
import { validateScenarioRecords } from "./scenario-file.js";

const WRITE_WARNING =
  "Browser storage could not be updated. Your work is still available in this session. Export it or copy a scenario link before closing this page.";

function importPlan(saved, records) {
  const counts = { business: 0, policy: 0 };
  for (const record of saved) counts[record.mode]++;
  const capacity = { business: 3 - counts.business, policy: 3 - counts.policy };
  const additions = [];
  let skipped = 0;
  for (const record of records) {
    const duplicate = [...saved, ...additions].some((item) =>
      item.mode === record.mode && Object.keys(record.input).every(
        (key) => item.input[key] === record.input[key],
      ),
    );
    if (duplicate) skipped++;
    else {
      additions.push(record);
      counts[record.mode]++;
    }
  }
  const outcome = additions.length === 0 ? "duplicate"
    : counts.business > 3 || counts.policy > 3 ? "full" : "ready";
  return { summary: { outcome, added: additions.length, skipped, counts, capacity }, additions };
}

/**
 * Separate the visible working scenarios from the last shared browser snapshot.
 * A change writes only its own lab or saved-card operation over a fresh read.
 * Unreadable storage is never silently replaced with repaired defaults.
 */
export function createWorkspace(storage) {
  const loaded = loadState(storage);
  let state = loaded.state;
  let warning = loaded.warning;
  let requiresRecovery = loaded.requiresRecovery;

  function latestBase() {
    if (requiresRecovery) return state;
    const latest = loadState(storage);
    if (latest.requiresRecovery) {
      requiresRecovery = true;
      warning = latest.warning;
      return state;
    }
    return latest.state;
  }

  function commit(base, activeMode, preserveWorkingInputs = false) {
    state.saved = base.saved;
    if (!preserveWorkingInputs) {
      for (const mode of ["business", "policy"]) {
        if (mode !== activeMode) state[mode] = { ...base[mode] };
      }
    }
    if (requiresRecovery) return false;
    if (!saveState(storage, base)) {
      requiresRecovery = true;
      warning = WRITE_WARNING;
      return false;
    }
    warning = "";
    return true;
  }

  return {
    get state() {
      return state;
    },
    get warning() {
      return warning;
    },
    get requiresRecovery() {
      return requiresRecovery;
    },

    updateScenario(mode, input) {
      const values = validateInput(mode, input);
      const base = latestBase();
      state[mode] = values;
      return commit({ ...base, [mode]: { ...values } }, mode);
    },

    saveScenario(mode, input, id) {
      const values = validateInput(mode, input);
      if (typeof id !== "string" || !id.trim() || id.length > 80) {
        throw new Error("Invalid saved scenario identifier");
      }
      const base = latestBase();
      const own = base.saved.filter((item) => item.mode === mode);
      if (
        own.some((item) =>
          Object.keys(values).every((key) => item.input[key] === values[key]),
        )
      ) {
        state.saved = base.saved;
        return { outcome: "duplicate", persisted: !requiresRecovery };
      }
      if (own.length >= 3) {
        state.saved = base.saved;
        return { outcome: "full", persisted: !requiresRecovery };
      }
      if (base.saved.some((item) => item.id === id))
        throw new Error("Duplicate saved scenario identifier");
      const number = [1, 2, 3].find(
        (value) => !own.some((item) => item.name === `Scenario ${value}`),
      );
      const saved = [
        ...base.saved,
        { id, mode, input: values, name: `Scenario ${number}` },
      ];
      return { outcome: "saved", persisted: commit({ ...base, saved }, mode) };
    },

    previewScenarioImport(records) {
      const validated = validateScenarioRecords(records);
      // Preview may read fresh storage, but must not adopt it, enter recovery,
      // mutate a visible working scenario, or write anything.
      const latest = requiresRecovery ? null : loadState(storage);
      const base = latest && !latest.requiresRecovery ? latest.state : state;
      return importPlan(base.saved, validated).summary;
    },

    importScenarios(records, idFactory, activeMode) {
      const validated = validateScenarioRecords(records);
      if (typeof idFactory !== "function")
        throw new Error("Provide a saved scenario identifier factory.");
      const base = latestBase();
      const { summary, additions } = importPlan(base.saved, validated);
      if (summary.outcome !== "ready") {
        state.saved = base.saved;
        return { ...summary, persisted: !requiresRecovery };
      }
      const used = new Set(base.saved.map((record) => record.id));
      // Build the complete batch before changing any saved records. A failed
      // factory or collision leaves both local saved data and storage intact.
      const imported = additions.map((record) => {
        const id = idFactory();
        if (typeof id !== "string" || !id.trim() || id.length > 80 || /[\uD800-\uDFFF]/u.test(id))
          throw new Error("Invalid saved scenario identifier");
        if (used.has(id)) throw new Error("Duplicate saved scenario identifier");
        used.add(id);
        return { id, ...record };
      });
      const saved = [...base.saved, ...imported];
      // Persist the fresh remote working inputs, while leaving BOTH visible
      // local forms untouched by this saved-case-only action.
      return { ...summary, persisted: commit({ ...base, saved }, activeMode, true) };
    },

    removeScenario(id, activeMode) {
      const base = latestBase();
      const saved = base.saved.filter((item) => item.id !== id);
      return commit({ ...base, saved }, activeMode);
    },

    refresh(activeMode) {
      if (requiresRecovery) return;
      const latest = loadState(storage);
      if (latest.requiresRecovery) {
        requiresRecovery = true;
        warning = latest.warning;
        return;
      }
      state.saved = latest.state.saved;
      for (const mode of ["business", "policy"]) {
        if (mode !== activeMode) state[mode] = { ...latest.state[mode] };
      }
    },

    replaceBrowserData() {
      if (!saveState(storage, state)) {
        requiresRecovery = true;
        warning = WRITE_WARNING;
        return false;
      }
      requiresRecovery = false;
      warning = "";
      return true;
    },
  };
}
