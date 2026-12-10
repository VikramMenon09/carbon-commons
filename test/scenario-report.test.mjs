import test from "node:test";
import assert from "node:assert/strict";
import { scenarioReportHTML } from "../dist/scenario-report.js";
import { APP_VERSION } from "../dist/version.js";

const decode = (value) => value
  .replaceAll("&lt;", "<")
  .replaceAll("&gt;", ">")
  .replaceAll("&quot;", '"')
  .replaceAll("&#39;", "'")
  .replaceAll("&amp;", "&");

function table(html, id) {
  const markup = html.match(new RegExp(`<table id="${id}"[^>]*>([\\s\\S]*?)</table>`))?.[1];
  assert.ok(markup, `Missing table ${id}`);
  const body = markup.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1];
  assert.ok(body, `Missing table body ${id}`);
  const rows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => {
    assert.match(row, /^<th scope="row">/);
    return [...row.matchAll(/<(?:th|td)(?: [^>]*)?>([\s\S]*?)<\/(?:th|td)>/g)].map(([, cell]) => decode(cell));
  });
  const headers = [...markup.match(/<thead>([\s\S]*?)<\/thead>/)[1].matchAll(/<th scope="col">([^]*?)<\/th>/g)].map(([, value]) => decode(value));
  return { rows, headers, values: Object.fromEntries(rows) };
}

const businessInputLabels = [
  "Annual revenue (USD/year)",
  "Annual operating cost before carbon charge (USD/year)",
  "Baseline emissions (tonnes CO2e/year)",
  "Carbon price (USD/tonne CO2e)",
  "Assumed emissions reduction (percent)",
  "Upfront investment (USD)",
  "Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)",
  "Analysis period (years)",
  "Annual real discount rate (percent)",
];
const businessOutcomeLabels = [
  "Baseline carbon charge (USD/year)",
  "Scenario emissions (tonnes CO2e/year)",
  "Avoided emissions (tonnes CO2e/year)",
  "Scenario carbon charge (USD/year)",
  "Avoided carbon charge (USD/year)",
  "Baseline operating cash surplus before income tax (USD/year)",
  "Scenario operating cash surplus before income tax (USD/year)",
  "Annual net cash effect (USD/year)",
  "Simple payback (years)",
  "Year-one incremental cash flow after investment (USD)",
  "Baseline operating cash margin (percent)",
  "Scenario operating cash margin (percent)",
  "Present value of year-end net cash flows (USD at year zero)",
  "Net present value over selected period (USD at year zero)",
  "Undiscounted net cash flow over selected period (USD)",
];
const policyInputLabels = [
  "Carbon price (USD/tonne CO2e)",
  "Revenue returned to households (percent)",
  "Assumed emissions reduction at USD 100/tonne CO2e (percent)",
  "Common household size (people)",
];
const policySummaryLabels = [
  "Scenario emissions reduction (fraction)",
  "Average baseline emissions (tonnes CO2e/household/year)",
  "Average scenario emissions (tonnes CO2e/household/year)",
  "Average avoided emissions (tonnes CO2e/household/year)",
  "Average carbon charge (USD/household/year)",
  "Equal household rebate (USD/household/year)",
  "Retained public funds (USD/household/year)",
  "Groups with a non-negative direct net transfer at a positive price (count)",
];
const policyBudgetLabels = [
  "Representative households (count)",
  "Total baseline emissions (tonnes CO2e/year)",
  "Total scenario emissions (tonnes CO2e/year)",
  "Total avoided emissions (tonnes CO2e/year)",
  "Total carbon charges (USD/year)",
  "Total household rebates (USD/year)",
  "Total retained public funds (USD/year)",
  "Total household net transfers (USD/year)",
  "Budget balance: charges minus rebates minus public funds (USD/year)",
];
const householdLabels = [
  "Household ID",
  "Household group",
  "Annual income (USD/year)",
  "Size-adjusted baseline emissions (tonnes CO2e/year)",
  "Scenario emissions (tonnes CO2e/year)",
  "Avoided emissions (tonnes CO2e/year)",
  "Annual carbon charge (USD/year)",
  "Annual household rebate (USD/year)",
  "Annual direct net transfer (USD/year)",
  "Net transfer as a share of income (percent)",
];
const sourceHouseholds = [
  ["q1", "Lowest income", 25000, 6],
  ["q2", "Lower middle", 50000, 10],
  ["q3", "Middle income", 80000, 14],
  ["q4", "Upper middle", 130000, 20],
  ["q5", "Highest income", 240000, 30],
];
const strings = (rows) => rows.map((row) => row.map(String));
const labeled = (labels, values) => labels.map((label, index) => [label, String(values[index])]);
const close = (actual, expected) => assert.ok(
  Math.abs(Number(actual) - expected) <= 8 * Number.EPSILON * Math.max(1, Math.abs(expected)),
  `${actual} should equal ${expected} within floating-point precision`,
);

test("business report includes every input, scalar outcome and worked year-zero-to-two ledger", () => {
  const input = {
    revenue: 1000, operatingCost: 100, annualTonnes: 0, carbonPrice: 0,
    reductionPercent: 0, investment: 100, annualSavings: 60,
    horizonYears: 2, discountRate: 100,
  };
  const html = scenarioReportHTML("business", input);
  assert.deepEqual(table(html, "business-inputs").rows, labeled(businessInputLabels, [1000, 100, 0, 0, 0, 100, 60, 2, 100]));
  // Two year-end benefits of 60 at 100% discount: 30 + 15 = 45; 45 - 100 = -55.
  assert.deepEqual(table(html, "business-outcomes").rows, labeled(businessOutcomeLabels, [
    0, 0, 0, 0, 0, 900, 960, 60, 1.6666666666666667, -40, 90, 96, 45, -55, 20,
  ]));
  assert.deepEqual(table(html, "business-cash-flows").headers, [
    "Year", "Cash flow (USD)", "Discount factor (fraction)",
    "Present value (USD at year zero)", "Cumulative cash flow (USD)",
    "Cumulative present value (USD at year zero)",
  ]);
  assert.deepEqual(table(html, "business-cash-flows").rows, strings([
    [0, -100, 1, -100, -100, -100],
    [1, 60, 0.5, 30, -40, -70],
    [2, 60, 0.25, 15, 20, -55],
  ]));
});

test("default business report retains the documented inputs and all default outcomes", () => {
  const html = scenarioReportHTML("business");
  assert.deepEqual(table(html, "business-inputs").rows, labeled(businessInputLabels, [1000000, 800000, 250, 50, 30, 50000, 12000, 5, 0]));
  assert.deepEqual(table(html, "business-outcomes").rows, labeled(businessOutcomeLabels, [
    12500, 175, 75, 8750, 3750, 187500, 203250, 15750, 3.1746031746031744,
    -34250, 18.75, 20.325, 78750, 28750, 28750,
  ]));
  assert.deepEqual(table(html, "business-cash-flows").rows, strings([
    [0, -50000, 1, -50000, -50000, -50000],
    [1, 15750, 1, 15750, -34250, -34250],
    [2, 15750, 1, 15750, -18500, -18500],
    [3, 15750, 1, 15750, -2750, -2750],
    [4, 15750, 1, 15750, 13000, 13000],
    [5, 15750, 1, 15750, 28750, 28750],
  ]));
});

test("offline reports retain a worked recurring-cost ledger and explain nonpositive payback", () => {
  const input = {
    revenue: 1000, operatingCost: 100, annualTonnes: 0, carbonPrice: 0,
    reductionPercent: 0, investment: 100, annualSavings: -60,
    horizonYears: 2, discountRate: 100,
  };
  const html = scenarioReportHTML("business", input);
  assert.deepEqual(table(html, "business-inputs").rows, labeled(businessInputLabels, [1000, 100, 0, 0, 0, 100, -60, 2, 100]));
  // Year-end costs discount to -30 and -15; investment makes total NPV -145.
  assert.deepEqual(table(html, "business-outcomes").rows, labeled(businessOutcomeLabels, [
    0, 0, 0, 0, 0, 900, 840, -60, "Not defined", -160, 90, 84, -45, -145, -220,
  ]));
  assert.deepEqual(table(html, "business-cash-flows").rows, strings([
    [0, -100, 1, -100, -100, -100],
    [1, -60, 0.5, -30, -160, -130],
    [2, -60, 0.25, -15, -220, -145],
  ]));
  assert.match(html, /positive for savings and negative for added recurring costs, excluding carbon charges/);
  assert.match(html, /Simple payback is not defined when that net effect is zero or negative, even with zero upfront cost/);
  const link = new URL(decode(html.match(/<a href="([^"]+)"/)[1]));
  assert.equal(new URLSearchParams(link.hash.split("?")[1]).get("annualSavings"), "-60");
});

test("offline zero net effects remain defined when recurring costs exactly cancel avoided charges", () => {
  for (const investment of [0, 50000]) {
    const html = scenarioReportHTML("business", { annualSavings: -3750, investment });
    const outcomes = table(html, "business-outcomes").values;
    assert.equal(outcomes["Avoided carbon charge (USD/year)"], "3750");
    assert.equal(outcomes["Annual net cash effect (USD/year)"], "0");
    assert.equal(outcomes["Simple payback (years)"], "Not defined");
    assert.equal(outcomes["Present value of year-end net cash flows (USD at year zero)"], "0");
    assert.equal(outcomes["Net present value over selected period (USD at year zero)"], String(-investment));
    for (const row of table(html, "business-cash-flows").rows.slice(1)) {
      assert.equal(row[1], "0");
      assert.equal(row[3], "0");
      assert.equal(row[5], String(-investment));
    }
  }
});

test("offline negative subnormal flows retain their signs and undefined discounted totals", () => {
  const html = scenarioReportHTML("business", {
    investment: 0, carbonPrice: 0, annualSavings: -Number.MIN_VALUE,
    horizonYears: 2, discountRate: 100,
  });
  const outcomes = table(html, "business-outcomes").values;
  assert.equal(outcomes["Annual net cash effect (USD/year)"], "-5e-324");
  assert.equal(outcomes["Present value of year-end net cash flows (USD at year zero)"], "Not defined");
  assert.equal(outcomes["Net present value over selected period (USD at year zero)"], "Not defined");
  assert.equal(outcomes["Undiscounted net cash flow over selected period (USD)"], "-1e-323");
  assert.equal(outcomes["Simple payback (years)"], "Not defined");
  assert.deepEqual(table(html, "business-cash-flows").rows, [
    ["0", "0", "1", "0", "0", "0"],
    ["1", "-5e-324", "0.5", "Not defined", "-5e-324", "Not defined"],
    ["2", "-5e-324", "0.25", "Not defined", "-1e-323", "Not defined"],
  ]);
  assert.match(html, /A nonzero discounted flow too small for the calculation to represent stays Not defined/);
  const link = new URL(decode(html.match(/<a href="([^"]+)"/)[1]));
  assert.equal(new URLSearchParams(link.hash.split("?")[1]).get("annualSavings"), "-5e-324");
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test("default policy report includes all inputs, eight summary fields, nine totals and five complete ledgers", () => {
  const html = scenarioReportHTML("policy");
  assert.deepEqual(table(html, "policy-inputs").rows, labeled(policyInputLabels, [50, 75, 10, 2.5]));
  assert.deepEqual(table(html, "policy-summary").rows, labeled(policySummaryLabels, [0.05, 16, 15.2, 0.8, 760, 570, 190, 2]));
  assert.deepEqual(table(html, "policy-budget").rows, labeled(policyBudgetLabels, [5, 80, 76, 4, 3800, 2850, 950, -950, 0]));
  assert.deepEqual(table(html, "policy-household-definitions").rows, strings(sourceHouseholds));
  const expected = [
    [5.7, 0.3, 285, 570, 285, 1.14],
    [9.5, 0.5, 475, 570, 95, 0.19],
    [13.3, 0.7, 665, 570, -95, -0.11875],
    [19, 1, 950, 570, -380, -0.2923076923076923],
    [28.5, 1.5, 1425, 570, -855, -0.35625],
  ];
  for (let index = 0; index < sourceHouseholds.length; index++) {
    const [id, label, income, baseline] = sourceHouseholds[index];
    const ledger = table(html, `policy-household-${id}`);
    assert.deepEqual(ledger.rows.map(([name]) => name), householdLabels);
    assert.deepEqual(ledger.rows.slice(0, 4), labeled(householdLabels.slice(0, 4), [id, label, income, baseline]));
    ledger.rows.slice(4).forEach(([, value], field) => close(value, expected[index][field]));
  }
  // An exact model token is retained rather than shortened to the display value 5.7.
  assert.equal(table(html, "policy-household-q1").values["Scenario emissions (tonnes CO2e/year)"], "5.699999999999999");
  assert.equal(table(html, "policy-household-q1").values["Annual direct net transfer (USD/year)"], "285.00000000000006");
});

test("policy at 125 USD, 40% response and 75% rebates has independently worked complete ledgers", () => {
  const html = scenarioReportHTML("policy", { carbonPrice: 125, response: 40, rebateShare: 75, householdSize: 2.5 });
  assert.deepEqual(table(html, "policy-summary").rows, labeled(policySummaryLabels, [0.5, 16, 8, 8, 1000, 750, 250, 2]));
  assert.deepEqual(table(html, "policy-budget").rows, labeled(policyBudgetLabels, [5, 80, 40, 40, 5000, 3750, 1250, -1250, 0]));
  const ledgers = [
    ["q1", "Lowest income", 25000, 6, 3, 3, 375, 750, 375, 1.5],
    ["q2", "Lower middle", 50000, 10, 5, 5, 625, 750, 125, 0.25],
    ["q3", "Middle income", 80000, 14, 7, 7, 875, 750, -125, -0.15625],
    ["q4", "Upper middle", 130000, 20, 10, 10, 1250, 750, -500, -0.38461538461538464],
    ["q5", "Highest income", 240000, 30, 15, 15, 1875, 750, -1125, -0.46875],
  ];
  for (const ledger of ledgers) {
    assert.deepEqual(table(html, `policy-household-${ledger[0]}`).rows, labeled(householdLabels, ledger));
  }
});

test("source household definitions stay unscaled when calculated households double in size", () => {
  const html = scenarioReportHTML("policy", { householdSize: 5, response: 0 });
  assert.deepEqual(table(html, "policy-household-definitions").rows, strings(sourceHouseholds));
  for (const [id, label, income, baseline] of sourceHouseholds) {
    const values = table(html, `policy-household-${id}`).values;
    assert.equal(values["Household ID"], id);
    assert.equal(values["Household group"], label);
    assert.equal(values["Annual income (USD/year)"], String(income));
    assert.equal(values["Size-adjusted baseline emissions (tonnes CO2e/year)"], String(baseline * 2));
  }
  assert.match(html, /unscaled source definitions use 2\.5 people per household/);
});

test("zero, undefined ratios and unrepresentable positive present values remain distinct", () => {
  const zero = scenarioReportHTML("business", { revenue: 0, investment: 0, carbonPrice: 0, annualSavings: 0 });
  const outcomes = table(zero, "business-outcomes").values;
  assert.equal(outcomes["Simple payback (years)"], "Not defined");
  assert.equal(outcomes["Baseline operating cash margin (percent)"], "Not defined");
  assert.equal(outcomes["Scenario operating cash margin (percent)"], "Not defined");
  assert.equal(outcomes["Annual net cash effect (USD/year)"], "0");
  assert.equal(outcomes["Present value of year-end net cash flows (USD at year zero)"], "0");
  const immediate = table(scenarioReportHTML("business", { investment: 0 }), "business-outcomes").values;
  assert.equal(immediate["Simple payback (years)"], "0");
  const tiny = scenarioReportHTML("business", { investment: 0, carbonPrice: 0, annualSavings: Number.MIN_VALUE, horizonYears: 2, discountRate: 100 });
  assert.equal(table(tiny, "business-outcomes").values["Annual net cash effect (USD/year)"], "5e-324");
  assert.equal(table(tiny, "business-outcomes").values["Present value of year-end net cash flows (USD at year zero)"], "Not defined");
  assert.equal(table(tiny, "business-outcomes").values["Net present value over selected period (USD at year zero)"], "Not defined");
  assert.deepEqual(table(tiny, "business-cash-flows").rows, [
    ["0", "0", "1", "0", "0", "0"],
    ["1", "5e-324", "0.5", "Not defined", "5e-324", "Not defined"],
    ["2", "5e-324", "0.25", "Not defined", "1e-323", "Not defined"],
  ]);
  for (const input of [{ revenue: Number.MIN_VALUE }, { investment: Number.MIN_VALUE, annualSavings: 1e12 }]) {
    assert.ok(table(scenarioReportHTML("business", input), "business-outcomes").rows.some(([, value]) => value === "Not defined"));
  }
  assert.doesNotMatch(tiny, /NaN|Infinity/);
});

test("zero-price policy preserves emissions and represents every charge, rebate and net transfer as zero", () => {
  const html = scenarioReportHTML("policy", { carbonPrice: 0, response: 40, rebateShare: 100 });
  assert.deepEqual(table(html, "policy-summary").rows, labeled(policySummaryLabels, [0, 16, 16, 0, 0, 0, 0, 0]));
  assert.deepEqual(table(html, "policy-budget").rows, labeled(policyBudgetLabels, [5, 80, 80, 0, 0, 0, 0, 0, 0]));
  for (const [id, label, income, baseline] of sourceHouseholds) {
    assert.deepEqual(table(html, `policy-household-${id}`).rows, labeled(householdLabels, [id, label, income, baseline, baseline, 0, 0, 0, 0, 0]));
  }
});

test("tiny and long inputs keep their round-trip tokens in exact tables and the reproducible link", () => {
  const inputs = [
    ["business", { carbonPrice: 199.99999999999997, discountRate: 7.123456789012345, annualSavings: 1e-200 }],
    ["policy", { carbonPrice: 1e-12, rebateShare: 75.12345678901235, response: 1e-15, householdSize: 2.123456789012345 }],
  ];
  for (const [mode, input] of inputs) {
    const html = scenarioReportHTML(mode, input);
    const rows = table(html, `${mode}-inputs`).rows;
    for (const value of Object.values(input)) assert.ok(rows.some(([, token]) => token === String(value)));
    const link = new URL(decode(html.match(/<a href="([^"]+)"/)[1]));
    const query = new URLSearchParams(link.hash.split("?")[1]);
    for (const [key, value] of Object.entries(input)) assert.equal(query.get(key), String(value));
    assert.doesNotMatch(html, /NaN|Infinity/);
  }
  const policy = scenarioReportHTML("policy", { carbonPrice: 1e-12 });
  assert.ok(Number(table(policy, "policy-household-q1").values["Annual direct net transfer (USD/year)"]) > 0);
  assert.ok(Number(table(policy, "policy-household-q3").values["Annual direct net transfer (USD/year)"]) < 0);
  const business = scenarioReportHTML("business", { annualTonnes: 1e9, reductionPercent: 1e-15, carbonPrice: 200, annualSavings: 0 });
  assert.equal(table(business, "business-outcomes").values["Avoided emissions (tonnes CO2e/year)"], "1.0000000000000002e-8");
  assert.ok(Number(table(business, "business-outcomes").values["Avoided carbon charge (USD/year)"]) > 0);
});

test("maximum business inputs retain all 31 ledger rows and complete six-column values", () => {
  const html = scenarioReportHTML("business", {
    revenue: 1e12, operatingCost: 1e12, annualTonnes: 1e9, carbonPrice: 200,
    reductionPercent: 100, investment: 1e12, annualSavings: 1e12,
    horizonYears: 30, discountRate: 100,
  });
  const rows = table(html, "business-cash-flows").rows;
  assert.equal(rows.length, 31);
  assert.deepEqual(rows[0], strings([[0, -1e12, 1, -1e12, -1e12, -1e12]])[0]);
  for (let year = 1; year <= 30; year++) {
    assert.equal(rows[year].length, 6);
    assert.deepEqual(rows[year].slice(0, 5), strings([[year, 1.2e12, 2 ** -year, 1.2e12 * 2 ** -year, 1.2e12 * year - 1e12]])[0]);
    close(rows[year][5], 1.2e12 * (1 - 2 ** -year) - 1e12);
  }
  assert.equal(table(html, "business-outcomes").values["Undiscounted net cash flow over selected period (USD)"], "35000000000000");
  assert.doesNotMatch(html, /NaN|Infinity/);
  const policy = scenarioReportHTML("policy", { carbonPrice: 200, response: 40, rebateShare: 100, householdSize: 6 });
  assert.equal(table(policy, "policy-inputs").rows.length, 4);
  assert.equal(table(policy, "policy-budget").values["Representative households (count)"], "5");
  assert.equal(table(policy, "policy-summary").values["Retained public funds (USD/household/year)"], "0");
  assert.equal(table(policy, "policy-household-q5").rows.length, 10);
});

test("reports are deterministic, ignore hostile extras without reading them and do not mutate inputs", () => {
  for (const mode of ["business", "policy"]) {
    const input = { carbonPrice: 17.125, title: '<script src="https://evil.invalid/"></script>', name: "Saved case", href: "javascript:alert(1)", output: "tampered" };
    Object.defineProperty(input, "households", { enumerable: true, get() { throw new Error("Do not read extra results"); } });
    Object.defineProperty(input, "input", { enumerable: true, get() { throw new Error("Do not read nested input"); } });
    Object.freeze(input);
    const expected = scenarioReportHTML(mode, { carbonPrice: 17.125 });
    assert.equal(scenarioReportHTML(mode, input), expected);
    assert.equal(scenarioReportHTML(mode, input), expected);
    assert.equal(input.carbonPrice, 17.125);
    assert.doesNotMatch(expected, /evil\.invalid|Saved case|javascript:|tampered/);
    assert.notEqual(scenarioReportHTML(mode, { carbonPrice: 17.126 }), expected);
    assert.equal(scenarioReportHTML(mode, undefined), scenarioReportHTML(mode, {}));
  }
});

test("reports delegate strict numeric types and all existing input bounds to the models", () => {
  const bounds = {
    business: {
      revenue: [0, 1e12], operatingCost: [0, 1e12], annualTonnes: [0, 1e9],
      carbonPrice: [0, 200], reductionPercent: [0, 100], investment: [0, 1e12],
      annualSavings: [-1e12, 1e12], horizonYears: [1, 30], discountRate: [0, 100],
    },
    policy: { carbonPrice: [0, 200], rebateShare: [0, 100], response: [0, 40], householdSize: [1, 6] },
  };
  for (const [mode, fields] of Object.entries(bounds)) {
    for (const input of [null, [], 3, "scenario", true]) assert.throws(() => scenarioReportHTML(mode, input), TypeError);
    for (const [key, [minimum, maximum]] of Object.entries(fields)) {
      for (const value of ["50", NaN, Infinity, -Infinity, null, undefined, false, 1n]) {
        assert.throws(() => scenarioReportHTML(mode, { [key]: value }), TypeError);
      }
      assert.throws(() => scenarioReportHTML(mode, { [key]: minimum - 1 }), RangeError);
      assert.throws(() => scenarioReportHTML(mode, { [key]: maximum + 1 }), RangeError);
      assert.doesNotThrow(() => scenarioReportHTML(mode, { [key]: minimum }));
      assert.doesNotThrow(() => scenarioReportHTML(mode, { [key]: maximum }));
    }
  }
  assert.throws(() => scenarioReportHTML("business", { horizonYears: 2.5 }), RangeError);
  for (const mode of [undefined, null, "", "Business", "contribute", "__proto__", "toString", {}, [], Symbol("policy")]) {
    assert.throws(() => scenarioReportHTML(mode), RangeError);
  }
});

test("standalone HTML has versioned scope, only explicit online links, and no active or network-loaded resources", () => {
  for (const mode of ["business", "policy"]) {
    const html = scenarioReportHTML(mode);
    assert.match(html, /^<!doctype html>\n<html lang="en">/);
    assert.match(html, /<meta charset="utf-8">/);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
    assert.match(html, /default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'/);
    assert.ok(html.includes(`App version: ${APP_VERSION}`));
    assert.match(html, /not measured data, a forecast, a welfare estimate or investment advice/);
    assert.match(html, /illustrative constant USD/);
    assert.match(html, /CO2e means carbon dioxide equivalent/);
    assert.match(html, /browser's Print command/);
    assert.match(html, /exact round-trip decimal values/);
    assert.doesNotMatch(html, /<(?:script|img|link|iframe|object|embed|svg|form|input|button|video|audio|source|base)\b/i);
    assert.doesNotMatch(html, /\s(?:src|srcset|poster|on[a-z]+)\s*=/i);
    assert.doesNotMatch(html, /@import|url\s*\(/i);
    const links = [...html.matchAll(/<a href="([^"]+)" rel="noreferrer">([^<]+)<\/a>/g)];
    assert.equal(links.length, 2);
    for (const [, , label] of links) assert.match(label, /online/);
    const scenarioURL = new URL(decode(links[0][1]));
    assert.equal(scenarioURL.origin, "https://vikrammenon09.github.io");
    assert.equal(scenarioURL.pathname, "/carbon-commons/");
    assert.ok(scenarioURL.hash.startsWith(`#${mode}?`));
    assert.ok(links[0][1].includes("&amp;"));
    assert.equal(decode(links[1][1]), "https://github.com/VikramMenon09/carbon-commons/blob/main/docs/METHODOLOGY.md");
    assert.equal(new URLSearchParams(scenarioURL.hash.split("?")[1]).size, mode === "business" ? 9 : 4);
  }
});

test("all tables have named keyboard regions, captions and row headers with printable wrapping", () => {
  for (const mode of ["business", "policy"]) {
    const html = scenarioReportHTML(mode);
    const ids = [...html.matchAll(/<table id="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(ids.length, mode === "business" ? 3 : 9);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) {
      assert.ok(html.includes(`<div class="table-region" role="region" tabindex="0" aria-labelledby="${id}-caption">`));
      assert.ok(html.includes(`<caption id="${id}-caption">`));
      assert.ok(table(html, id).rows.length > 0);
    }
    assert.match(html, /@media \(max-width: 420px\)/);
    assert.match(html, /@media print/);
    assert.match(html, /\.table-region:focus-visible \{ outline: 3px solid #52674b; outline-offset: 3px; \}/);
    assert.match(html.split("@media print")[1], /\.table-region:focus-visible \{ outline: none; \}/);
    assert.match(html, /\.wide-table \{ min-width: 0; width: 100%; \}/);
    assert.match(html, /#policy-household-definitions th:first-child \{ width: 16%; \}/);
    assert.match(html, /\.household \{ break-inside: avoid; page-break-inside: avoid; \}/);
    assert.match(html, /thead \{ display: table-header-group; \}/);
    assert.match(html, /overflow-wrap: anywhere/);
    assert.match(html, /\.table-region \{ overflow: visible; max-width: none;/);
  }
});
