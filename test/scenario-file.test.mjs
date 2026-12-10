import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SCENARIO_FILE_BYTES, parseScenarioFile, serializeScenarioFile,
  validateScenarioRecords,
} from "../dist/scenario-file.js";
import { BUSINESS_DEFAULTS } from "../dist/business.js";
import { DEFAULTS } from "../dist/model.js";
import { APP_VERSION } from "../dist/version.js";

function record(mode = "business", overrides = {}, name = "Hypothetical case") {
  return { mode, name, input: { ...(mode === "business" ? BUSINESS_DEFAULTS : DEFAULTS), ...overrides } };
}
function file(scenarios = [record()], appVersion = "1.5.0") {
  return { format: "carbon-commons-scenarios", schemaVersion: 1, appVersion, scenarios };
}
const parse = (value) => parseScenarioFile(JSON.stringify(value));

test("all six cross-lab cases round-trip complete inputs and Number precision without IDs or results", () => {
  const records = [
    record("business", { revenue: 1e12, operatingCost: 0, annualTonnes: 1e9, carbonPrice: 200,
      reductionPercent: 100, investment: 1e12, annualSavings: 1e12, horizonYears: 30, discountRate: 100 }),
    record("business", { revenue: 0, operatingCost: Number.MIN_VALUE, annualTonnes: Number.MIN_VALUE,
      carbonPrice: Number.MIN_VALUE, reductionPercent: Number.MIN_VALUE, investment: 0,
      annualSavings: Number.MIN_VALUE, horizonYears: 1, discountRate: 0 }),
    record("business", { carbonPrice: 60.25, reductionPercent: 0.12345678901234568, discountRate: 3.125 }),
    record("policy", { carbonPrice: 0, rebateShare: 0, response: 0, householdSize: 1 }),
    record("policy", { carbonPrice: 200, rebateShare: 100, response: 40, householdSize: 6 }),
    record("policy", { carbonPrice: Number.MIN_VALUE, rebateShare: 33.333333333333336,
      response: 0.000000000000000003, householdSize: 2.75 }, "Café 🌍 \"case\"\nline"),
  ];
  const saved = records.map((item, index) => ({ id: `local-${index}`, ...item }));
  const before = structuredClone(saved);
  const text = serializeScenarioFile(saved);
  assert.ok(text.endsWith("\n"));
  assert.equal(text, serializeScenarioFile(saved));
  assert.equal(new TextEncoder().encode(text).length < MAX_SCENARIO_FILE_BYTES, true);
  const restored = parseScenarioFile(text);
  assert.deepEqual(restored, file(records, APP_VERSION));
  assert.deepEqual(saved, before);
  assert.ok(!text.includes('"id"') && !text.includes("local-"));
  assert.deepEqual(Object.keys(restored), ["format", "schemaVersion", "appVersion", "scenarios"]);
  for (const item of restored.scenarios) {
    assert.deepEqual(Object.keys(item), ["mode", "name", "input"]);
    assert.equal(Object.keys(item.input).length, item.mode === "business" ? 9 : 4);
  }
});

test("validation makes independent canonical copies and leaves frozen callers untouched", () => {
  const input = Object.freeze({ ...BUSINESS_DEFAULTS, carbonPrice: -0 });
  const original = Object.freeze({ mode: "business", name: "  Keep name spacing  ", input });
  const supplied = Object.freeze([original]);
  const result = validateScenarioRecords(supplied);
  assert.equal(result[0].name, original.name);
  assert.equal(Object.is(result[0].input.carbonPrice, -0), false);
  assert.equal(Object.is(original.input.carbonPrice, -0), true);
  result[0].input.revenue = 42;
  result[0].name = "changed copy";
  assert.equal(original.input.revenue, 1000000);
  assert.equal(original.name, "  Keep name spacing  ");
  assert.deepEqual(parseScenarioFile(serializeScenarioFile([record()])).scenarios, [record()]);
});

test("schema one files round-trip added operating costs at the lower bound and subnormal precision", () => {
  const records = [
    record("business", { annualSavings: -1e12 }, "Maximum added cost"),
    record("business", { annualSavings: -5000 }, "Added operating cost"),
    record("business", { annualSavings: -Number.MIN_VALUE, carbonPrice: 0, discountRate: 100 }, "Tiny added cost"),
    record("policy", { carbonPrice: 125, rebateShare: 100 }, "Unchanged policy case"),
  ];
  const text = serializeScenarioFile(records);
  assert.deepEqual(parseScenarioFile(text), file(records, APP_VERSION));
  assert.equal(JSON.parse(text).schemaVersion, 1);
  assert.match(text, /"annualSavings": -5e-324/);
  const invalid = [record("business", { annualSavings: -1e12 - 1 })];
  assert.throws(() => validateScenarioRecords(invalid));
  assert.throws(() => serializeScenarioFile(invalid));
  assert.throws(() => parse(file(invalid)));
});

test("envelope format and schema are exact while valid source versions remain informational", () => {
  for (const appVersion of ["0.0.0", "8.20.300", "1.2.3-alpha.0-rc+build.001", "1.2.3+" + "a".repeat(74)]) {
    assert.equal(parse(file([record()], appVersion)).appVersion, appVersion);
  }
  for (const appVersion of [null, 1, "", "v1.2.3", "1.2", "01.2.3", "1.02.3", "1.2.03",
    "1.2.3-01", "1.2.3-rc..1", "1.2.3+", "1.2.3-α", "1.2.3\n", "1.2.3+" + "a".repeat(75)]) {
    assert.throws(() => parse(file([record()], appVersion)), undefined, String(appVersion));
  }
  for (const change of [{ format: "other" }, { schemaVersion: 2 }, { schemaVersion: "1" },
    { schemaVersion: true }, { results: {} }, { version: 1 }]) {
    assert.throws(() => parse({ ...file(), ...change }));
  }
  for (const key of Object.keys(file())) {
    const invalid = file(); delete invalid[key];
    assert.throws(() => parse(invalid));
  }
});

test("duplicate members at every object level and escaped key aliases are rejected", () => {
  const original = JSON.stringify(file());
  const invalid = [
    original.replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1'),
    original.replace('"format":', '"format":"ignored","\\u0066ormat":'),
    original.replace('"name":', '"name":"first","name":'),
    original.replace('"name":', '"n\\u0061me":"first","name":'),
    original.replace('"carbonPrice":50', '"carbonPrice":50,"carbonPrice":25'),
    original.replace('"carbonPrice":50', '"\\u0063arbonPrice":25,"carbonPrice":50'),
    original.replace('"schemaVersion":1', '"schemaVersion":2,"schemaVersion":1'),
  ];
  for (const text of invalid) assert.throws(() => parseScenarioFile(text), /duplicate JSON field/);
  const names = ['literal "key": 7, { [ ] } and \\ backslash', 'a \\"quoted\\" key: value'];
  const legitimate = file(names.map((name) => record("policy", {}, name)));
  assert.deepEqual(parse(legitimate), legitimate);
});

test("UTF-8 size is bounded before JSON.parse and the inclusive byte limit is accepted", () => {
  assert.equal(MAX_SCENARIO_FILE_BYTES, 32768);
  const base = JSON.stringify(file());
  const atLimit = base + " ".repeat(MAX_SCENARIO_FILE_BYTES - new TextEncoder().encode(base).length);
  assert.deepEqual(parseScenarioFile(atLimit), file());
  const originalParse = JSON.parse;
  let calls = 0;
  JSON.parse = () => { calls++; throw new Error("Should not parse oversized data"); };
  try {
    for (const text of [atLimit + " ", '"' + "界".repeat(12000) + '"']) {
      assert.throws(() => parseScenarioFile(text), /32,768-byte limit/);
    }
    assert.equal(calls, 0);
  } finally { JSON.parse = originalParse; }
});

test("malformed, deeply nested or nonobject JSON is rejected without a custom recursive parser", () => {
  for (const text of ["", " ", "null", "true", '"text"', "[]", "{}", "{", "[1,]",
    '{"format":NaN}', '{"format":Infinity}', "/*comment*/" + JSON.stringify(file()),
    JSON.stringify(file()) + " trailing", "\uFEFF" + JSON.stringify(file()),
    "[".repeat(6000) + "0" + "]".repeat(6000)]) {
    assert.throws(() => parseScenarioFile(text));
  }
  for (const input of [null, undefined, 42, {}, new Uint8Array([123, 125])])
    assert.throws(() => parseScenarioFile(input));
});

test("files require one to six records and at most three supplied records per lab", () => {
  for (const scenarios of [null, {}, [], [record(), record(), record(), record()],
    Array.from({ length: 7 }, (_, index) => record(index % 2 ? "policy" : "business"))]) {
    assert.throws(() => parse(file(scenarios)));
  }
  const duplicateRecords = [record(), record("business", {}, "Different name")];
  assert.deepEqual(parse(file(duplicateRecords)).scenarios, duplicateRecords);
  const sparse = [record(), , record()];
  assert.throws(() => validateScenarioRecords(sparse));
  const withExtra = [record()]; withExtra.notes = "not portable";
  assert.throws(() => validateScenarioRecords(withExtra));
});

test("all current numeric fields are required and no legacy fill or coercion is allowed", () => {
  for (const mode of ["business", "policy"]) {
    for (const key of Object.keys(record(mode).input)) {
      const missing = record(mode); delete missing.input[key];
      assert.throws(() => validateScenarioRecords([missing]));
      for (const invalid of [null, undefined, true, false, "0", NaN, Infinity, -Infinity]) {
        const supplied = record(mode, { [key]: invalid });
        assert.throws(() => validateScenarioRecords([supplied]));
      }
    }
  }
  const legacy = record(); delete legacy.input.horizonYears; delete legacy.input.discountRate;
  assert.throws(() => parse(file([legacy])));
  for (const input of [null, [], "inputs", { ...BUSINESS_DEFAULTS, unexpected: 1 }])
    assert.throws(() => validateScenarioRecords([{ ...record(), input }]));
  for (const input of [{ horizonYears: 1.5 }, { horizonYears: 31 }, { discountRate: 101 },
    { carbonPrice: -1 }, { investment: 1e12 + 1 }])
    assert.throws(() => validateScenarioRecords([record("business", input)]));
  assert.throws(() => validateScenarioRecords([record("policy", { householdSize: 0.5 })]));
});

test("overflow and nonzero JSON underflow fail while true zero and the smallest Number survive", () => {
  const base = JSON.stringify(file([record("policy")]));
  for (const literal of ["1e999", "-1e999", "1e-999", "-1e-999", "0.0001e-999", "2e-324"]) {
    assert.throws(() => parseScenarioFile(base.replace('"carbonPrice":50', `"carbonPrice":${literal}`)));
  }
  for (const literal of ["0e-999", "0.000e-999", "-0e999", "0e999"]) {
    assert.equal(parseScenarioFile(base.replace('"carbonPrice":50', `"carbonPrice":${literal}`)).scenarios[0].input.carbonPrice, 0);
  }
  assert.equal(parseScenarioFile(base.replace('"carbonPrice":50', '"carbonPrice":5e-324')).scenarios[0].input.carbonPrice, Number.MIN_VALUE);
});

test("names retain Unicode and harmless literal markup but reject blanks, overlength and lone surrogates", () => {
  for (const name of ["😀".repeat(40), "x".repeat(80), "  café  ", '<img src=x onerror="attack()">', "line\n\t\"quote\""]) {
    assert.equal(parse(file([record("business", {}, name)])).scenarios[0].name, name);
  }
  for (const name of [null, 42, "", " \n\t", "x".repeat(81), "😀".repeat(41), "\uD800", "\uDC00", "x\uD800y"]) {
    assert.throws(() => parse(file([record("business", {}, name)])));
  }
});

test("prototype-shaped metadata, inherited fields and accessors are rejected without evaluation", () => {
  const original = JSON.stringify(file());
  for (const key of ["__proto__", "constructor", "prototype", "toString"]) {
    assert.throws(() => parseScenarioFile(original.replace('"schemaVersion":1', `"schemaVersion":1,"${key}":{}`)));
    assert.throws(() => parseScenarioFile(original.replace('"name":', `"${key}":{},"name":`)));
    assert.throws(() => parseScenarioFile(original.replace('"carbonPrice":50', `"carbonPrice":50,"${key}":{}`)));
    assert.throws(() => validateScenarioRecords([{ ...record(), mode: key }]));
  }
  assert.equal(Object.prototype.polluted, undefined);
  assert.throws(() => validateScenarioRecords([Object.create(record())]));
  assert.throws(() => validateScenarioRecords([{ ...record(), input: Object.create(BUSINESS_DEFAULTS) }]));
  let evaluated = 0;
  const getter = { ...record() };
  Object.defineProperty(getter, "name", { enumerable: true, get() { evaluated++; throw Error("Getter ran"); } });
  assert.throws(() => validateScenarioRecords([getter]));
  const input = { ...BUSINESS_DEFAULTS };
  Object.defineProperty(input, "revenue", { enumerable: true, get() { evaluated++; throw Error("Getter ran"); } });
  assert.throws(() => validateScenarioRecords([{ ...record(), input }]));
  const array = [record()];
  Object.defineProperty(array, "0", { enumerable: true, get() { evaluated++; throw Error("Getter ran"); } });
  assert.throws(() => validateScenarioRecords(array));
  assert.equal(evaluated, 0);
  for (const key of [Symbol("unknown"), "nonEnumerable"]) {
    const item = record();
    Object.defineProperty(item, key, { value: "unknown" });
    assert.throws(() => validateScenarioRecords([item]));
  }
});

test("serializer validates actual saved fields before stripping IDs and refuses invalid-record salvage", () => {
  const saved = { id: "browser-only", ...record() };
  assert.deepEqual(parseScenarioFile(serializeScenarioFile([saved])).scenarios, [record()]);
  assert.throws(() => validateScenarioRecords([saved]), /fields/);
  for (const id of [null, 123, "", " ", "x".repeat(81), "\uD800"]) {
    assert.throws(() => serializeScenarioFile([{ ...saved, id }]));
  }
  for (const item of [{ ...saved, result: 99 }, { ...saved, input: { ...saved.input, forecast: 0 } },
    { ...saved, input: { ...saved.input, carbonPrice: "50" } }, { ...saved, name: "" }]) {
    assert.throws(() => serializeScenarioFile([record("policy"), item]));
  }
  assert.throws(() => serializeScenarioFile([]));
});
