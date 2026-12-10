import test from "node:test";
import assert from "node:assert/strict";
import { createWorkspace } from "../dist/workspace.js";
import { freshState, STORAGE_KEY } from "../dist/state.js";

function memoryStorage(initial = null) {
  let raw = initial;
  let writes = 0;
  return {
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return raw;
    },
    setItem(key, value) {
      assert.equal(key, STORAGE_KEY);
      raw = value;
      writes++;
    },
    get raw() {
      return raw;
    },
    get writes() {
      return writes;
    },
    replaceExternally(value) {
      raw = value;
    },
  };
}

test("working and imported operating costs retain their sign and distinguish costs from equal savings", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const input = { ...workspace.state.business, annualSavings: -5000 };
  assert.equal(workspace.updateScenario("business", input), true);
  assert.deepEqual(workspace.saveScenario("business", input, "cost"), { outcome: "saved", persisted: true });
  const records = [
    { mode: "business", name: "Same added cost", input: { ...input } },
    { mode: "business", name: "Savings instead", input: { ...input, annualSavings: 5000 } },
    { mode: "business", name: "Tiny added cost", input: { ...input, annualSavings: -Number.MIN_VALUE } },
  ];
  assert.equal(workspace.previewScenarioImport(records).added, 2);
  assert.equal(workspace.previewScenarioImport(records).skipped, 1);
  let ids = 0;
  const imported = workspace.importScenarios(records, () => `imported-${++ids}`, "business");
  assert.equal(imported.outcome, "ready");
  assert.equal(imported.persisted, true);
  assert.equal(imported.added, 2);
  assert.equal(imported.skipped, 1);
  assert.equal(ids, 2);
  assert.deepEqual(workspace.state.business, input, "Import keeps the current working case");
  assert.deepEqual(workspace.state.saved.map((item) => item.input.annualSavings), [-5000, 5000, -Number.MIN_VALUE]);
  const restored = createWorkspace(storage);
  assert.equal(restored.requiresRecovery, false);
  assert.deepEqual(restored.state, workspace.state);
  assert.deepEqual(restored.state.policy, freshState().policy);
});

test("below-minimum operating costs cannot change a workspace or write browser storage", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const input = { ...workspace.state.business, annualSavings: -1e12 - 1 };
  const records = [{ mode: "business", name: "Out of range", input }];
  const original = structuredClone(workspace.state);
  const raw = storage.raw;
  assert.throws(() => workspace.updateScenario("business", input));
  assert.throws(() => workspace.saveScenario("business", input, "invalid"));
  assert.throws(() => workspace.previewScenarioImport(records));
  assert.throws(() => workspace.importScenarios(records, () => "unused", "business"));
  assert.deepEqual(workspace.state, original);
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 0);
});

test("invalid saved data survives working edits and saved cards until explicit recovery", () => {
  const raw = "{unfinished json";
  const storage = memoryStorage(raw);
  const workspace = createWorkspace(storage);
  assert.equal(workspace.requiresRecovery, true);
  const input = { ...workspace.state.business, revenue: 450000 };
  assert.equal(workspace.updateScenario("business", input), false);
  assert.deepEqual(workspace.saveScenario("business", input, "local-card"), {
    outcome: "saved",
    persisted: false,
  });
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 0);
  assert.equal(workspace.state.business.revenue, 450000);
  assert.equal(workspace.state.saved.length, 1);
  assert.equal(workspace.replaceBrowserData(), true);
  assert.equal(workspace.requiresRecovery, false);
  assert.equal(workspace.warning, "");
  assert.equal(JSON.parse(storage.raw).saved[0].id, "local-card");
});

test("editing one lab preserves another tab’s different lab and newly saved cards", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  second.updateScenario("policy", { ...second.state.policy, carbonPrice: 175 });
  second.saveScenario("policy", second.state.policy, "remote-policy");
  first.updateScenario("business", {
    ...first.state.business,
    revenue: 730000,
  });
  const persisted = JSON.parse(storage.raw);
  assert.equal(persisted.business.revenue, 730000);
  assert.equal(persisted.policy.carbonPrice, 175);
  assert.equal(persisted.saved[0].id, "remote-policy");
  assert.equal(first.state.policy.carbonPrice, 175);
});

test("save and remove operations merge with the latest cards even before a storage event arrives", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  first.saveScenario("business", first.state.business, "first");
  second.saveScenario(
    "business",
    { ...second.state.business, carbonPrice: 100 },
    "second",
  );
  assert.deepEqual(
    JSON.parse(storage.raw).saved.map((card) => card.id),
    ["first", "second"],
  );
  first.removeScenario("first", "business");
  assert.deepEqual(
    JSON.parse(storage.raw).saved.map((card) => card.id),
    ["second"],
  );
});

test("saving a visible scenario does not rewrite another tab’s latest scenario inputs", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  second.updateScenario("business", {
    ...second.state.business,
    revenue: 900000,
  });
  first.saveScenario("business", first.state.business, "visible-original");
  const persisted = JSON.parse(storage.raw);
  assert.equal(persisted.business.revenue, 900000);
  assert.equal(persisted.saved[0].input.revenue, 1000000);
  assert.equal(first.state.business.revenue, 1000000);
});

test("remote duplicates and capacity are checked against fresh storage", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  first.saveScenario("business", first.state.business, "one");
  assert.equal(
    second.saveScenario("business", second.state.business, "duplicate").outcome,
    "duplicate",
  );
  first.saveScenario(
    "business",
    { ...first.state.business, carbonPrice: 100 },
    "two",
  );
  first.saveScenario(
    "business",
    { ...first.state.business, carbonPrice: 150 },
    "three",
  );
  assert.equal(
    second.saveScenario(
      "business",
      { ...second.state.business, carbonPrice: 200 },
      "four",
    ).outcome,
    "full",
  );
  assert.equal(JSON.parse(storage.raw).saved.length, 3);
});

test("a write failure keeps all subsequent local work and requires explicit retry", () => {
  let raw = JSON.stringify(freshState());
  let blocked = true;
  const storage = {
    getItem: () => raw,
    setItem(key, value) {
      if (blocked) throw Error("Quota");
      raw = value;
    },
  };
  const workspace = createWorkspace(storage);
  workspace.saveScenario("business", workspace.state.business, "unsaved-card");
  assert.equal(workspace.requiresRecovery, true);
  workspace.updateScenario("policy", {
    ...workspace.state.policy,
    carbonPrice: 80,
  });
  workspace.refresh("business");
  assert.equal(workspace.state.saved[0].id, "unsaved-card");
  assert.equal(workspace.state.policy.carbonPrice, 80);
  assert.equal(JSON.parse(raw).saved.length, 0);
  blocked = false;
  assert.equal(workspace.replaceBrowserData(), true);
  assert.equal(JSON.parse(raw).saved[0].id, "unsaved-card");
  assert.equal(JSON.parse(raw).policy.carbonPrice, 80);
});

test("new corruption after startup blocks automatic overwrite without discarding the current workspace", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  storage.replaceExternally("external damaged data");
  workspace.updateScenario("business", {
    ...workspace.state.business,
    investment: 20000,
  });
  assert.equal(storage.raw, "external damaged data");
  assert.equal(workspace.requiresRecovery, true);
  assert.equal(workspace.state.business.investment, 20000);
});

test("refresh updates saved cards and inactive lab without replacing the active visible scenario", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  second.updateScenario("business", { ...second.state.business, revenue: 5 });
  second.updateScenario("policy", { ...second.state.policy, carbonPrice: 99 });
  second.saveScenario("policy", second.state.policy, "remote-card");
  first.refresh("business");
  assert.equal(first.state.business.revenue, 1000000);
  assert.equal(first.state.policy.carbonPrice, 99);
  assert.equal(first.state.saved[0].id, "remote-card");
});

function legacyWorkspaceData() {
  const business = {
    revenue: 800000,
    operatingCost: 600000,
    annualTonnes: 90,
    carbonPrice: 80,
    reductionPercent: 25,
    investment: 40000,
    annualSavings: 10000,
  };
  return {
    ...freshState(),
    business,
    saved: [{ id: "older-business", mode: "business", name: "Earlier comparison", input: { ...business } }],
  };
}

test("opening and refreshing an older workspace upgrades in memory without writing or pausing normal actions", () => {
  const data = legacyWorkspaceData();
  const raw = JSON.stringify(data);
  const storage = memoryStorage(raw);
  const workspace = createWorkspace(storage);
  assert.equal(workspace.requiresRecovery, false);
  assert.equal(workspace.warning, "");
  assert.equal(storage.writes, 0);
  assert.equal(storage.raw, raw);
  assert.deepEqual(workspace.state.business, { ...data.business, horizonYears: 5, discountRate: 0 });
  assert.deepEqual(workspace.state.saved[0].input, workspace.state.business);
  workspace.refresh("business");
  assert.equal(storage.writes, 0);
  assert.equal(storage.raw, raw);
  assert.deepEqual(workspace.saveScenario("business", workspace.state.business, "duplicate-of-legacy"), {
    outcome: "duplicate", persisted: true,
  });
  assert.equal(storage.writes, 0, "Recognizing an older duplicate must not write a migration.");
  const changedPolicy = { ...workspace.state.policy, carbonPrice: 75 };
  assert.equal(workspace.updateScenario("policy", changedPolicy), true);
  assert.equal(storage.writes, 1, "Only the ordinary user action authorizes persistence.");
  const persisted = JSON.parse(storage.raw);
  assert.deepEqual(persisted.business, { ...data.business, horizonYears: 5, discountRate: 0 });
  assert.equal(persisted.saved[0].id, "older-business");
  assert.equal(persisted.saved[0].input.horizonYears, 5);
  assert.equal(persisted.saved[0].input.discountRate, 0);
  assert.equal(Object.keys(data.business).length, 7);
});

test("legacy tabs merge new discounting scenarios and cards using a fresh normalized read", () => {
  const storage = memoryStorage(JSON.stringify(legacyWorkspaceData()));
  const first = createWorkspace(storage);
  const second = createWorkspace(storage);
  assert.equal(storage.writes, 0);
  second.updateScenario("business", { ...second.state.business, horizonYears: 20, discountRate: 9 });
  second.saveScenario("business", second.state.business, "remote-discounted");
  first.updateScenario("policy", { ...first.state.policy, carbonPrice: 125 });
  let persisted = JSON.parse(storage.raw);
  assert.equal(persisted.business.horizonYears, 20);
  assert.equal(persisted.business.discountRate, 9);
  assert.equal(persisted.policy.carbonPrice, 125);
  assert.deepEqual(persisted.saved.map((card) => card.id), ["older-business", "remote-discounted"]);
  assert.equal(persisted.saved[0].input.horizonYears, 5);
  assert.equal(persisted.saved[1].input.horizonYears, 20);
  assert.equal(first.state.business.discountRate, 9);
  const third = createWorkspace(storage);
  const supplied = Object.freeze({ ...third.state.business, horizonYears: 25, discountRate: 3.25 });
  third.updateScenario("business", supplied);
  assert.equal(supplied.horizonYears, 25);
  assert.equal(supplied.discountRate, 3.25);
  persisted = JSON.parse(storage.raw);
  assert.equal(persisted.business.horizonYears, 25);
  assert.equal(persisted.business.discountRate, 3.25);
});

test("partly missing discounting fields still pause writes and preserve older cards for recovery", () => {
  const data = legacyWorkspaceData();
  data.business.horizonYears = 5;
  const raw = JSON.stringify(data);
  const storage = memoryStorage(raw);
  const workspace = createWorkspace(storage);
  assert.equal(workspace.requiresRecovery, true);
  assert.ok(workspace.warning);
  assert.equal(workspace.state.saved.length, 1);
  assert.equal(workspace.state.saved[0].input.horizonYears, 5);
  assert.equal(workspace.state.saved[0].input.discountRate, 0);
  workspace.updateScenario("business", { ...workspace.state.business, horizonYears: 10, discountRate: 4 });
  workspace.refresh("business");
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 0);
  assert.equal(workspace.requiresRecovery, true);
});

test("new workspace actions require all nine inputs and distinguish discounting assumptions", () => {
  const storage = memoryStorage(JSON.stringify(legacyWorkspaceData()));
  const workspace = createWorkspace(storage);
  const original = { ...workspace.state.business };
  for (const key of ["horizonYears", "discountRate"]) {
    const partial = { ...original };
    delete partial[key];
    assert.throws(() => workspace.updateScenario("business", partial));
    assert.throws(() => workspace.saveScenario("business", partial, `missing-${key}`));
  }
  assert.equal(storage.writes, 0);
  assert.deepEqual(workspace.state.business, original);
  const input = Object.freeze({ ...original, horizonYears: 10, discountRate: 0 });
  assert.equal(workspace.saveScenario("business", input, "longer-horizon").outcome, "saved");
  assert.equal(workspace.saveScenario("business", { ...original, discountRate: 7 }, "discounted").outcome, "saved");
  assert.equal(workspace.state.saved.length, 3);
  assert.equal(input.horizonYears, 10);
  assert.equal(input.discountRate, 0);
});

function portable(mode = "business", number = 1, name = `Imported ${mode} ${number}`) {
  const input = { ...freshState()[mode] };
  input[mode === "business" ? "revenue" : "carbonPrice"] = number;
  return { mode, name, input };
}

function savedCase(mode, number, id, name = id) {
  return { id, ...portable(mode, number, name) };
}

test("import preview deduplicates across saved and supplied cases without changing any state", () => {
  const initial = { ...freshState(), saved: [savedCase("business", 1, "old", "Original name")] };
  const storage = memoryStorage(JSON.stringify(initial));
  const workspace = createWorkspace(storage);
  const before = structuredClone(workspace.state);
  const supplied = [portable("business", 1, "New duplicate name"), portable("business", 2, "First new name"),
    portable("business", 2, "Later duplicate name"), portable("policy", 75)];
  const inputBefore = structuredClone(supplied);
  const expected = { outcome: "ready", added: 2, skipped: 2,
    counts: { business: 2, policy: 1 }, capacity: { business: 2, policy: 3 } };
  const preview = workspace.previewScenarioImport(supplied);
  assert.deepEqual(preview, expected);
  assert.deepEqual(workspace.state, before);
  assert.deepEqual(supplied, inputBefore);
  assert.equal(workspace.warning, "");
  assert.equal(workspace.requiresRecovery, false);
  assert.equal(storage.writes, 0);
  let ids = 0;
  const result = workspace.importScenarios(supplied, () => `copy-${++ids}`, "business");
  assert.deepEqual(result, { ...expected, persisted: true });
  assert.equal(ids, 2);
  assert.equal(storage.writes, 1);
  assert.deepEqual(workspace.state.saved.map(({ id, name }) => ({ id, name })), [
    { id: "old", name: "Original name" }, { id: "copy-1", name: "First new name" },
    { id: "copy-2", name: "Imported policy 75" },
  ]);
  supplied[1].input.revenue = 999;
  supplied[1].name = "caller mutation";
  preview.counts.business = 100;
  assert.equal(workspace.state.saved[1].input.revenue, 2);
  assert.equal(workspace.state.saved[1].name, "First new name");
});

test("repeated imports account for every duplicate, preserve original names and never write or allocate IDs", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const supplied = [portable("business", 1, "First"), portable("business", 1, "Duplicate"), portable("policy", 25)];
  let ids = 0;
  workspace.importScenarios(supplied, () => `new-${++ids}`, "policy");
  const raw = storage.raw;
  const result = workspace.importScenarios(supplied, () => { throw Error("No IDs for duplicates"); }, "policy");
  assert.deepEqual(result, { outcome: "duplicate", added: 0, skipped: 3,
    counts: { business: 1, policy: 1 }, capacity: { business: 2, policy: 2 }, persisted: true });
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 1);
  assert.equal(workspace.state.saved[0].name, "First");
  assert.equal(ids, 2);
});

test("numeric identity ignores names and normalizes negative zero but keeps a tiny distinct assumption", () => {
  const initial = { ...freshState(), saved: [savedCase("business", 0, "zero")] };
  const workspace = createWorkspace(memoryStorage(JSON.stringify(initial)));
  const plan = workspace.previewScenarioImport([
    portable("business", -0, "negative zero"), portable("business", Number.MIN_VALUE, "tiny"),
  ]);
  assert.equal(plan.added, 1);
  assert.equal(plan.skipped, 1);
  let id = 0;
  workspace.importScenarios([portable("business", Number.MIN_VALUE)], () => `tiny-${++id}`, "business");
  assert.equal(workspace.state.saved[1].input.revenue, Number.MIN_VALUE);
});

test("import identity uses every numeric assumption and ignores input property order", () => {
  for (const mode of ["business", "policy"]) {
    const initial = freshState();
    initial.saved = [{ id: "baseline", mode, name: "Existing", input: { ...initial[mode] } }];
    const workspace = createWorkspace(memoryStorage(JSON.stringify(initial)));
    for (const key of Object.keys(initial[mode])) {
      const changed = { mode, name: "One changed input", input: { ...initial[mode], [key]: initial[mode][key] + 1 } };
      const plan = workspace.previewScenarioImport([changed]);
      assert.equal(plan.added, 1, `${mode}.${key} must distinguish a case`);
      assert.equal(plan.skipped, 0);
    }
    const reversed = Object.fromEntries(Object.entries(initial[mode]).reverse());
    const duplicate = workspace.previewScenarioImport([{ mode, name: "Renamed", input: reversed }]);
    assert.equal(duplicate.outcome, "duplicate");
    assert.equal(duplicate.skipped, 1);
  }
});

test("mixed-lab capacity failure is atomic and reports proposed counts even when the other lab has room", () => {
  const initial = { ...freshState(), saved: [1, 2, 3].map((value) => savedCase("business", value, `old-${value}`)) };
  const raw = JSON.stringify(initial);
  const storage = memoryStorage(raw);
  const workspace = createWorkspace(storage);
  const before = structuredClone(workspace.state);
  const supplied = [portable("business", 4), portable("policy", 50), portable("business", 1)];
  const expected = { outcome: "full", added: 2, skipped: 1,
    counts: { business: 4, policy: 1 }, capacity: { business: 0, policy: 3 } };
  assert.deepEqual(workspace.previewScenarioImport(supplied), expected);
  assert.deepEqual(workspace.importScenarios(supplied, () => { throw Error("No IDs when full"); }, "business"),
    { ...expected, persisted: true });
  assert.deepEqual(workspace.state, before);
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 0);
});

test("an empty workspace can import all six cases in one write with fresh IDs", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const supplied = [1, 2, 3].flatMap((value) => [portable("business", value), portable("policy", value)]);
  let id = 0;
  assert.deepEqual(workspace.importScenarios(supplied, () => `fresh-${++id}`, "business"), {
    outcome: "ready", added: 6, skipped: 0, counts: { business: 3, policy: 3 },
    capacity: { business: 3, policy: 3 }, persisted: true,
  });
  assert.equal(storage.writes, 1);
  const persisted = JSON.parse(storage.raw);
  assert.equal(persisted.version, 1);
  assert.deepEqual(persisted.saved.map((item) => item.id), ["fresh-1", "fresh-2", "fresh-3", "fresh-4", "fresh-5", "fresh-6"]);
  assert.deepEqual(persisted.business, freshState().business);
  assert.deepEqual(persisted.policy, freshState().policy);
});

test("preview uses remote saved data without adopting remote forms, cards or recovery state", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const before = structuredClone(workspace.state);
  const remote = { ...freshState(), saved: [savedCase("policy", 10, "remote")] };
  remote.business.revenue = 900000;
  remote.policy.carbonPrice = 175;
  storage.replaceExternally(JSON.stringify(remote));
  assert.deepEqual(workspace.previewScenarioImport([portable("business", 1)]), {
    outcome: "ready", added: 1, skipped: 0, counts: { business: 1, policy: 1 },
    capacity: { business: 3, policy: 2 },
  });
  assert.deepEqual(workspace.state, before);
  assert.equal(storage.writes, 0);
  storage.replaceExternally("unreadable since preview");
  const warning = workspace.warning;
  workspace.previewScenarioImport([portable("business", 1)]);
  assert.deepEqual(workspace.state, before);
  assert.equal(workspace.warning, warning);
  assert.equal(workspace.requiresRecovery, false);
  assert.equal(storage.raw, "unreadable since preview");
});

test("import preserves BOTH visible working inputs but persists the freshest remote working inputs", () => {
  for (const activeMode of ["business", "policy", "contribute"]) {
    const storage = memoryStorage(JSON.stringify(freshState()));
    const workspace = createWorkspace(storage);
    const localBusiness = workspace.state.business;
    const localPolicy = workspace.state.policy;
    const remote = { ...freshState(), saved: [savedCase("business", 1234, "remote-card")] };
    remote.business.revenue = 700000;
    remote.business.discountRate = 8.5;
    remote.policy.carbonPrice = 175;
    storage.replaceExternally(JSON.stringify(remote));
    const result = workspace.importScenarios([portable("policy", 90)], () => "fresh-copy", activeMode);
    assert.equal(result.persisted, true);
    assert.equal(workspace.state.business, localBusiness);
    assert.equal(workspace.state.policy, localPolicy);
    assert.deepEqual(workspace.state.business, freshState().business);
    assert.deepEqual(workspace.state.policy, freshState().policy);
    const persisted = JSON.parse(storage.raw);
    assert.deepEqual(persisted.business, remote.business);
    assert.deepEqual(persisted.policy, remote.policy);
    assert.deepEqual(persisted.saved.map((item) => item.id), ["remote-card", "fresh-copy"]);
    assert.equal(storage.writes, 1);
  }
});

test("confirmation replans a capacity race and cannot partially import the other lab", () => {
  const initial = { ...freshState(), saved: [savedCase("business", 1, "first")] };
  const storage = memoryStorage(JSON.stringify(initial));
  const workspace = createWorkspace(storage);
  const supplied = [portable("business", 4), portable("policy", 50)];
  assert.equal(workspace.previewScenarioImport(supplied).outcome, "ready");
  const remote = { ...initial, saved: [...initial.saved, savedCase("business", 2, "second"), savedCase("business", 3, "third")] };
  storage.replaceExternally(JSON.stringify(remote));
  const before = storage.raw;
  const result = workspace.importScenarios(supplied, () => { throw Error("No IDs on capacity failure"); }, "business");
  assert.deepEqual(result, { outcome: "full", added: 2, skipped: 0,
    counts: { business: 4, policy: 1 }, capacity: { business: 0, policy: 3 }, persisted: true });
  assert.deepEqual(workspace.state.saved, remote.saved);
  assert.equal(storage.raw, before);
  assert.equal(storage.writes, 0);
  assert.deepEqual(workspace.state.policy, initial.policy);
});

test("confirmation skips a newly remote duplicate and can proceed after remotely freed capacity", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const supplied = [portable("business", 10, "File name")];
  assert.equal(workspace.previewScenarioImport(supplied).outcome, "ready");
  const remote = { ...freshState(), saved: [savedCase("business", 10, "remote", "Remote name")] };
  storage.replaceExternally(JSON.stringify(remote));
  const result = workspace.importScenarios(supplied, () => { throw Error("No duplicate ID"); }, "business");
  assert.equal(result.outcome, "duplicate");
  assert.equal(result.skipped, 1);
  assert.equal(workspace.state.saved[0].name, "Remote name");
  assert.equal(storage.writes, 0);
  remote.saved = [1, 2, 3].map((number) => savedCase("business", number, `full-${number}`));
  storage.replaceExternally(JSON.stringify(remote));
  assert.equal(workspace.previewScenarioImport(supplied).outcome, "full");
  remote.saved.pop();
  storage.replaceExternally(JSON.stringify(remote));
  assert.equal(workspace.importScenarios(supplied, () => "after-removal", "business").outcome, "ready");
  assert.deepEqual(workspace.state.saved.map((item) => item.id), ["full-1", "full-2", "after-removal"]);
});

test("invalid records and failed or colliding ID generation leave the whole saved batch unchanged", () => {
  const initial = { ...freshState(), saved: [savedCase("business", 1, "old")] };
  const storage = memoryStorage(JSON.stringify(initial));
  const workspace = createWorkspace(storage);
  const before = structuredClone(workspace.state);
  const supplied = [portable("business", 2), portable("policy", 25)];
  const badRecords = [portable("policy", 30), { ...portable("business", 2), input: { revenue: 2 } }];
  assert.throws(() => workspace.previewScenarioImport(badRecords));
  assert.throws(() => workspace.importScenarios(badRecords, () => "unused", "business"));
  assert.throws(() => workspace.importScenarios(supplied, null, "business"));
  for (const badId of [undefined, null, 4, "", " \n", "x".repeat(81), "\uD800", "old", "new-first"]) {
    let calls = 0;
    assert.throws(() => workspace.importScenarios(supplied, () => ++calls === 1 ? "new-first" : badId, "business"));
    assert.equal(calls, 2);
    assert.deepEqual(workspace.state, before);
    assert.equal(storage.writes, 0);
  }
  let calls = 0;
  assert.throws(() => workspace.importScenarios(supplied, () => {
    if (++calls === 2) throw Error("Factory unavailable");
    return "first-but-not-committed";
  }, "business"), /Factory unavailable/);
  assert.deepEqual(workspace.state, before);
  assert.equal(storage.raw, JSON.stringify(initial));
  assert.equal(storage.writes, 0);
});

test("ID collisions use fresh remote records and fail before adopting a partial saved list", () => {
  const storage = memoryStorage(JSON.stringify(freshState()));
  const workspace = createWorkspace(storage);
  const before = structuredClone(workspace.state);
  const remote = { ...freshState(), saved: [savedCase("business", 1, "collision")] };
  storage.replaceExternally(JSON.stringify(remote));
  assert.throws(() => workspace.importScenarios([portable("policy", 25)], () => "collision", "business"), /Duplicate/);
  assert.deepEqual(workspace.state, before);
  assert.equal(storage.raw, JSON.stringify(remote));
  assert.equal(storage.writes, 0);
});

test("unreadable storage is never replaced while complete imports remain available in memory", () => {
  const raw = "{broken browser state";
  const storage = memoryStorage(raw);
  const workspace = createWorkspace(storage);
  workspace.updateScenario("business", { ...workspace.state.business, revenue: 4567 });
  workspace.updateScenario("policy", { ...workspace.state.policy, carbonPrice: 155 });
  const working = { business: { ...workspace.state.business }, policy: { ...workspace.state.policy } };
  const supplied = [portable("business", 1), portable("policy", 25)];
  let id = 0;
  const result = workspace.importScenarios(supplied, () => `memory-${++id}`, "business");
  assert.equal(result.outcome, "ready");
  assert.equal(result.persisted, false);
  assert.equal(workspace.state.saved.length, 2);
  assert.deepEqual(workspace.state.business, working.business);
  assert.deepEqual(workspace.state.policy, working.policy);
  assert.equal(storage.raw, raw);
  assert.equal(storage.writes, 0);
  assert.equal(workspace.requiresRecovery, true);
  assert.ok(workspace.warning);
  const repeat = workspace.importScenarios(supplied, () => { throw Error("No duplicate IDs"); }, "policy");
  assert.equal(repeat.outcome, "duplicate");
  assert.equal(repeat.persisted, false);
});

test("corruption or a read error after preview is detected only on confirmation and preserves data", () => {
  for (const unreadable of ["corrupt", "throws"]) {
    const backing = memoryStorage(JSON.stringify(freshState()));
    let fail = false;
    let writes = 0;
    const storage = {
      getItem(key) { if (fail && unreadable === "throws") throw Error("Read blocked"); return backing.getItem(key); },
      setItem(key, value) { writes++; backing.setItem(key, value); },
    };
    const workspace = createWorkspace(storage);
    assert.equal(workspace.previewScenarioImport([portable()]).outcome, "ready");
    fail = true;
    if (unreadable === "corrupt") backing.replaceExternally("malformed external state");
    const raw = backing.raw;
    const before = structuredClone(workspace.state);
    assert.equal(workspace.previewScenarioImport([portable()]).outcome, "ready");
    assert.deepEqual(workspace.state, before);
    assert.equal(workspace.requiresRecovery, false);
    const result = workspace.importScenarios([portable()], () => "memory-only", "business");
    assert.equal(result.persisted, false);
    assert.equal(workspace.requiresRecovery, true);
    assert.ok(workspace.warning);
    assert.equal(workspace.state.saved[0].id, "memory-only");
    assert.equal(backing.raw, raw);
    assert.equal(writes, 0);
  }
});

test("failed writes preserve the complete imported session and subsequent local work until recovery", () => {
  let raw = JSON.stringify(freshState());
  let blocked = true;
  let attempts = 0;
  const storage = {
    getItem: () => raw,
    setItem(key, value) { attempts++; if (blocked) throw Error("Quota"); raw = value; },
  };
  const workspace = createWorkspace(storage);
  let id = 0;
  const first = workspace.importScenarios([portable("business", 1), portable("policy", 10)], () => `local-${++id}`, "business");
  assert.equal(first.persisted, false);
  assert.equal(workspace.requiresRecovery, true);
  assert.match(workspace.warning, /still available in this session/);
  assert.equal(workspace.state.saved.length, 2);
  assert.equal(JSON.parse(raw).saved.length, 0);
  workspace.importScenarios([portable("business", 2), portable("policy", 20)], () => `local-${++id}`, "policy");
  workspace.refresh("business");
  assert.equal(workspace.state.saved.length, 4);
  assert.equal(attempts, 1);
  blocked = false;
  assert.equal(workspace.replaceBrowserData(), true);
  assert.deepEqual(JSON.parse(raw).saved.map((item) => item.id), ["local-1", "local-2", "local-3", "local-4"]);
  assert.equal(workspace.requiresRecovery, false);
});
