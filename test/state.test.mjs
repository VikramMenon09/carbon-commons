import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS } from "../dist/business.js";
import { DEFAULTS } from "../dist/model.js";
import {
  STORAGE_KEY,
  validateInput,
  freshState,
  loadState,
  saveState,
  buildHash,
  parseHash,
} from "../dist/state.js";

function memoryStorage(initial = null) {
  let raw = initial;
  return {
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return raw;
    },
    setItem(key, value) {
      assert.equal(key, STORAGE_KEY);
      raw = value;
    },
    read() {
      return raw;
    },
  };
}

function saved(
  mode = "business",
  id = "one",
  input = mode === "business" ? BUSINESS_DEFAULTS : DEFAULTS,
) {
  return { id, mode, name: `Saved ${id}`, input: { ...input } };
}

test("fresh sessions do not share mutable inputs or saved scenarios", () => {
  const first = freshState();
  first.business.revenue = 10;
  first.policy.carbonPrice = 0;
  first.saved.push(saved());
  assert.deepEqual(freshState(), {
    version: 1,
    business: { ...BUSINESS_DEFAULTS },
    policy: { ...DEFAULTS },
    saved: [],
  });
});

test("complete business and policy links preserve all numerical assumptions", () => {
  for (const [mode, input] of [
    [
      "business",
      {
        ...BUSINESS_DEFAULTS,
        revenue: 400000,
        annualTonnes: 40.125,
        carbonPrice: 0,
        reductionPercent: 100,
      },
    ],
    [
      "policy",
      { carbonPrice: 200, rebateShare: 100, response: 40, householdSize: 1.7 },
    ],
  ]) {
    const hash = buildHash(mode, input);
    assert.ok(hash.startsWith(`#${mode}?`));
    assert.deepEqual(parseHash(hash), { mode, input, error: "" });
  }
});

test("plain routes preserve existing inputs and unknown routes fall back safely", () => {
  for (const [hash, mode] of [
    ["", "business"],
    ["#business", "business"],
    ["#policy", "policy"],
    ["#contribute", "contribute"],
    ["#missing", "business"],
  ]) {
    assert.deepEqual(parseHash(hash), { mode, input: null, error: "" });
  }
  assert.deepEqual(parseHash("#contribute?anything=ignored"), {
    mode: "contribute",
    input: null,
    error: "",
  });
});

test("broken shared links reject missing, duplicate, nonfinite, out-of-range and injected values", () => {
  const valid = buildHash("policy", DEFAULTS);
  const cases = [
    "#policy?carbonPrice=50",
    valid + "&carbonPrice=75",
    valid.replace("carbonPrice=50", "carbonPrice="),
    valid.replace("carbonPrice=50", "carbonPrice=%20%20"),
    valid.replace("carbonPrice=50", "carbonPrice=NaN"),
    valid.replace("carbonPrice=50", "carbonPrice=Infinity"),
    valid.replace("carbonPrice=50", "carbonPrice=1e999"),
    valid.replace("carbonPrice=50", "carbonPrice=-1"),
    valid.replace("carbonPrice=50", "carbonPrice=201"),
    valid.replace("householdSize=2.5", "householdSize=0"),
    valid.replace(
      "carbonPrice=50",
      "carbonPrice=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
    ),
  ];
  for (const hash of cases) {
    const result = parseHash(hash);
    assert.equal(result.mode, "policy");
    assert.equal(result.input, null, hash);
    assert.ok(result.error, hash);
  }
});

test("validation accepts only complete numeric inputs and supported lab modes", () => {
  for (const mode of [
    "missing",
    "contribute",
    "constructor",
    "toString",
    "__proto__",
  ]) {
    assert.throws(() => validateInput(mode, {}), undefined, mode);
    assert.throws(() => buildHash(mode, {}), undefined, mode);
  }
  for (const value of [
    null,
    [],
    "50",
    { ...DEFAULTS, carbonPrice: "50" },
    { ...DEFAULTS, response: NaN },
    { ...DEFAULTS, householdSize: 7 },
    {},
  ]) {
    assert.throws(() => validateInput("policy", value));
  }
  assert.deepEqual(
    validateInput("business", { ...BUSINESS_DEFAULTS, unexpected: "<script>" }),
    BUSINESS_DEFAULTS,
  );
});

test("saved session restores both labs and comparison cards", () => {
  const state = freshState();
  state.business = { ...BUSINESS_DEFAULTS, investment: 90000 };
  state.policy = { ...DEFAULTS, rebateShare: 100 };
  state.saved = [
    saved("business", "business-one", state.business),
    saved("policy", "policy-one", state.policy),
  ];
  const storage = memoryStorage();
  assert.equal(saveState(storage, state), true);
  assert.equal(JSON.parse(storage.read()).version, 1);
  assert.deepEqual(loadState(storage), {
    state,
    warning: "",
    requiresRecovery: false,
  });
});

test("signed operating changes survive working state, saved cases and complete shared links", () => {
  for (const annualSavings of [-1e12, -5000, -Number.MIN_VALUE, 0, 12000]) {
    const state = freshState();
    state.business = { ...state.business, annualSavings };
    state.saved = [saved("business", "signed", state.business), saved("policy", "policy", state.policy)];
    const storage = memoryStorage();
    assert.equal(saveState(storage, state), true);
    const raw = storage.read();
    assert.equal(JSON.parse(raw).version, 1);
    assert.deepEqual(loadState(storage), { state, warning: "", requiresRecovery: false });
    assert.equal(storage.read(), raw, "Restoring a signed case must not rewrite storage");
    assert.deepEqual(parseHash(buildHash("business", state.business)), {
      mode: "business", input: state.business, error: "",
    });
  }
});

test("operating changes below the signed lower bound remain invalid without overwriting stored data", () => {
  const state = freshState();
  state.business.annualSavings = -1e12 - 1;
  state.saved = [saved("policy", "retained")];
  const raw = JSON.stringify(state);
  const storage = memoryStorage(raw);
  const restored = loadState(storage);
  assert.equal(restored.requiresRecovery, true);
  assert.ok(restored.warning);
  assert.deepEqual(restored.state.business, BUSINESS_DEFAULTS);
  assert.deepEqual(restored.state.saved, state.saved);
  assert.equal(storage.read(), raw);
  assert.throws(() => buildHash("business", state.business));
  const hash = buildHash("business", BUSINESS_DEFAULTS).replace("annualSavings=12000", "annualSavings=-1000000000001");
  assert.equal(parseHash(hash).input, null);
  assert.ok(parseHash(hash).error);
});

test("empty storage starts normally; corrupt or incompatible storage recovers with a warning", () => {
  assert.deepEqual(loadState(memoryStorage()), {
    state: freshState(),
    warning: "",
    requiresRecovery: false,
  });
  for (const raw of [
    "{bad json",
    "null",
    "[]",
    '{"version":2}',
    '"not a session"',
  ]) {
    const result = loadState(memoryStorage(raw));
    assert.deepEqual(result.state, freshState());
    assert.ok(result.warning);
    assert.equal(result.requiresRecovery, true);
  }
});

test("blocked or full browser storage does not stop calculations or claim a successful save", () => {
  const blocked = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
  };
  const result = loadState(blocked);
  assert.deepEqual(result.state, freshState());
  assert.ok(result.warning);
  assert.equal(result.requiresRecovery, true);
  assert.equal(saveState(blocked, result.state), false);
  assert.deepEqual(
    validateInput("business", result.state.business),
    BUSINESS_DEFAULTS,
  );
  const cyclic = freshState();
  cyclic.saved.push(cyclic);
  assert.equal(saveState(memoryStorage(), cyclic), false);
});

test("malformed saved inputs are discarded while valid lab values and cards survive", () => {
  const data = {
    version: 1,
    business: { ...BUSINESS_DEFAULTS, carbonPrice: -1 },
    policy: { ...DEFAULTS, householdSize: 3 },
    saved: [
      null,
      saved("business", "bad", { ...BUSINESS_DEFAULTS, annualTonnes: "250" }),
      saved("constructor", "bad-mode", {}),
      saved("policy", "valid"),
    ],
  };
  const raw = JSON.stringify(data);
  const storage = memoryStorage(raw);
  const { state, warning, requiresRecovery } = loadState(storage);
  assert.deepEqual(state.business, BUSINESS_DEFAULTS);
  assert.deepEqual(state.policy, { ...DEFAULTS, householdSize: 3 });
  assert.deepEqual(state.saved, [saved("policy", "valid")]);
  assert.equal(requiresRecovery, true);
  assert.ok(warning);
  assert.equal(
    storage.read(),
    raw,
    "Recovery must not overwrite the original browser record.",
  );
});

test("restored cards have usable unique IDs so a Load action cannot select another lab", () => {
  const data = freshState();
  data.saved = [
    saved("business", "same"),
    saved("policy", "same"),
    saved("policy", ""),
    saved("policy", null),
    saved("policy", "valid"),
  ];
  const { state } = loadState(memoryStorage(JSON.stringify(data)));
  assert.equal(new Set(state.saved.map((s) => s.id)).size, state.saved.length);
  assert.ok(
    state.saved.every(
      (s) => typeof s.id === "string" && s.id.trim() !== "" && s.id !== "null",
    ),
  );
  assert.ok(state.saved.some((s) => s.id === "valid" && s.mode === "policy"));
});

test("restored comparison lists respect the three-cards-per-lab limit", () => {
  const data = freshState();
  data.saved = Array.from({ length: 6 }, (_, index) =>
    saved("business", `card-${index}`),
  );
  const { state } = loadState(memoryStorage(JSON.stringify(data)));
  assert.equal(state.saved.filter((s) => s.mode === "business").length, 3);
});

test("partial, repaired and truncated sessions require explicit recovery before replacement", () => {
  const cases = [];
  for (const key of ["business", "policy", "saved"]) {
    const data = freshState();
    delete data[key];
    cases.push(data);
  }
  for (const name of ["", null, "x".repeat(81)]) {
    const data = freshState();
    data.saved = [{ ...saved(), name }];
    cases.push(data);
  }
  const duplicates = freshState();
  duplicates.saved = [saved(), saved()];
  cases.push(duplicates);
  const excess = freshState();
  excess.saved = Array.from({ length: 101 }, (_, i) =>
    saved("business", `id-${i}`),
  );
  cases.push(excess);
  for (const data of cases) {
    const raw = JSON.stringify(data),
      storage = memoryStorage(raw);
    const loaded = loadState(storage);
    assert.equal(loaded.requiresRecovery, true);
    assert.ok(loaded.warning);
    assert.equal(storage.read(), raw);
  }
});

test("complete scenarios require own input fields rather than inherited assumptions", () => {
  assert.throws(() =>
    validateInput("business", Object.create(BUSINESS_DEFAULTS)),
  );
  assert.throws(() => validateInput("policy", Object.create(DEFAULTS)));
});

test("unrecognized persisted metadata cannot be silently discarded on a later save", () => {
  for (const addMetadata of [
    (data) => {
      data.notes = "Unrecognized session notes";
    },
    (data) => {
      data.policy.note = "Unrecognized assumption notes";
    },
    (data) => {
      data.saved[0].createdAt = "2026-11-22";
    },
    (data) => {
      data.saved[0].input.note = "Unrecognized saved assumption notes";
    },
  ]) {
    const data = freshState();
    data.saved = [saved()];
    addMetadata(data);
    const storage = memoryStorage(JSON.stringify(data));
    const loaded = loadState(storage);
    assert.equal(loaded.requiresRecovery, true);
    assert.ok(loaded.warning);
    assert.deepEqual(loaded.state.saved, [saved()]);
    assert.deepEqual(loaded.state.business, BUSINESS_DEFAULTS);
    assert.deepEqual(loaded.state.policy, DEFAULTS);
  }
});

test("stored names and IDs stay inert when the real app renders comparison cards", async () => {
  const payload = "\"><img src=x onerror=alert(1)><script>x</script>&'";
  const data = freshState();
  data.saved = [{ ...saved("business", payload), name: payload }];
  const nodes = new Map();
  const node = (selector) => {
    if (!nodes.has(selector))
      nodes.set(selector, {
        innerHTML: "",
        textContent: "",
        dataset: {},
        addEventListener() {},
        focus() {},
        classList: { add() {}, remove() {}, toggle() {} },
      });
    return nodes.get(selector);
  };
  const original = Object.fromEntries(
    ["window", "document", "location"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  try {
    globalThis.window = {
      localStorage: memoryStorage(JSON.stringify(data)),
      addEventListener() {},
    };
    globalThis.document = {
      querySelector: node,
      querySelectorAll: () => [],
      title: "",
    };
    globalThis.location = { hash: "#business" };
    await import("../dist/app.js?state-escaping-test");
    const html = node("#saved-content").innerHTML;
    assert.ok(
      html.includes(
        "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;x&lt;/script&gt;&amp;&#39;",
      ),
    );
    assert.ok(!html.includes("<img"));
    assert.ok(!html.includes("<script"));
    assert.ok(!html.includes('data-load="\"><'));
    assert.equal(document.title, "Carbon Commons — Business lab");
  } finally {
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("saved names are checked for blankness after truncation while original storage is preserved", () => {
  const data = freshState();
  data.saved = [{ ...saved(), name: " ".repeat(80) + "x" }];
  const raw = JSON.stringify(data);
  const storage = memoryStorage(raw);
  const restored = loadState(storage);
  assert.equal(restored.state.saved.length, 1);
  assert.equal(restored.state.saved[0].name, "Saved scenario");
  assert.deepEqual(restored.state.saved[0].input, BUSINESS_DEFAULTS);
  assert.equal(restored.requiresRecovery, true);
  assert.ok(restored.warning);
  assert.equal(storage.read(), raw);
});

function legacyBusiness(overrides = {}) {
  return {
    revenue: 600000,
    operatingCost: 420000,
    annualTonnes: 125,
    carbonPrice: 0,
    reductionPercent: 0,
    investment: 30000,
    annualSavings: 0,
    ...overrides,
  };
}

function legacyHash(input) {
  return `#business?${new URLSearchParams(Object.entries(input))}`;
}

test("complete seven-input working values and cards upgrade only in memory without a recovery warning", () => {
  const working = Object.freeze(legacyBusiness());
  const cardInput = Object.freeze(legacyBusiness({ carbonPrice: 80 }));
  const data = {
    version: 1,
    business: working,
    policy: { ...DEFAULTS, response: 25 },
    saved: [saved("business", "older-business", cardInput), saved("policy", "policy-card")],
  };
  const raw = JSON.stringify(data);
  let writes = 0;
  const storage = {
    getItem: () => raw,
    setItem() { writes++; throw new Error("Reading must not write"); },
  };
  const loaded = loadState(storage);
  assert.equal(loaded.requiresRecovery, false);
  assert.equal(loaded.warning, "");
  assert.equal(writes, 0);
  assert.equal(storage.getItem(STORAGE_KEY), raw);
  assert.deepEqual(loaded.state.business, { ...working, horizonYears: 5, discountRate: 0 });
  assert.deepEqual(loaded.state.saved[0], saved("business", "older-business", {
    ...cardInput, horizonYears: 5, discountRate: 0,
  }));
  assert.deepEqual(loaded.state.saved[1], data.saved[1]);
  assert.deepEqual(loaded.state.policy, data.policy);
  assert.equal(Object.keys(working).length, 7);
  assert.equal(Object.keys(cardInput).length, 7);
  assert.equal(JSON.stringify(data), raw);
});

test("legacy share links upgrade fixed defaults while new nine-input links round-trip explicitly", () => {
  const legacy = Object.freeze(legacyBusiness());
  assert.deepEqual(parseHash(legacyHash(legacy)), {
    mode: "business", input: { ...legacy, horizonYears: 5, discountRate: 0 }, error: "",
  });
  const current = Object.freeze({ ...legacy, horizonYears: 12, discountRate: 7.25 });
  const before = JSON.stringify(current);
  const hash = buildHash("business", current);
  const params = new URLSearchParams(hash.split("?")[1]);
  assert.equal([...params].length, 9);
  assert.equal(params.get("horizonYears"), "12");
  assert.equal(params.get("discountRate"), "7.25");
  assert.deepEqual(parseHash(hash), { mode: "business", input: current, error: "" });
  assert.deepEqual(validateInput("business", current), current);
  assert.equal(JSON.stringify(current), before);
  assert.throws(() => validateInput("business", legacy));
  assert.throws(() => buildHash("business", legacy));
});

test("current working values and saved cards retain their distinct discount assumptions without a read-time write", () => {
  const business = {
    ...legacyBusiness(),
    horizonYears: 30,
    discountRate: 100,
  };
  const savedInput = {
    ...legacyBusiness(),
    horizonYears: 1,
    discountRate: 0.0000001,
  };
  const data = {
    ...freshState(),
    business,
    saved: [saved("business", "one-year", savedInput)],
  };
  const raw = JSON.stringify(data);
  let writes = 0;
  const storage = {
    getItem: () => raw,
    setItem() {
      writes++;
      throw new Error("Reading must not write");
    },
  };
  assert.deepEqual(loadState(storage), {
    state: data,
    warning: "",
    requiresRecovery: false,
  });
  assert.equal(writes, 0);
  assert.equal(storage.getItem(STORAGE_KEY), raw);
  assert.deepEqual(parseHash(buildHash("business", savedInput)), {
    mode: "business",
    input: savedInput,
    error: "",
  });
});

test("partial or invalid discounting fields and incomplete old inputs never receive legacy defaults", () => {
  const malformed = [
    { ...legacyBusiness(), horizonYears: 5 },
    { ...legacyBusiness(), discountRate: 0 },
    { ...legacyBusiness(), horizonYears: null, discountRate: 0 },
    { ...legacyBusiness(), horizonYears: 5, discountRate: null },
    { ...legacyBusiness(), horizonYears: 1.5, discountRate: 0 },
    { ...legacyBusiness(), horizonYears: 0, discountRate: 0 },
    { ...legacyBusiness(), horizonYears: 31, discountRate: 0 },
    { ...legacyBusiness(), horizonYears: 5, discountRate: -1 },
    { ...legacyBusiness(), horizonYears: 5, discountRate: 101 },
    legacyBusiness({ annualTonnes: null }),
    legacyBusiness({ annualSavings: "0" }),
    legacyBusiness({ carbonPrice: -1 }),
  ];
  for (const key of Object.keys(legacyBusiness())) {
    const input = legacyBusiness();
    delete input[key];
    malformed.push(input, { ...input, horizonYears: 5, discountRate: 0 });
  }
  for (const input of malformed) {
    const data = { ...freshState(), business: input, saved: [saved("business", "bad-card", input), saved("policy", "good-card")] };
    const raw = JSON.stringify(data);
    const storage = memoryStorage(raw);
    const loaded = loadState(storage);
    assert.equal(loaded.requiresRecovery, true, raw);
    assert.ok(loaded.warning, raw);
    assert.deepEqual(loaded.state.business, BUSINESS_DEFAULTS, raw);
    assert.deepEqual(loaded.state.saved, [saved("policy", "good-card")], raw);
    assert.equal(storage.read(), raw);
    assert.throws(() => validateInput("business", input));
  }
});

test("legacy storage with unknown metadata retains recovery protection", () => {
  const input = legacyBusiness({ note: "Do not silently discard this older note" });
  const raw = JSON.stringify({ ...freshState(), business: input, saved: [saved("business", "older-with-note", input)] });
  const storage = memoryStorage(raw);
  const loaded = loadState(storage);
  assert.equal(loaded.requiresRecovery, true);
  assert.ok(loaded.warning);
  assert.deepEqual(loaded.state.business, { ...legacyBusiness(), horizonYears: 5, discountRate: 0 });
  assert.equal(loaded.state.saved.length, 1);
  assert.equal(loaded.state.saved[0].input.horizonYears, 5);
  assert.equal(storage.read(), raw);
});

test("business links reject missing, null, invalid and repeated new parameters", () => {
  const old = legacyHash(legacyBusiness());
  const current = buildHash("business", { ...legacyBusiness(), horizonYears: 5, discountRate: 0 });
  const cases = [
    old + "&horizonYears=5",
    old + "&discountRate=0",
    current + "&horizonYears=5",
    current + "&discountRate=0",
    current + "&%68orizonYears=6",
    old + "&revenue=600000",
    current.replace("horizonYears=5", "horizonYears="),
    current.replace("horizonYears=5", "horizonYears=null"),
    current.replace("horizonYears=5", "horizonYears=1.5"),
    current.replace("horizonYears=5", "horizonYears=31"),
    current.replace("discountRate=0", "discountRate="),
    current.replace("discountRate=0", "discountRate=null"),
    current.replace("discountRate=0", "discountRate=NaN"),
    current.replace("discountRate=0", "discountRate=Infinity"),
    current.replace("discountRate=0", "discountRate=101"),
  ];
  for (const key of Object.keys(legacyBusiness())) {
    const params = new URLSearchParams(old.split("?")[1]);
    params.delete(key);
    cases.push(`#business?${params}`);
    params.set("horizonYears", "5");
    params.set("discountRate", "0");
    cases.push(`#business?${params}`);
  }
  for (const hash of cases) {
    const parsed = parseHash(hash);
    assert.equal(parsed.mode, "business");
    assert.equal(parsed.input, null, hash);
    assert.ok(parsed.error, hash);
  }
});
