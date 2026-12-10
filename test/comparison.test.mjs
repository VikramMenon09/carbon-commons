import test from "node:test";
import assert from "node:assert/strict";
import { buildComparison, comparisonToCSV } from "../dist/comparison.js";
import { BUSINESS_DEFAULTS, calculateBusiness } from "../dist/business.js";
import { DEFAULTS, calculateScenario } from "../dist/model.js";
import { APP_VERSION } from "../dist/version.js";

const saved = (mode, id, input = {}, name = id) => ({
  id,
  name,
  mode,
  input: {
    ...(mode === "business" ? BUSINESS_DEFAULTS : DEFAULTS),
    ...input,
  },
});
const rowMap = (comparison) =>
  new Map(comparison.rows.map((row) => [row.key, row]));
const close = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) <=
      4 * Number.EPSILON * Math.max(Math.abs(expected), 1),
    `${actual} should equal ${expected}`,
  );

function freezeDeep(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

// A reader independent of the exporter: quoted delimiters/newlines and doubled
// quotes must recover the original field rather than create structural rows.
function parseCSV(text) {
  const rows = [];
  let cells = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      assert.equal(field, "", "Quotes must start a field");
      quoted = true;
    } else if (character === ",") {
      cells.push(field);
      field = "";
    } else if (character === "\r" || character === "\n") {
      if (character === "\r" && text[index + 1] === "\n") index++;
      rows.push([...cells, field]);
      cells = [];
      field = "";
    } else {
      field += character;
    }
  }
  assert.equal(quoted, false, "Quoted CSV fields must close");
  assert.deepEqual(cells, [], "CSV must end after a complete row");
  assert.equal(field, "", "CSV must end in a newline");
  return rows;
}

const businessCases = () => [
  saved("business", "first", {
    revenue: 1000,
    operatingCost: 600,
    annualTonnes: 10,
    carbonPrice: 20,
    reductionPercent: 50,
    investment: 200,
    annualSavings: 50,
  }),
  saved("business", "second", {
    revenue: 1200,
    operatingCost: 700,
    annualTonnes: 8,
    carbonPrice: 25,
    reductionPercent: 25,
    investment: 100,
    annualSavings: 10,
  }),
];

const policyCases = () => [
  saved("policy", "no-response", {
    carbonPrice: 100,
    rebateShare: 50,
    response: 0,
    householdSize: 2.5,
  }),
  saved("policy", "response-full-rebate", {
    carbonPrice: 100,
    rebateShare: 100,
    response: 25,
    householdSize: 2.5,
  }),
];

test("business comparisons retain distinct periods and rates in summaries and CSV", () => {
  const records = [
    saved("business", "two-years-discounted", { carbonPrice: 0, annualSavings: 60, investment: 100, horizonYears: 2, discountRate: 100 }),
    saved("business", "three-years-undiscounted", { carbonPrice: 0, annualSavings: 60, investment: 100, horizonYears: 3, discountRate: 0 }),
  ];
  const rows = rowMap(buildComparison("business", records));
  assert.deepEqual(rows.get("input.horizonYears").values, [2, 3]);
  assert.deepEqual(rows.get("input.discountRate").values, [100, 0]);
  assert.equal(rows.get("input.discountRate").deltaUnit, "percentage points");
  assert.deepEqual(rows.get("presentValueBenefits").values, [45, 180]);
  assert.deepEqual(rows.get("netPresentValue").values, [-55, 80]);
  assert.deepEqual(rows.get("netPresentValue").deltas, [0, 135]);
  const csv = comparisonToCSV("business", records);
  assert.match(csv, /input\.horizonYears[^\r\n]*,2,0,3,1/);
  assert.match(csv, /netPresentValue[^\r\n]*,-55,0,80,135/);
  records[0].input.annualSavings = Number.MIN_VALUE;
  const unavailable = rowMap(buildComparison("business", records));
  assert.deepEqual(unavailable.get("netPresentValue").values, [null, 80]);
  assert.deepEqual(unavailable.get("netPresentValue").deltas, [null, null]);
  assert.match(comparisonToCSV("business", records), /netPresentValue[^\r\n]*,Not defined,Not defined,80,Not defined/);
});

test("added operating costs compare negative, zero and positive net effects without changing their signs", () => {
  // Each case avoids 75 tonnes at USD 50: USD 3,750 offsets its recurring cost.
  const records = [
    saved("business", "loss", { annualSavings: -5000 }),
    saved("business", "zero", { annualSavings: -3750 }),
    saved("business", "gain", { annualSavings: -1000 }),
  ];
  const rows = rowMap(buildComparison("business", records, "zero"));
  assert.deepEqual(rows.get("input.annualSavings").values, [-5000, -3750, -1000]);
  assert.deepEqual(rows.get("input.annualSavings").deltas, [-1250, 0, 2750]);
  assert.equal(rows.get("input.annualSavings").unit, "USD/year");
  assert.deepEqual(rows.get("annualBenefit").values, [-1250, 0, 2750]);
  assert.deepEqual(rows.get("annualBenefit").deltas, [-1250, 0, 2750]);
  assert.deepEqual(rows.get("presentValueBenefits").values, [-6250, 0, 13750]);
  assert.deepEqual(rows.get("netPresentValue").values, [-56250, -50000, -36250]);
  assert.deepEqual(rows.get("netPresentValue").deltas, [-6250, 0, 13750]);
  assert.deepEqual(rows.get("paybackYears").values, [null, null, 200 / 11]);
  assert.deepEqual(rows.get("paybackYears").deltas, [null, null, null]);
  const csv = parseCSV(comparisonToCSV("business", records, "zero"));
  const input = csv.find(([key]) => key === "input.annualSavings");
  assert.equal(input[1], "Annual operating change: savings (+) or added costs (-) excluding carbon charge");
  assert.equal(input[3], "USD/year");
  assert.deepEqual(input.slice(5), ["-5000", "-1250", "-3750", "0", "-1000", "2750"]);
  assert.deepEqual(csv.find(([key]) => key === "annualBenefit").slice(5), ["-1250", "-1250", "0", "0", "2750", "2750"]);
  assert.deepEqual(csv.find(([key]) => key === "paybackYears").slice(5), ["Not defined", "Not defined", "Not defined", "Not defined", String(200 / 11), "Not defined"]);
  assert.match(csv.find(([key]) => key === "Operating change")[1], /negative means added recurring costs/);
  assert.match(csv.find(([key]) => key === "Not defined")[1], /payback needs a positive annual net cash effect/);
});

test("comparisons retain negative subnormal cash flows while underflowed present values stay undefined", () => {
  const records = [-Number.MIN_VALUE, 0, Number.MIN_VALUE].map((annualSavings, index) => saved("business", `tiny-${index}`, {
    annualSavings, investment: 0, carbonPrice: 0, horizonYears: 2, discountRate: 100,
  }));
  const rows = rowMap(buildComparison("business", records, "tiny-1"));
  assert.deepEqual(rows.get("annualBenefit").values, [-Number.MIN_VALUE, 0, Number.MIN_VALUE]);
  assert.deepEqual(rows.get("annualBenefit").deltas, [-Number.MIN_VALUE, 0, Number.MIN_VALUE]);
  for (const key of ["presentValueBenefits", "netPresentValue"]) {
    assert.deepEqual(rows.get(key).values, [null, 0, null]);
    assert.deepEqual(rows.get(key).deltas, [null, 0, null]);
  }
  assert.deepEqual(rows.get("undiscountedNetBenefit").values, [-1e-323, 0, 1e-323]);
  const csv = parseCSV(comparisonToCSV("business", records, "tiny-1"));
  assert.deepEqual(csv.find(([key]) => key === "netPresentValue").slice(5), ["Not defined", "Not defined", "0", "0", "Not defined", "Not defined"]);
  assert.deepEqual(csv.find(([key]) => key === "input.annualSavings").slice(5), ["-5e-324", "-5e-324", "0", "0", "5e-324", "5e-324"]);
  assert.match(csv.find(([key]) => key === "Not defined")[1], /nonzero discounted amount/);
});

test("business comparison has all independently calculated inputs, outputs and signed differences", () => {
  const comparison = buildComparison("business", businessCases());
  const rows = rowMap(comparison);
  const expected = {
    "input.revenue": [1000, 1200, 200],
    "input.operatingCost": [600, 700, 100],
    "input.annualTonnes": [10, 8, -2],
    "input.carbonPrice": [20, 25, 5],
    "input.reductionPercent": [50, 25, -25],
    "input.investment": [200, 100, -100],
    "input.annualSavings": [50, 10, -40],
    "input.horizonYears": [5, 5, 0],
    "input.discountRate": [0, 0, 0],
    baselineCarbonCost: [200, 200, 0],
    remainingTonnes: [5, 6, 1],
    avoidedTonnes: [5, 2, -3],
    futureCarbonCost: [100, 150, 50],
    avoidedCarbonCost: [100, 50, -50],
    baselineProfit: [200, 300, 100],
    futureProfit: [350, 360, 10],
    annualBenefit: [150, 60, -90],
    paybackYears: [4 / 3, 5 / 3, 1 / 3],
    yearOneNetBenefit: [-50, -40, 10],
    baselineMargin: [20, 25, 5],
    futureMargin: [35, 30, -5],
    presentValueBenefits: [750, 300, -450],
    netPresentValue: [550, 200, -350],
    undiscountedNetBenefit: [550, 200, -350],
  };
  assert.deepEqual([...rows.keys()], Object.keys(expected));
  for (const [key, [first, second, difference]] of Object.entries(expected)) {
    const row = rows.get(key);
    close(row.values[0], first);
    close(row.values[1], second);
    assert.equal(row.deltas[0], 0);
    close(row.deltas[1], difference);
    assert.equal(row.kind, key.startsWith("input.") ? "input" : "output");
    assert.ok(row.label.length > 0 && row.unit.length > 0);
  }
  assert.equal(
    rows.get("input.reductionPercent").deltaUnit,
    "percentage points",
  );
  assert.equal(rows.get("baselineMargin").deltaUnit, "percentage points");
  assert.equal(rows.get("baselineMargin").format, "percent");
  assert.equal(rows.get("annualBenefit").deltaUnit, "USD/year");
  assert.equal(rows.get("paybackYears").format, "years");
});

test("policy comparison has independently calculated averages and all five household transfers", () => {
  const rows = rowMap(buildComparison("policy", policyCases()));
  // With price 100 and no response, 16 average tonnes yield a 1600 charge.
  // A 25% response gives 12 tonnes and a 1200 charge; the second case rebates it all.
  const expected = {
    "input.carbonPrice": [100, 100, 0],
    "input.rebateShare": [50, 100, 50],
    "input.response": [0, 25, 25],
    "input.householdSize": [2.5, 2.5, 0],
    baselineTonnes: [16, 16, 0],
    afterTonnes: [16, 12, -4],
    avoidedTonnes: [0, 4, 4],
    reductionPercent: [0, 25, 25],
    averageTax: [1600, 1200, -400],
    dividend: [800, 1200, 400],
    publicFundsPerHousehold: [800, 0, -800],
    winners: [1, 3, 2],
    "households.q1.net": [200, 750, 550],
    "households.q2.net": [-200, 450, 650],
    "households.q3.net": [-600, 150, 750],
    "households.q4.net": [-1200, -300, 900],
    "households.q5.net": [-2200, -1050, 1150],
  };
  assert.deepEqual([...rows.keys()], Object.keys(expected));
  for (const [key, [first, second, difference]] of Object.entries(expected)) {
    assert.deepEqual(rows.get(key).values, [first, second], key);
    assert.deepEqual(rows.get(key).deltas, [0, difference], key);
  }
  assert.equal(rows.get("reductionPercent").unit, "percent");
  assert.equal(rows.get("reductionPercent").deltaUnit, "percentage points");
  assert.equal(rows.get("households.q5.net").unit, "USD/household/year");
  assert.equal(rows.get("winners").unit, "groups");
});

test("one to three cases preserve order and switch reference without reordering values", () => {
  const records = businessCases();
  records.unshift(
    saved("business", "third", { annualSavings: 90 }, "A prior case"),
  );
  const comparison = buildComparison("business", records, "second");
  assert.equal(comparison.referenceIndex, 2);
  assert.equal(comparison.referenceId, "second");
  assert.deepEqual(
    comparison.cases.map(({ id }) => id),
    ["third", "first", "second"],
  );
  assert.deepEqual(
    comparison.cases.map(({ name }) => name),
    ["A prior case", "first", "second"],
  );
  assert.deepEqual(
    rowMap(comparison).get("input.annualSavings").values,
    [90, 50, 10],
  );
  assert.deepEqual(
    rowMap(comparison).get("input.annualSavings").deltas,
    [80, 40, 0],
  );
  const first = buildComparison("business", records);
  assert.equal(first.referenceId, "third");
  assert.equal(first.referenceIndex, 0);
  const one = buildComparison("policy", [policyCases()[0]]);
  assert.equal(one.cases.length, 1);
  assert.ok(
    one.rows.every(({ deltas }) => deltas.length === 1 && deltas[0] === 0),
  );
  const reversed = rowMap(
    buildComparison("business", businessCases(), "second"),
  );
  assert.deepEqual(reversed.get("futureMargin").values, [35, 30]);
  assert.deepEqual(reversed.get("futureMargin").deltas, [5, 0]);
});

test("invalid modes, case counts, sparse arrays and malformed records are rejected by both APIs", () => {
  for (const api of [buildComparison, comparisonToCSV]) {
    for (const mode of [
      undefined,
      null,
      "",
      "contribute",
      "__proto__",
      {},
      false,
    ]) {
      assert.throws(() => api(mode, businessCases()));
    }
    for (const records of [
      undefined,
      null,
      {},
      "cases",
      [],
      Array(1),
      Array(4).fill(businessCases()[0]),
    ]) {
      assert.throws(() => api("business", records));
    }
    for (const record of [
      null,
      [],
      "case",
      1,
      {},
      Object.create(businessCases()[0]),
    ]) {
      assert.throws(() => api("business", [record]));
    }
    assert.throws(() =>
      api("business", [businessCases()[0], policyCases()[0]]),
    );
    assert.throws(() => api("policy", businessCases()));
  }
});

test("saved identifiers, names, uniqueness and reference membership follow bounded record constraints", () => {
  for (const api of [buildComparison, comparisonToCSV]) {
    for (const field of ["id", "name"]) {
      for (const value of [
        undefined,
        null,
        false,
        4,
        "",
        " \n\t",
        "x".repeat(81),
      ]) {
        const record = saved("business", "record");
        record[field] = value;
        assert.throws(
          () => api("business", [record]),
          `${field}: ${String(value)}`,
        );
      }
      const record = saved("business", "record");
      record[field] = "x".repeat(80);
      assert.doesNotThrow(() => api("business", [record]));
    }
    const duplicate = businessCases();
    duplicate[1].id = duplicate[0].id;
    assert.throws(() => api("business", duplicate));
    for (const reference of [null, false, 0, {}, "", "missing"]) {
      assert.throws(() => api("business", businessCases(), reference));
    }
  }
});

test("all saved inputs must be complete finite numbers within existing model bounds", () => {
  for (const mode of ["business", "policy"]) {
    for (const api of [buildComparison, comparisonToCSV]) {
      const complete = saved(mode, "valid");
      for (const key of Object.keys(complete.input)) {
        const missing = saved(mode, "missing");
        delete missing.input[key];
        assert.throws(() => api(mode, [missing]), key);
        for (const value of [
          undefined,
          null,
          false,
          "50",
          NaN,
          Infinity,
          -Infinity,
          mode === "business" && key === "annualSavings" ? -1e12 - 1 : -1,
          1e13,
        ]) {
          const invalid = saved(mode, "invalid", { [key]: value });
          assert.throws(() => api(mode, [invalid]), key);
        }
      }
      for (const input of [null, [], "input", 1]) {
        assert.throws(() => api(mode, [{ ...complete, input }]));
      }
    }
  }
});

test("undefined ratios remain null and never acquire a misleading zero reference difference", () => {
  const records = [
    saved("business", "no-ratios", {
      revenue: 0,
      annualSavings: 0,
      carbonPrice: 0,
    }),
    businessCases()[0],
  ];
  const first = rowMap(buildComparison("business", records));
  assert.deepEqual(first.get("paybackYears").values, [null, 4 / 3]);
  assert.deepEqual(first.get("paybackYears").deltas, [null, null]);
  assert.deepEqual(first.get("baselineMargin").values, [null, 20]);
  assert.deepEqual(first.get("baselineMargin").deltas, [null, null]);
  const second = rowMap(buildComparison("business", records, "first"));
  assert.deepEqual(second.get("paybackYears").deltas, [null, 0]);
  assert.deepEqual(second.get("baselineMargin").deltas, [null, 0]);
  assert.match(comparisonToCSV("business", records), /Not defined/);
});

test("differences of opposite huge finite margins become null instead of infinity", () => {
  const records = [
    saved("business", "loss", {
      revenue: 1e-294,
      operatingCost: 1e12,
      annualTonnes: 0,
      annualSavings: 0,
    }),
    saved("business", "gain", {
      revenue: 1e-294,
      operatingCost: 0,
      annualTonnes: 0,
      annualSavings: 1e12,
    }),
  ];
  for (const reference of ["loss", "gain"]) {
    const comparison = buildComparison("business", records, reference);
    const row = rowMap(comparison).get("futureMargin");
    assert.ok(row.values[0] < -8e307 && Number.isFinite(row.values[0]));
    assert.ok(row.values[1] > 8e307 && Number.isFinite(row.values[1]));
    assert.equal(row.deltas[reference === "loss" ? 1 : 0], null);
    assert.equal(row.deltas[comparison.referenceIndex], 0);
    assert.ok(
      comparison.rows.every(({ values, deltas }) =>
        [...values, ...deltas].every(
          (value) => value === null || Number.isFinite(value),
        ),
      ),
    );
    assert.doesNotMatch(
      comparisonToCSV("business", records, reference),
      /NaN|Infinity/,
    );
  }
});

test("minimum positive and negative representable changes survive without a tolerance or display rounding", () => {
  const input = {
    revenue: 0,
    operatingCost: 0,
    annualTonnes: 0,
    carbonPrice: 0,
    reductionPercent: 0,
    investment: 0,
    annualSavings: 0,
  };
  const records = [0, Number.MIN_VALUE, Number.MIN_VALUE * 2].map(
    (annualSavings, index) =>
      saved("business", String(index), { ...input, annualSavings }),
  );
  const rows = rowMap(buildComparison("business", records, "1"));
  for (const key of [
    "input.annualSavings",
    "annualBenefit",
    "yearOneNetBenefit",
  ]) {
    assert.deepEqual(rows.get(key).values, [
      0,
      Number.MIN_VALUE,
      Number.MIN_VALUE * 2,
    ]);
    assert.deepEqual(rows.get(key).deltas, [
      -Number.MIN_VALUE,
      0,
      Number.MIN_VALUE,
    ]);
  }
  assert.match(comparisonToCSV("business", records, "1"), /-5e-324/);
  const policy = rowMap(
    buildComparison("policy", [
      saved("policy", "zero", { carbonPrice: 0 }),
      saved("policy", "small", { carbonPrice: 1e-12 }),
    ]),
  );
  assert.ok(policy.get("households.q1.net").deltas[1] > 0);
  assert.ok(policy.get("households.q5.net").deltas[1] < 0);
  assert.ok(policy.get("reductionPercent").deltas[1] > 0);
});

test("inputs and saved records stay untouched and caller-provided results are ignored", () => {
  for (const mode of ["business", "policy"]) {
    const record = saved(
      mode,
      "exact",
      {},
      'A saved "name", unchanged\nnext line',
    );
    record.output = { annualBenefit: "=1+1", households: "forged" };
    record.paybackYears = undefined;
    record.baselineProfit = Infinity;
    record.households = [{ net: "=SUM(1,2)" }];
    const before = structuredClone(record);
    freezeDeep(record);
    const records = Object.freeze([record]);
    const comparison = buildComparison(mode, records);
    const csv = comparisonToCSV(mode, records);
    assert.deepEqual(record, before);
    assert.deepEqual(comparison.cases[0], {
      id: record.id,
      name: record.name,
      input: record.input,
    });
    assert.notEqual(comparison.cases[0].input, record.input);
    assert.doesNotMatch(csv, /forged|=1\+1|=SUM|Infinity/);
    const inputKey = Object.keys(record.input)[0];
    comparison.cases[0].input[inputKey] = -1;
    comparison.rows[0].values[0] = -1;
    const repeated = buildComparison(mode, records);
    assert.equal(repeated.cases[0].input[inputKey], record.input[inputKey]);
    assert.equal(repeated.rows[0].values[0], record.input[inputKey]);
    assert.equal(comparisonToCSV(mode, records), csv);
  }
});

test("CSV recovers every input, displayed output and difference with full precision and units", () => {
  const business = [
    saved("business", "precise", {
      revenue: 0.12345678901234568,
      annualTonnes: 1e9,
      reductionPercent: 1e-15,
      investment: 1e-12,
      annualSavings: 0,
      carbonPrice: 200,
    }),
    ...businessCases(),
  ];
  const policy = [
    saved("policy", "precise", {
      carbonPrice: 1e-12,
      rebateShare: 87.5000000001,
      response: 0.12345678901234568,
      householdSize: 1.2345678901234567,
    }),
    ...policyCases(),
  ];
  for (const [mode, records] of [
    ["business", business],
    ["policy", policy],
  ]) {
    const comparison = buildComparison(mode, records, records[1].id);
    const csv = comparisonToCSV(mode, records, records[1].id);
    const parsed = parseCSV(csv);
    assert.ok(csv.endsWith("\r\n"));
    assert.deepEqual(
      parsed.find(([label]) => label === "App version"),
      ["App version", APP_VERSION],
    );
    assert.deepEqual(
      parsed.find(([label]) => label === "Reference case"),
      ["Reference case", "Case 2"],
    );
    assert.match(
      parsed.find(([label]) => label === "Scope")[1],
      /Hypothetical comparative accounting/,
    );
    const start = parsed.findIndex(([label]) => label === "Key");
    assert.deepEqual(parsed[start], [
      "Key",
      "Metric",
      "Kind",
      "Unit",
      "Change unit",
      "Case 1 value",
      "Case 1 change",
      "Case 2 value",
      "Case 2 change",
      "Case 3 value",
      "Case 3 change",
    ]);
    const matrix = new Map(
      parsed.slice(start + 1).map((line) => [line[0], line]),
    );
    assert.equal(matrix.size, comparison.rows.length);
    for (const row of comparison.rows) {
      const exported = matrix.get(row.key);
      assert.deepEqual(exported.slice(0, 5), [
        row.key,
        row.label,
        row.kind,
        row.unit,
        row.deltaUnit,
      ]);
      assert.deepEqual(
        exported.slice(5),
        row.values
          .flatMap((value, index) => [value, row.deltas[index]])
          .map((value) => (value === null ? "Not defined" : String(value))),
      );
      for (const [index, value] of row.values.entries()) {
        if (value !== null)
          assert.equal(Number(exported[5 + 2 * index]), value);
      }
    }
    // Verify the precision oracle against model outputs as well as the matrix.
    for (const [index, record] of records.entries()) {
      for (const [key, value] of Object.entries(record.input)) {
        assert.equal(Number(matrix.get(`input.${key}`)[5 + 2 * index]), value);
      }
      const calculated =
        mode === "business"
          ? calculateBusiness(record.input)
          : calculateScenario(record.input);
      for (const row of comparison.rows.filter(
        ({ kind }) => kind === "output",
      )) {
        const expected = row.key.startsWith("households.")
          ? calculated.households.find(({ id }) => id === row.key.split(".")[1])
              .net
          : row.key === "reductionPercent" && mode === "policy"
            ? calculated.reductionRate * 100
            : calculated[row.key];
        assert.equal(
          matrix.get(row.key)[5 + 2 * index],
          expected === null ? "Not defined" : String(expected),
        );
      }
    }
  }
});

test("CSV keeps formula-like multiline names and IDs in prefixed quoted data cells only", () => {
  const names = [
    "=SUM(1,2)",
    '+cmd|"quoted"\n@next',
    '\t-1\r\n=HYPERLINK("x")',
  ];
  const ids = ['=ID,"one"', "\r\n+another", "@third\t"];
  const records = names.map((name, index) =>
    saved("business", ids[index], {}, name),
  );
  const csv = comparisonToCSV("business", records, ids[2]);
  const parsed = parseCSV(csv);
  const mappingStart = parsed.findIndex(([label]) => label === "Case");
  assert.deepEqual(
    parsed.slice(mappingStart + 1, mappingStart + 4),
    names.map((name, index) => [
      `Case ${index + 1}`,
      `Name: ${name}`,
      `ID: ${ids[index]}`,
    ]),
  );
  assert.match(csv, /"Name: =SUM\(1,2\)"/);
  assert.match(csv, /"ID: =ID,""one"""/);
  assert.deepEqual(
    parsed.find(([label]) => label === "Reference case"),
    ["Reference case", "Case 3"],
  );
  const recovered = parsed
    .slice(mappingStart + 1, mappingStart + 4)
    .map(([, name, id]) => ({
      name: name.slice("Name: ".length),
      id: id.slice("ID: ".length),
    }));
  assert.deepEqual(
    recovered,
    records.map(({ name, id }) => ({ name, id })),
  );
  assert.equal(
    parsed.filter(([label]) => /^Case [123]$/.test(label)).length,
    3,
  );
  assert.ok(
    parsed
      .flat()
      .filter((cell) => /SUM|HYPERLINK|another|third/.test(cell))
      .every((cell) => cell.startsWith("Name: ") || cell.startsWith("ID: ")),
  );
});

test("CSV recomputes after record edits and rejects comparison objects as replacement inputs", () => {
  const records = businessCases();
  const first = comparisonToCSV("business", records);
  const comparison = buildComparison("business", records);
  comparison.rows[0].values[0] = "=1+1";
  assert.equal(comparisonToCSV("business", records), first);
  assert.throws(() => comparisonToCSV("business", comparison));
  assert.throws(() => comparisonToCSV(comparison));
  records[0].input.revenue = 900;
  const parsed = parseCSV(comparisonToCSV("business", records));
  assert.equal(parsed.find(([key]) => key === "input.revenue")[5], "900");
  records[0].input.revenue = "=1+1";
  assert.throws(() => comparisonToCSV("business", records));
});

test("negative zero is normalized without turning defined zero or positive payback into null", () => {
  const records = [
    saved("business", "zero", { investment: -0, annualSavings: 1 }),
  ];
  const comparison = buildComparison("business", records);
  assert.equal(Object.is(comparison.cases[0].input.investment, -0), false);
  const payback = rowMap(comparison).get("paybackYears");
  assert.deepEqual(payback.values, [0]);
  assert.deepEqual(payback.deltas, [0]);
  for (const row of comparison.rows) {
    for (const value of [...row.values, ...row.deltas])
      assert.equal(Object.is(value, -0), false);
  }
});
