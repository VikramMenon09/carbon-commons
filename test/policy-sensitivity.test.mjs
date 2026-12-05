import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, HOUSEHOLDS } from "../dist/model.js";
import { APP_VERSION } from "../dist/version.js";
import {
  POLICY_CARBON_PRICES,
  buildPolicyPriceSensitivity,
  policySensitivityToCSV,
} from "../dist/policy-sensitivity.js";

const WORKED_INPUT = Object.freeze({
  carbonPrice: 125, rebateShare: 75, response: 40, householdSize: 2.5,
});

function close(actual, expected, message = "", scale = Math.max(Math.abs(actual), Math.abs(expected))) {
  assert.ok(Number.isFinite(actual), `${message}: finite result required`);
  const tolerance = 64 * Number.EPSILON * scale;
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, got ${actual}`);
}

// Independently parse quoted CSV cells, including escaped quotation marks.
function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') {
      assert.equal(cell, "", "a quoted cell starts at the cell boundary");
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\r" && text[index + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      index++;
    } else {
      assert.notEqual(character, "\n", "unquoted row delimiters use CRLF");
      assert.notEqual(character, "\r", "unquoted row delimiters use CRLF");
      cell += character;
    }
  }
  assert.equal(quoted, false);
  assert.equal(cell, "");
  assert.deepEqual(row, []);
  return rows;
}

function table(rows, section) {
  const position = rows.findIndex((row) => row.length === 1 && row[0] === section);
  assert.notEqual(position, -1, `missing ${section}`);
  const end = rows.findIndex((row, index) => index > position && row.length === 1 && row[0] === "");
  return { header: rows[position + 1], rows: rows.slice(position + 2, end === -1 ? undefined : end) };
}

function csvTables(report) {
  const rows = parseCSV(policySensitivityToCSV(report));
  return {
    rows,
    baseline: table(rows, "Synthetic baseline households (unscaled at 2.5 people)"),
    summary: table(rows, "Trial summaries"),
    totals: table(rows, "Trial totals (five representative households)"),
    ledger: table(rows, "Household ledgers for every independent trial"),
  };
}

test("fixed policy grid and normalized default report have the agreed shape", () => {
  assert.deepEqual(POLICY_CARBON_PRICES, [0, 25, 50, 100, 150, 200]);
  assert.ok(Object.isFrozen(POLICY_CARBON_PRICES));
  assert.throws(() => POLICY_CARBON_PRICES.push(201), TypeError);
  const report = buildPolicyPriceSensitivity();
  assert.deepEqual(Object.keys(report), ["input", "prices", "rows"]);
  assert.deepEqual(report.input, DEFAULTS);
  assert.notEqual(report.input, DEFAULTS);
  assert.deepEqual(report.prices, [0, 25, 50, 100, 150, 200]);
  assert.notEqual(report.prices, POLICY_CARBON_PRICES);
  assert.deepEqual(report.rows.filter((row) => row.isCurrent).map((row) => row.carbonPrice), [50]);
  for (const row of report.rows) {
    assert.deepEqual(Object.keys(row), ["carbonPrice", "isCurrent", "scenario"]);
    assert.equal(row.scenario.households.length, 5);
    assert.equal(row.scenario.input.carbonPrice, row.carbonPrice);
  }
});

test("default sweep matches independently worked annual average amounts", () => {
  // Baseline = (6 + 10 + 14 + 20 + 30) / 5 = 16 tonnes.
  const expected = [
    [0, 0, 16, 0, 0, 0, 0],
    [25, 0.025, 15.6, 0.4, 390, 292.5, 97.5],
    [50, 0.05, 15.2, 0.8, 760, 570, 190],
    [100, 0.1, 14.4, 1.6, 1440, 1080, 360],
    [150, 0.15, 13.6, 2.4, 2040, 1530, 510],
    [200, 0.2, 12.8, 3.2, 2560, 1920, 640],
  ];
  const report = buildPolicyPriceSensitivity();
  for (const [index, [price, reduction, remaining, avoided, charge, dividend, retained]] of expected.entries()) {
    const { carbonPrice, scenario } = report.rows[index];
    assert.equal(carbonPrice, price);
    close(scenario.reductionRate, reduction);
    close(scenario.baselineTonnes, 16);
    close(scenario.afterTonnes, remaining);
    close(scenario.avoidedTonnes, avoided);
    close(scenario.averageTax, charge);
    close(scenario.dividend, dividend);
    close(scenario.publicFundsPerHousehold, retained);
    assert.equal(scenario.winners, price === 0 ? 0 : 2);
  }
  const current = report.rows.find((row) => row.isCurrent).scenario;
  for (const [index, [after, avoided, charge, net]] of [
    [5.7, 0.3, 285, 285], [9.5, 0.5, 475, 95],
    [13.3, 0.7, 665, -95], [19, 1, 950, -380], [28.5, 1.5, 1425, -855],
  ].entries()) {
    const household = current.households[index];
    close(household.afterTonnes, after);
    close(household.avoidedTonnes, avoided);
    close(household.tax, charge);
    close(household.dividend, 570);
    close(household.net, net);
  }
});

test("40 percent response includes the hand-worked 125 price and nonmonotone revenue", () => {
  const report = buildPolicyPriceSensitivity(WORKED_INPUT);
  assert.deepEqual(report.prices, [0, 25, 50, 100, 125, 150, 200]);
  const anchors = [
    [0, 0, 16, 0], [25, 0.1, 14.4, 360], [50, 0.2, 12.8, 640],
    [100, 0.4, 9.6, 960], [125, 0.5, 8, 1000],
    [150, 0.6, 6.4, 960], [200, 0.8, 3.2, 640],
  ];
  for (const [index, [price, reduction, after, charge]] of anchors.entries()) {
    assert.equal(report.rows[index].carbonPrice, price);
    close(report.rows[index].scenario.reductionRate, reduction);
    close(report.rows[index].scenario.afterTonnes, after);
    close(report.rows[index].scenario.averageTax, charge);
  }
  const current = report.rows.find((row) => row.isCurrent).scenario;
  assert.equal(current.dividend, 750);
  assert.equal(current.publicFundsPerHousehold, 250);
  assert.equal(current.winners, 2);
  const expectedHouseholds = [
    ["q1", 25000, 6, 3, 375, 375, 1.5],
    ["q2", 50000, 10, 5, 625, 125, 0.25],
    ["q3", 80000, 14, 7, 875, -125, -0.15625],
    ["q4", 130000, 20, 10, 1250, -500, -5 / 13],
    ["q5", 240000, 30, 15, 1875, -1125, -0.46875],
  ];
  for (const [index, [id, income, baseline, after, tax, net, share]] of expectedHouseholds.entries()) {
    const household = current.households[index];
    assert.equal(household.id, id);
    assert.equal(household.income, income);
    assert.equal(household.baselineTonnes, baseline);
    assert.equal(household.afterTonnes, after);
    assert.equal(household.avoidedTonnes, after);
    assert.equal(household.tax, tax);
    assert.equal(household.dividend, 750);
    assert.equal(household.net, net);
    close(household.netShareIncome, share);
  }
  assert.deepEqual(current.totals, {
    householdCount: 5, baselineTonnes: 80, afterTonnes: 40,
    avoidedTonnes: 40, tax: 5000, dividends: 3750, publicFunds: 1250,
    netHouseholds: -1250, budgetBalance: 0,
  });
  assert.ok(report.rows.at(-1).scenario.averageTax < report.rows[3].scenario.averageTax);
});

test("exact grid identity retains off-grid, adjacent and subnormal current prices", () => {
  for (const carbonPrice of [0, -0, 25, 50, 100, 150, 200, 125,
    Number.MIN_VALUE, 1e-300, 0.1, 24.999999999999996,
    25.000000000000004, 199.99999999999997]) {
    const report = buildPolicyPriceSensitivity({carbonPrice});
    assert.equal(report.prices.length, [0, 25, 50, 100, 150, 200].includes(carbonPrice) ? 6 : 7);
    assert.equal(report.rows.length, report.prices.length);
    const current = report.rows.filter((row) => row.isCurrent);
    assert.equal(current.length, 1);
    assert.ok(current[0].carbonPrice === carbonPrice);
    assert.ok(Object.is(report.input.carbonPrice, carbonPrice));
    for (let index = 1; index < report.prices.length; index++) {
      assert.ok(report.prices[index - 1] < report.prices[index]);
    }
  }
});

test("the other three inputs stay fixed and every trial owns independent snapshots", () => {
  const baselineBefore = structuredClone(HOUSEHOLDS);
  const original = Object.freeze({...WORKED_INPUT});
  const report = buildPolicyPriceSensitivity(original);
  for (const {scenario} of report.rows) {
    assert.notEqual(scenario.input, original);
    assert.notEqual(scenario.input, report.input);
    for (const key of ["rebateShare", "response", "householdSize"]) {
      assert.equal(scenario.input[key], original[key]);
    }
  }
  for (let index = 1; index < report.rows.length; index++) {
    const previous = report.rows[index - 1].scenario;
    const scenario = report.rows[index].scenario;
    assert.notEqual(scenario.input, previous.input);
    assert.notEqual(scenario.households, previous.households);
    assert.notEqual(scenario.households[0], previous.households[0]);
    assert.notEqual(scenario.totals, previous.totals);
  }
  report.input.response = 0;
  report.rows[0].scenario.input.householdSize = 6;
  report.rows[0].scenario.households[0].income = 1;
  report.rows[0].scenario.households[0].label = "edited";
  report.rows[0].scenario.totals.tax = 1;
  report.prices.push(999);
  assert.equal(report.rows[1].scenario.input.response, 40);
  assert.equal(report.rows[1].scenario.input.householdSize, 2.5);
  assert.equal(report.rows[1].scenario.households[0].income, 25000);
  assert.equal(report.rows[1].scenario.households[0].label, "Lowest income");
  close(report.rows[1].scenario.totals.tax, 1800);
  assert.deepEqual(original, WORKED_INPUT);
  assert.deepEqual(HOUSEHOLDS, baselineBefore);
  assert.equal(DEFAULTS.response, 10);
  assert.deepEqual(buildPolicyPriceSensitivity(original).prices, [0, 25, 50, 100, 125, 150, 200]);
});

test("strict validation, partial defaults and unknown-field semantics stay unchanged", () => {
  for (const value of [null, [], "input", 1, false]) {
    assert.throws(() => buildPolicyPriceSensitivity(value), TypeError);
  }
  for (const key of ["carbonPrice", "rebateShare", "response", "householdSize"]) {
    for (const value of [undefined, null, "50", true, false, NaN, Infinity, -Infinity]) {
      assert.throws(() => buildPolicyPriceSensitivity({[key]: value}), TypeError);
    }
  }
  for (const [key, low, high] of [["carbonPrice", 0, 200], ["rebateShare", 0, 100],
    ["response", 0, 40], ["householdSize", 1, 6]]) {
    assert.throws(() => buildPolicyPriceSensitivity({[key]: low === 0 ? -Number.MIN_VALUE : 0.999}), RangeError);
    assert.throws(() => buildPolicyPriceSensitivity({[key]: high + 0.001}), RangeError);
  }
  assert.deepEqual(buildPolicyPriceSensitivity({response: 40}).input, {...DEFAULTS, response: 40});
  const unknown = {rebateShare: 50, get ignored() { throw new Error("unknown field read"); }};
  assert.deepEqual(buildPolicyPriceSensitivity(unknown).input, {...DEFAULTS, rebateShare: 50});
  const inherited = Object.create({carbonPrice: 125, response: "invalid inherited field"});
  assert.deepEqual(buildPolicyPriceSensitivity(inherited).input, DEFAULTS);
});

test("no rebate and full rebate retain direct-transfer and budget meanings", () => {
  for (const rebateShare of [0, 100]) {
    for (const {carbonPrice, scenario} of buildPolicyPriceSensitivity({...WORKED_INPUT, rebateShare}).rows) {
      if (rebateShare === 0) {
        assert.equal(scenario.dividend, 0);
        assert.equal(scenario.publicFundsPerHousehold, scenario.averageTax);
        assert.equal(scenario.winners, 0);
        for (const household of scenario.households) close(household.net, -household.tax);
      } else {
        assert.equal(scenario.publicFundsPerHousehold, 0);
        assert.equal(scenario.totals.publicFunds, 0);
        assert.equal(scenario.dividend, scenario.averageTax);
        assert.equal(scenario.winners, carbonPrice === 0 ? 0 : 3);
        close(scenario.totals.netHouseholds, 0, "full rebate net transfer", scenario.totals.tax);
      }
      close(scenario.totals.tax, scenario.totals.dividends + scenario.totals.publicFunds);
    }
  }
});

test("household-size limits scale emissions and charges but never income", () => {
  for (const [householdSize, baseline, after, charge, dividend] of [
    [1, 6.4, 3.2, 400, 300], [6, 38.4, 19.2, 2400, 1800],
  ]) {
    const current = buildPolicyPriceSensitivity({...WORKED_INPUT, householdSize})
      .rows.find((row) => row.isCurrent).scenario;
    close(current.baselineTonnes, baseline);
    close(current.afterTonnes, after);
    close(current.averageTax, charge);
    close(current.dividend, dividend);
    assert.deepEqual(current.households.map((household) => household.income), [25000, 50000, 80000, 130000, 240000]);
    close(current.households[0].baselineTonnes, householdSize === 1 ? 2.4 : 14.4);
    close(current.households[4].baselineTonnes, householdSize === 1 ? 12 : 72);
  }
  for (const {carbonPrice, scenario} of buildPolicyPriceSensitivity({response: 0, householdSize: 6,
    rebateShare: 100, carbonPrice: 200}).rows) {
    assert.equal(scenario.reductionRate, 0);
    assert.equal(scenario.avoidedTonnes, 0);
    assert.equal(scenario.afterTonnes, scenario.baselineTonnes);
    close(scenario.averageTax, carbonPrice === 200 ? 7680 : 38.4 * carbonPrice);
  }
});

test("neutral transfers normalize arithmetic noise while real tiny transfers survive", () => {
  // Returning 6/16 of revenue makes q1's direct transfer neutral at any price.
  for (const {scenario} of buildPolicyPriceSensitivity({...WORKED_INPUT, rebateShare: 37.5}).rows) {
    assert.equal(scenario.households[0].net, 0);
    assert.equal(scenario.households[0].netShareIncome, 0);
  }
  const tiny = buildPolicyPriceSensitivity({carbonPrice: 1e-300, response: 0})
    .rows.find((row) => row.isCurrent).scenario;
  assert.ok(tiny.households[0].net > 0);
  assert.ok(tiny.households[0].netShareIncome > 0);
  assert.ok(tiny.households[4].net < 0);
  const smallResponse = buildPolicyPriceSensitivity({response: 1e-20, carbonPrice: 100})
    .rows.find((row) => row.isCurrent).scenario;
  assert.equal(smallResponse.afterTonnes, 16);
  assert.ok(smallResponse.avoidedTonnes > 0);
  close(smallResponse.avoidedTonnes, 1.6e-21, "tiny avoided quantity");
});

test("budget and emissions conservation hold over all supported corners and intermediate settings", () => {
  for (const response of [0, 10, 40]) {
    for (const rebateShare of [0, 37.5, 75, 100]) {
      for (const householdSize of [1, 2.5, 6]) {
        const report = buildPolicyPriceSensitivity({response, rebateShare, householdSize, carbonPrice: 125});
        for (const {scenario} of report.rows) {
          const totals = scenario.totals;
          close(scenario.baselineTonnes, scenario.afterTonnes + scenario.avoidedTonnes);
          close(totals.baselineTonnes, totals.afterTonnes + totals.avoidedTonnes);
          close(totals.tax, totals.dividends + totals.publicFunds);
          close(totals.netHouseholds, -totals.publicFunds, "net household transfers", totals.tax);
          close(totals.budgetBalance, 0, "budget residual", totals.tax);
          for (const household of scenario.households) {
            close(household.baselineTonnes, household.afterTonnes + household.avoidedTonnes);
            close(household.net, household.dividend - household.tax, "household net transfer",
              Math.max(household.dividend, household.tax));
          }
          for (const value of Object.values(totals)) assert.ok(Number.isFinite(value));
        }
      }
    }
  }
});

test("CSV identifies its version, original inputs, scope, grid, units and numerical limits", () => {
  const {rows} = csvTables(buildPolicyPriceSensitivity(WORKED_INPUT));
  const value = (label) => rows.find((row) => row[0] === label)?.[1];
  assert.equal(value("App version"), APP_VERSION);
  assert.match(value("Scope"), /Synthetic.*not observed data, a forecast, a causal estimate or a welfare analysis/);
  assert.match(value("Period"), /One year.*no calendar-year calibration/);
  assert.match(value("Currency"), /Illustrative USD.*no inflation or exchange-rate adjustment/);
  assert.match(value("Sensitivity"), /Only carbon price varies.*rebate share, response and household size remain fixed.*not a time path, probability distribution or search for an optimum/);
  assert.match(value("Revenue interpretation"), /higher price can lower collected revenue/);
  assert.match(value("Response assumption"), /not an estimated elasticity.*80 percent/);
  assert.match(value("Numerical limits"), /binary64.*underflow.*not exact real arithmetic/);
  assert.match(value("Supported input bounds"), /0-200.*0-100.*0-40.*1-6/);
  assert.match(value("Totals scope"), /five representative households.*not national totals/);
  assert.equal(value("Fixed price grid (USD/tonne CO2e)"), "0, 25, 50, 100, 150, 200");
  assert.match(value("Trial selection"), /exact normalized current input.*exact numeric equality.*sorted numerically.*no rounding/);
  assert.match(value("Current marker"), /^"Current input price" is true only/);
  for (const [label, expected] of [
    ["Current input carbon price (USD/tonne CO2e)", "125"],
    ["Revenue returned to households (percent)", "75"],
    ["Assumed reduction at USD 100 per tonne CO2e (percent)", "40"],
    ["Household size (people)", "2.5"],
  ]) assert.equal(value(label), expected);
});

test("CSV baseline records are original and unscaled with explicit equal weights", () => {
  const {baseline, ledger} = csvTables(buildPolicyPriceSensitivity({...WORKED_INPUT, householdSize: 6}));
  assert.deepEqual(baseline.header, ["Household ID", "Household group", "Annual income (illustrative USD/year)",
    "Unscaled baseline emissions at 2.5 people (tonnes CO2e/year)", "Household weight (fraction)"]);
  assert.deepEqual(baseline.rows, [
    ["q1", "Lowest income", "25000", "6", "0.2"],
    ["q2", "Lower middle", "50000", "10", "0.2"],
    ["q3", "Middle income", "80000", "14", "0.2"],
    ["q4", "Upper middle", "130000", "20", "0.2"],
    ["q5", "Highest income", "240000", "30", "0.2"],
  ]);
  const current = ledger.rows.filter((row) => row[1] === "true");
  close(Number(current[0][5]), 14.4);
  assert.equal(Number(current[4][5]), 72);
});

test("CSV has all eight summary fields, nine totals fields and five full ledgers per trial", () => {
  const {summary, totals, ledger} = csvTables(buildPolicyPriceSensitivity(WORKED_INPUT));
  assert.equal(summary.rows.length, 7);
  assert.equal(summary.header.length, 10);
  assert.equal(totals.rows.length, 7);
  assert.equal(totals.header.length, 11);
  assert.equal(ledger.rows.length, 35);
  assert.deepEqual(ledger.header, ["Carbon price (USD/tonne CO2e)", "Current input price",
    "Household ID", "Household group", "Annual income (illustrative USD/year)",
    "Size-adjusted baseline emissions (tonnes CO2e/year)", "Remaining emissions (tonnes CO2e/year)",
    "Avoided emissions (tonnes CO2e/year)", "Carbon charge (illustrative USD/year)",
    "Equal dividend (illustrative USD/year)", "Net transfer (illustrative USD/year)", "Net transfer (percent of income)"]);
  assert.deepEqual(summary.rows.find((row) => row[1] === "true"),
    [125, true, 0.5, 16, 8, 8, 1000, 750, 250, 2].map(String));
  assert.deepEqual(totals.rows.find((row) => row[1] === "true"),
    [125, true, 5, 80, 40, 40, 5000, 3750, 1250, -1250, 0].map(String));
  const current = ledger.rows.filter((row) => row[1] === "true");
  assert.deepEqual(current[0], [125, true, "q1", "Lowest income", 25000, 6, 3, 3, 375, 750, 375, 1.5].map(String));
  assert.deepEqual(current[4], [125, true, "q5", "Highest income", 240000, 30, 15, 15, 1875, 750, -1125, -0.46875].map(String));
  for (const price of [0, 25, 50, 100, 125, 150, 200]) {
    const rows = ledger.rows.filter((row) => row[0] === String(price));
    assert.deepEqual(rows.map((row) => row[2]), ["q1", "q2", "q3", "q4", "q5"]);
    assert.ok(rows.every((row) => row[1] === String(price === 125)));
  }
  for (const section of [summary, totals, ledger]) {
    assert.ok(section.rows.every((row) => row.length === section.header.length));
  }
});

test("every numeric CSV result round-trips without display rounding, including tiny values", () => {
  const summaryKeys = ["reductionRate", "baselineTonnes", "afterTonnes", "avoidedTonnes",
    "averageTax", "dividend", "publicFundsPerHousehold", "winners"];
  const totalKeys = ["householdCount", "baselineTonnes", "afterTonnes", "avoidedTonnes", "tax",
    "dividends", "publicFunds", "netHouseholds", "budgetBalance"];
  const householdKeys = ["id", "label", "income", "baselineTonnes", "afterTonnes", "avoidedTonnes",
    "tax", "dividend", "net", "netShareIncome"];
  for (const input of [{}, WORKED_INPUT, {carbonPrice: Number.MIN_VALUE},
    {carbonPrice: 1e-300, response: 1e-20, rebateShare: 1e-30, householdSize: 1},
    {carbonPrice: 199.99999999999997, response: 40, householdSize: 6, rebateShare: 100}]) {
    const report = buildPolicyPriceSensitivity(input);
    const {summary, totals, ledger} = csvTables(report);
    for (const [index, {carbonPrice, isCurrent, scenario}] of report.rows.entries()) {
      assert.deepEqual(summary.rows[index], [carbonPrice, isCurrent,
        ...summaryKeys.map((key) => scenario[key])].map(String));
      assert.deepEqual(totals.rows[index], [carbonPrice, isCurrent,
        ...totalKeys.map((key) => scenario.totals[key])].map(String));
      for (const [householdIndex, household] of scenario.households.entries()) {
        assert.deepEqual(ledger.rows[index * 5 + householdIndex], [carbonPrice, isCurrent,
          ...householdKeys.map((key) => household[key])].map(String));
      }
    }
    assert.doesNotMatch(policySensitivityToCSV(report), /NaN|Infinity|undefined/);
  }
  const tiny = csvTables(buildPolicyPriceSensitivity({carbonPrice: Number.MIN_VALUE}));
  assert.equal(tiny.summary.rows.find((row) => row[1] === "true")[0], "5e-324");
  assert.equal(tiny.rows.find((row) => row[0] === "Current input carbon price (USD/tonne CO2e)")[1], "5e-324");
  const small = csvTables(buildPolicyPriceSensitivity({carbonPrice: 1e-300, response: 0}));
  const lowIncome = small.ledger.rows.find((row) => row[1] === "true" && row[2] === "q1");
  assert.ok(Number(lowIncome[10]) > 0);
  assert.match(lowIncome[10], /e-\d+/);
});

test("CSV escaping preserves comma-bearing metadata, quotation marks and CRLF rows", () => {
  const csv = policySensitivityToCSV(buildPolicyPriceSensitivity());
  assert.ok(csv.endsWith("\r\n"));
  assert.doesNotMatch(csv.replaceAll("\r\n", ""), /[\r\n]/);
  assert.match(csv, /Fixed price grid \(USD\/tonne CO2e\),"0, 25, 50, 100, 150, 200"\r\n/);
  assert.match(csv, /Current marker,"""Current input price"" is true only/);
  const rows = parseCSV(csv);
  for (const label of ["Scope", "Sensitivity", "Current marker", "Fixed price grid (USD/tonne CO2e)"]) {
    assert.equal(rows.find((row) => row[0] === label).length, 2);
  }
});

test("CSV ignores edited output records and rebuilds exclusively from validated original inputs", () => {
  const report = buildPolicyPriceSensitivity(WORKED_INPUT);
  const expected = policySensitivityToCSV(report);
  report.prices = [999];
  report.rows[0].isCurrent = true;
  report.rows[0].scenario.input.response = 0;
  report.rows[0].scenario.averageTax = "=1+1";
  report.rows[0].scenario.totals.tax = "edited";
  report.rows[0].scenario.households[0].label = '=HYPERLINK("bad")';
  report.rows[0].scenario.households[0].income = 1;
  report.labels = ["=1+1"];
  assert.equal(policySensitivityToCSV(report), expected);
  for (const key of ["rows", "prices", "results", "labels"]) {
    Object.defineProperty(report, key, {get() { throw new Error("untrusted output read"); }});
  }
  assert.equal(policySensitivityToCSV(report), expected);
  report.input = Object.freeze({...WORKED_INPUT, carbonPrice: 0.1, householdSize: 1});
  const rebuilt = csvTables(report);
  assert.equal(rebuilt.summary.rows.find((row) => row[1] === "true")[0], "0.1");
  assert.equal(report.input.householdSize, 1);
  assert.equal(report.input.carbonPrice, 0.1);
});

test("CSV rejects invalid inputs and honors partial-input defaults without trusting extra fields", () => {
  for (const report of [undefined, null, 1, "report", [], {}, {input: undefined},
    {input: null}, {input: []}, {input: "input"}, {input: false}]) {
    assert.throws(() => policySensitivityToCSV(report), TypeError);
  }
  for (const input of [{carbonPrice: "50"}, {response: undefined}, {rebateShare: NaN}, {householdSize: Infinity}]) {
    assert.throws(() => policySensitivityToCSV({input}), TypeError);
  }
  for (const input of [{carbonPrice: 201}, {carbonPrice: -Number.MIN_VALUE},
    {response: 40.1}, {rebateShare: 101}, {householdSize: 0}]) {
    assert.throws(() => policySensitivityToCSV({input}), RangeError);
  }
  assert.equal(policySensitivityToCSV({input: {}}), policySensitivityToCSV(buildPolicyPriceSensitivity()));
  assert.equal(policySensitivityToCSV({input: {response: 40}}),
    policySensitivityToCSV(buildPolicyPriceSensitivity({response: 40})));
  assert.equal(policySensitivityToCSV({input: {...WORKED_INPUT, label: "=1+1"}}),
    policySensitivityToCSV(buildPolicyPriceSensitivity(WORKED_INPUT)));
});
