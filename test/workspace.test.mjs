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
