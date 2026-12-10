import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS } from "../dist/business.js";
import { APP_VERSION } from "../dist/version.js";
import {
  FIXED_CARBON_PRICES,
  buildCarbonPriceSensitivity,
  sensitivityToCSV,
} from "../dist/sensitivity.js";

const INPUT = Object.freeze({
  revenue: 1000, operatingCost: 100, annualTonnes: 10, carbonPrice: 50,
  reductionPercent: 20, investment: 100, annualSavings: 10,
  horizonYears: 2, discountRate: 100,
});

// Two tonnes avoided; annual benefit = 10 + 2p. At 100% over two
// years, benefits have PV = benefit/2 + benefit/4; subtract 100 once.
const WORKED = [
  [0, 10, 7.5, -92.5, -80, 0, 0, 0, 900, 910],
  [25, 60, 45, -55, 20, 250, 200, 50, 650, 710],
  [50, 110, 82.5, -17.5, 120, 500, 400, 100, 400, 510],
  [100, 210, 157.5, 57.5, 320, 1000, 800, 200, -100, 110],
  [150, 310, 232.5, 132.5, 520, 1500, 1200, 300, -600, -290],
  [200, 410, 307.5, 207.5, 720, 2000, 1600, 400, -1100, -690],
];

// Parse quoted cells independently so metadata commas and escaped quotes are
// checked as CSV syntax rather than mistaken for additional columns.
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
      assert.equal(cell, "", "quoted cell must start with a quote");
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
      assert.notEqual(character, "\n", "unquoted newline must use CRLF");
      cell += character;
    }
  }
  assert.equal(quoted, false);
  assert.equal(cell, "");
  assert.deepEqual(row, []);
  return rows;
}

function csvTables(report) {
  const rows = parseCSV(sensitivityToCSV(report));
  const summary = rows.findIndex((row) => row[0] === "Trial summaries") + 1;
  const ledger = rows.findIndex((row) => row[0] === "Annual ledgers for every independent trial; year zero included") + 1;
  return {
    rows,
    summaryHeader: rows[summary],
    summaries: rows.slice(summary + 1, ledger - 2),
    ledgerHeader: rows[ledger],
    ledgers: rows.slice(ledger + 1),
  };
}

test("fixed grid is frozen and default normalization returns independent arrays and inputs", () => {
  assert.deepEqual(FIXED_CARBON_PRICES, [0, 25, 50, 100, 150, 200]);
  assert.ok(Object.isFrozen(FIXED_CARBON_PRICES));
  assert.throws(() => FIXED_CARBON_PRICES.push(300), TypeError);
  const report = buildCarbonPriceSensitivity();
  assert.deepEqual(Object.keys(report), ["input", "prices", "rows", "breakEven"]);
  assert.deepEqual(report.input, BUSINESS_DEFAULTS);
  assert.notEqual(report.input, BUSINESS_DEFAULTS);
  assert.notEqual(report.prices, FIXED_CARBON_PRICES);
  assert.deepEqual(report.prices, [0, 25, 50, 100, 150, 200]);
  assert.deepEqual(report.rows.filter((row) => row.isCurrent).map((row) => row.carbonPrice), [50]);
  for (const row of report.rows) {
    assert.deepEqual(Object.keys(row), ["carbonPrice", "isCurrent", "scenario"]);
    assert.equal(row.scenario.cashFlows.length, 6);
  }
});

test("all fixed prices match the independently worked annual and discounted results", () => {
  const report = buildCarbonPriceSensitivity(INPUT);
  for (const [index, [price, benefit, pv, npv, total, baseline, future, avoided, before, after]] of WORKED.entries()) {
    const row = report.rows[index];
    assert.equal(row.carbonPrice, price);
    assert.equal(row.isCurrent, price === 50);
    assert.equal(row.scenario.input.carbonPrice, price);
    assert.equal(row.scenario.avoidedTonnes, 2);
    assert.equal(row.scenario.remainingTonnes, 8);
    assert.equal(row.scenario.baselineCarbonCost, baseline);
    assert.equal(row.scenario.futureCarbonCost, future);
    assert.equal(row.scenario.avoidedCarbonCost, avoided);
    assert.equal(row.scenario.baselineProfit, before);
    assert.equal(row.scenario.futureProfit, after);
    assert.equal(row.scenario.annualBenefit, benefit);
    assert.equal(row.scenario.paybackYears, 100 / benefit);
    assert.equal(row.scenario.yearOneNetBenefit, benefit - 100);
    assert.equal(row.scenario.presentValueBenefits, pv);
    assert.equal(row.scenario.netPresentValue, npv);
    assert.equal(row.scenario.undiscountedNetBenefit, total);
  }
  assert.deepEqual(report.rows[1].scenario.cashFlows, [
    {year: 0, cashFlow: -100, discountFactor: 1, presentValue: -100,
      cumulativeCashFlow: -100, cumulativePresentValue: -100},
    {year: 1, cashFlow: 60, discountFactor: 0.5, presentValue: 30,
      cumulativeCashFlow: -40, cumulativePresentValue: -70},
    {year: 2, cashFlow: 60, discountFactor: 0.25, presentValue: 15,
      cumulativeCashFlow: 20, cumulativePresentValue: -55},
  ]);
});

test("off-grid current price 60.25 is retained with its independently calculated result", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, carbonPrice: 60.25});
  assert.deepEqual(report.prices, [0, 25, 50, 60.25, 100, 150, 200]);
  const current = report.rows.filter((row) => row.isCurrent);
  assert.equal(current.length, 1);
  assert.equal(current[0].carbonPrice, 60.25);
  const scenario = current[0].scenario;
  assert.equal(scenario.annualBenefit, 130.5);
  assert.equal(scenario.baselineProfit, 297.5);
  assert.equal(scenario.futureProfit, 428);
  assert.equal(scenario.presentValueBenefits, 97.875);
  assert.equal(scenario.netPresentValue, -2.125);
  assert.equal(scenario.undiscountedNetBenefit, 161);
  assert.deepEqual(scenario.cashFlows.map((row) => row.presentValue), [-100, 65.25, 32.625]);
});

test("exact equality deduplicates grid values while tiny and adjacent custom prices stay distinct", () => {
  for (const carbonPrice of [0, -0, 25, 50, 100, 150, 200,
    Number.MIN_VALUE, 1e-300, 0.1, 24.999999999999996,
    25.000000000000004, 199.99999999999997]) {
    const report = buildCarbonPriceSensitivity({...INPUT, carbonPrice});
    const onGrid = [0, 25, 50, 100, 150, 200].includes(carbonPrice);
    assert.equal(report.prices.length, onGrid ? 6 : 7);
    assert.equal(report.rows.length, report.prices.length);
    assert.equal(report.rows.filter((row) => row.isCurrent).length, 1);
    assert.ok(report.rows.find((row) => row.isCurrent).carbonPrice === carbonPrice);
    assert.ok(Object.is(report.input.carbonPrice, carbonPrice));
    for (let index = 1; index < report.prices.length; index++) {
      assert.ok(report.prices[index - 1] < report.prices[index]);
    }
  }
});

test("all eight other assumptions stay fixed and result mutations do not escape their own copies", () => {
  const defaultsBefore = {...BUSINESS_DEFAULTS};
  const input = Object.freeze({...INPUT, carbonPrice: 60.25});
  const report = buildCarbonPriceSensitivity(input);
  for (const row of report.rows) {
    for (const key of Object.keys(input).filter((key) => key !== "carbonPrice")) {
      assert.equal(row.scenario.input[key], input[key]);
    }
    assert.notEqual(row.scenario.input, input);
    assert.notEqual(row.scenario.input, report.input);
  }
  report.input.revenue = 0;
  report.prices.push(201);
  report.rows[0].scenario.input.operatingCost = 0;
  report.rows[0].scenario.cashFlows[0].cashFlow = 999;
  assert.equal(report.rows[1].scenario.input.operatingCost, 100);
  assert.equal(report.rows[1].scenario.cashFlows[0].cashFlow, -100);
  assert.equal(input.revenue, 1000);
  assert.equal(input.operatingCost, 100);
  assert.deepEqual(BUSINESS_DEFAULTS, defaultsBefore);
  assert.deepEqual(buildCarbonPriceSensitivity(input).prices, [0, 25, 50, 60.25, 100, 150, 200]);
  assert.deepEqual(buildCarbonPriceSensitivity({revenue: 123}).input,
    {...BUSINESS_DEFAULTS, revenue: 123});
});

test("zero avoided emissions leaves benefits fixed while same-price charges remain visible", () => {
  for (const overrides of [{reductionPercent: 0}, {annualTonnes: 0}]) {
    const report = buildCarbonPriceSensitivity({...INPUT, ...overrides});
    for (const row of report.rows) {
      assert.equal(row.scenario.avoidedTonnes, 0);
      assert.equal(row.scenario.avoidedCarbonCost, 0);
      assert.equal(row.scenario.baselineCarbonCost, row.scenario.futureCarbonCost);
      assert.equal(row.scenario.annualBenefit, 10);
      assert.equal(row.scenario.netPresentValue, -92.5);
    }
  }
});

test("zero benefit and zero investment retain exact zeros and the existing payback meanings", () => {
  for (const investment of [0, 100]) {
    for (const row of buildCarbonPriceSensitivity({...INPUT, investment,
      annualTonnes: 0, annualSavings: 0}).rows) {
      assert.equal(row.scenario.annualBenefit, 0);
      assert.equal(row.scenario.paybackYears, null);
      assert.equal(row.scenario.presentValueBenefits, 0);
      assert.equal(row.scenario.netPresentValue, investment === 0 ? 0 : -100);
      assert.equal(row.scenario.undiscountedNetBenefit, investment === 0 ? 0 : -100);
      for (const ledger of row.scenario.cashFlows.slice(1)) assert.equal(ledger.presentValue, 0);
    }
  }
  for (const row of buildCarbonPriceSensitivity({...INPUT, investment: 0,
    annualTonnes: 0}).rows) {
    assert.equal(row.scenario.paybackYears, 0);
    assert.equal(row.scenario.netPresentValue, 7.5);
    assert.equal(row.scenario.cashFlows[0].cashFlow, 0);
  }
});

test("positive discounted underflow stays null without erasing the undiscounted ledger", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, annualTonnes: 0,
    annualSavings: Number.MIN_VALUE, investment: 0, horizonYears: 3});
  for (const {scenario} of report.rows) {
    assert.equal(scenario.annualBenefit, Number.MIN_VALUE);
    assert.equal(scenario.paybackYears, 0);
    assert.equal(scenario.presentValueBenefits, null);
    assert.equal(scenario.netPresentValue, null);
    assert.equal(scenario.undiscountedNetBenefit, 1.5e-323);
    assert.deepEqual(scenario.cashFlows.map((row) => row.presentValue), [0, null, null, null]);
    assert.deepEqual(scenario.cashFlows.map((row) => row.cumulativeCashFlow), [0, 5e-324, 1e-323, 1.5e-323]);
  }
  const gradual = buildCarbonPriceSensitivity({...INPUT, annualTonnes: 0,
    annualSavings: 2e-323, investment: 0, horizonYears: 4});
  for (const {scenario} of gradual.rows) {
    assert.deepEqual(scenario.cashFlows.map((row) => row.presentValue), [0, 1e-323, 5e-324, null, null]);
    assert.deepEqual(scenario.cashFlows.map((row) => row.cumulativePresentValue), [0, 1e-323, 1.5e-323, null, null]);
  }
});

test("payback overflow and underflow remain null rather than becoming a finite zero", () => {
  for (const overrides of [
    {investment: 1e12, annualSavings: Number.MIN_VALUE},
    {investment: Number.MIN_VALUE, annualSavings: 1e12},
  ]) {
    for (const {scenario} of buildCarbonPriceSensitivity({...INPUT, annualTonnes: 0,
      ...overrides}).rows) {
      assert.ok(scenario.annualBenefit > 0);
      assert.equal(scenario.paybackYears, null);
    }
  }
});

test("small negative NPV survives the sweep at an almost zero real discount rate", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, annualTonnes: 0,
    annualSavings: 100, investment: 100, horizonYears: 1, discountRate: 1e-16});
  for (const {scenario} of report.rows) {
    assert.equal(scenario.presentValueBenefits, 100);
    assert.equal(scenario.netPresentValue, -1e-16);
    assert.equal(scenario.undiscountedNetBenefit, 0);
    assert.equal(scenario.cashFlows[1].cumulativePresentValue, -1e-16);
  }
});

test("maximum bounds retain finite summaries and all thirty year-end rows", () => {
  const report = buildCarbonPriceSensitivity({revenue: 1e12, operatingCost: 1e12,
    annualTonnes: 1e9, carbonPrice: 200, reductionPercent: 100,
    investment: 1e12, annualSavings: 1e12, horizonYears: 30, discountRate: 0});
  const current = report.rows.find((row) => row.isCurrent).scenario;
  assert.equal(current.remainingTonnes, 0);
  assert.equal(current.avoidedTonnes, 1e9);
  assert.equal(current.annualBenefit, 1.2e12);
  assert.equal(current.presentValueBenefits, 36e12);
  assert.equal(current.netPresentValue, 35e12);
  for (const {scenario} of report.rows) {
    assert.equal(scenario.cashFlows.length, 31);
    assert.deepEqual(scenario.cashFlows.map((row) => row.year), Array.from({length: 31}, (_, year) => year));
    for (const ledger of scenario.cashFlows) {
      assert.ok(Object.values(ledger).every((value) => value === null || Number.isFinite(value)));
    }
  }
});

test("sensitivity delegates strict type, range and integral-horizon validation", () => {
  for (const input of [null, [], "business", 1, false]) {
    assert.throws(() => buildCarbonPriceSensitivity(input), TypeError);
  }
  for (const key of Object.keys(INPUT)) {
    for (const value of ["50", null, undefined, false, true, NaN, Infinity, -Infinity]) {
      assert.throws(() => buildCarbonPriceSensitivity({[key]: value}), TypeError);
    }
  }
  for (const [key, upper] of [["revenue", 1e12], ["operatingCost", 1e12],
    ["annualTonnes", 1e9], ["carbonPrice", 200], ["reductionPercent", 100],
    ["investment", 1e12], ["annualSavings", 1e12], ["discountRate", 100]]) {
    assert.throws(() => buildCarbonPriceSensitivity({[key]: key === "annualSavings" ? -1e12 - 1 : -Number.MIN_VALUE}), RangeError);
    assert.throws(() => buildCarbonPriceSensitivity({[key]: upper + 1}), RangeError);
  }
  for (const horizonYears of [0, -1, 1.5, 30.1, 31]) {
    assert.throws(() => buildCarbonPriceSensitivity({horizonYears}), RangeError);
  }
});

test("CSV states scope, all nine original inputs, grid selection and current-marker meaning", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, carbonPrice: 60.25});
  const {rows} = csvTables(report);
  const value = (label) => rows.find((row) => row[0] === label)?.[1];
  assert.equal(value("App version"), APP_VERSION);
  assert.match(value("Scope"), /Hypothetical.*not a forecast/);
  assert.match(value("Timing"), /year zero.*each year end/);
  assert.match(value("Currency"), /constant USD.*no calendar-year calibration/);
  assert.match(value("Discounting"), /annual real rate.*no recommended rate/);
  assert.match(value("Exclusions"), /No inflation; salvage value; replacement costs; financing or income taxes/);
  assert.match(value("Sensitivity"), /only carbon price varies.*other eight inputs.*not a time path or probability distribution/);
  assert.equal(value("Fixed price grid (USD/tonne CO2e)"), "0, 25, 50, 100, 150, 200");
  assert.match(value("Trial selection"), /exact normalized current input.*exact numeric equality.*sorted numerically.*no rounding/);
  assert.match(value("Current marker"), /^"Current input price" is true only/);
  for (const [label, expected] of [
    ["Annual revenue (USD/year)", "1000"],
    ["Annual operating cost before carbon charge (USD/year)", "100"],
    ["Baseline emissions (tonnes CO2e/year)", "10"],
    ["Current input carbon price (USD/tonne CO2e)", "60.25"],
    ["Assumed emissions reduction (percent)", "20"],
    ["Upfront investment (USD)", "100"],
    ["Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)", "10"],
    ["Analysis period (years)", "2"],
    ["Annual real discount rate (percent)", "100"],
  ]) assert.equal(value(label), expected);
});

test("CSV has every trial summary and its full independently worked annual ledger", () => {
  const {summaryHeader, summaries, ledgerHeader, ledgers} = csvTables(buildCarbonPriceSensitivity(INPUT));
  assert.equal(summaries.length, 6);
  assert.equal(summaryHeader.length, 17);
  assert.deepEqual(ledgerHeader, ["Carbon price (USD/tonne CO2e)", "Current input price",
    "Year", "Cash flow (USD)", "Discount factor", "Present value (USD at year zero)",
    "Cumulative cash flow (USD)", "Cumulative present value (USD at year zero)"]);
  assert.equal(ledgers.length, 18);
  for (const [index, [price, benefit, pv, npv, total, baseline, future, avoided, before, after]] of WORKED.entries()) {
    const current = price === 50;
    const row = summaries[index];
    assert.equal(row.length, summaryHeader.length);
    assert.deepEqual(row, [price, current, baseline, 8, 2, future, avoided, before, after,
      benefit, 100 / benefit, benefit - 100, before / 10, after / 10, pv, npv, total].map(String));
    assert.deepEqual(ledgers.slice(index * 3, index * 3 + 3), [
      [price, current, 0, -100, 1, -100, -100, -100],
      [price, current, 1, benefit, 0.5, benefit / 2, benefit - 100, benefit / 2 - 100],
      [price, current, 2, benefit, 0.25, benefit / 4, total, npv],
    ].map((values) => values.map(String)));
  }
});

test("CSV preserves exact custom-price, tiny input and negative NPV tokens without display rounding", () => {
  const custom = csvTables(buildCarbonPriceSensitivity({...INPUT, carbonPrice: 60.25}));
  assert.equal(custom.summaries.length, 7);
  assert.equal(custom.ledgers.length, 21);
  const current = custom.summaries.find((row) => row[1] === "true");
  assert.equal(current[0], "60.25");
  assert.equal(current[custom.summaryHeader.indexOf("Annual net cash effect (USD/year)")], "130.5");
  assert.equal(current[custom.summaryHeader.indexOf("Net present value over selected period (USD at year zero)")], "-2.125");
  const tiny = csvTables(buildCarbonPriceSensitivity({...INPUT, annualTonnes: 0,
    carbonPrice: Number.MIN_VALUE, annualSavings: 100, investment: 100,
    horizonYears: 1, discountRate: 1e-16}));
  assert.equal(tiny.summaries.find((row) => row[1] === "true")[0], "5e-324");
  assert.equal(tiny.rows.find((row) => row[0] === "Annual real discount rate (percent)")[1], "1e-16");
  assert.ok(tiny.summaries.every((row) => row[tiny.summaryHeader.indexOf("Net present value over selected period (USD at year zero)")] === "-1e-16"));
});

test("CSV keeps null distinct from exact zero and tiny undiscounted cash flows", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, revenue: 0, annualTonnes: 0,
    annualSavings: Number.MIN_VALUE, investment: 0, horizonYears: 3});
  const {summaryHeader, summaries, ledgers} = csvTables(report);
  const at = (label) => summaryHeader.indexOf(label);
  for (const row of summaries) {
    assert.equal(row[at("Simple payback (years)")], "0");
    assert.equal(row[at("Baseline operating cash margin (percent)")], "Not defined");
    assert.equal(row[at("Present value of year-end net cash flows (USD at year zero)")], "Not defined");
    assert.equal(row[at("Net present value over selected period (USD at year zero)")], "Not defined");
    assert.equal(row[at("Undiscounted net cash flow over selected period (USD)")], "1.5e-323");
  }
  assert.equal(ledgers.length, 24);
  assert.deepEqual(ledgers[0], ["0", "false", "0", "0", "1", "0", "0", "0"]);
  assert.deepEqual(ledgers[1], ["0", "false", "1", "5e-324", "0.5", "Not defined", "5e-324", "Not defined"]);
  assert.doesNotMatch(sensitivityToCSV(report), /NaN|Infinity/);
});

test("CSV quoting and CRLF preserve comma-bearing metadata and embedded double quotes", () => {
  const csv = sensitivityToCSV(buildCarbonPriceSensitivity(INPUT));
  assert.ok(csv.endsWith("\r\n"));
  assert.doesNotMatch(csv.replaceAll("\r\n", ""), /[\r\n]/);
  assert.match(csv, /Fixed price grid \(USD\/tonne CO2e\),"0, 25, 50, 100, 150, 200"\r\n/);
  assert.match(csv, /Current marker,"""Current input price"" is true only/);
  const rows = parseCSV(csv);
  assert.equal(rows.find((row) => row[0] === "Scope").length, 2);
  assert.equal(rows.find((row) => row[0] === "Current marker").length, 2);
});

test("CSV rebuilds edited rows, prices and labels without reading or trusting them", () => {
  const report = buildCarbonPriceSensitivity(INPUT);
  const expected = sensitivityToCSV(report);
  report.rows[0].scenario.input.revenue = 999;
  report.rows[0].scenario.annualBenefit = "=HYPERLINK()";
  report.rows[0].scenario.cashFlows[0].cashFlow = "edited";
  report.rows[0].isCurrent = true;
  report.prices = [999];
  report.labels = ["=1+1"];
  assert.equal(sensitivityToCSV(report), expected);
  for (const key of ["rows", "prices", "labels", "breakEven"]) {
    Object.defineProperty(report, key, {get() { throw new Error("Untrusted output read"); }});
  }
  assert.equal(sensitivityToCSV(report), expected);
  report.input = Object.freeze({...INPUT, carbonPrice: 60.25});
  assert.equal(csvTables(report).summaries.filter((row) => row[1] === "true")[0][0], "60.25");
  assert.deepEqual(report.input, {...INPUT, carbonPrice: 60.25});
});

test("CSV rejects missing or invalid inputs and retains the existing partial-input defaults", () => {
  for (const report of [undefined, null, 1, "report", [], {}, {input: undefined},
    {input: null}, {input: []}, {input: "input"}, {input: false}]) {
    assert.throws(() => sensitivityToCSV(report), TypeError);
  }
  for (const input of [{carbonPrice: "50"}, {annualSavings: NaN}, {discountRate: Infinity}]) {
    assert.throws(() => sensitivityToCSV({input}), TypeError);
  }
  for (const input of [{carbonPrice: 201}, {carbonPrice: -Number.MIN_VALUE},
    {horizonYears: 1.5}, {discountRate: 101}]) {
    assert.throws(() => sensitivityToCSV({input}), RangeError);
  }
  assert.equal(sensitivityToCSV({input: {}}), sensitivityToCSV(buildCarbonPriceSensitivity()));
  assert.equal(sensitivityToCSV({input: {revenue: 123}}),
    sensitivityToCSV(buildCarbonPriceSensitivity({revenue: 123})));
});

test("largest off-grid export contains all seven complete thirty-year ledgers", () => {
  const report = buildCarbonPriceSensitivity({...INPUT, carbonPrice: 60.25, horizonYears: 30});
  const {summaries, ledgers} = csvTables(report);
  assert.equal(summaries.length, 7);
  assert.equal(ledgers.length, 217);
  for (const price of [0, 25, 50, 60.25, 100, 150, 200]) {
    const trial = ledgers.filter((row) => row[0] === String(price));
    assert.deepEqual(trial.map((row) => row[2]), Array.from({length: 31}, (_, year) => String(year)));
    assert.ok(trial.every((row) => row[1] === String(price === 60.25)));
  }
});

test("break-even CSV retains independent zero-rate boundary evidence and unchanged trial ledgers", () => {
  // Two years * five avoided tonnes * p - $100 = 10p - 100.
  const report = buildCarbonPriceSensitivity({...INPUT, annualSavings: 0,
    reductionPercent: 50, discountRate: 0});
  assert.equal(report.breakEven.status, "threshold");
  assert.equal(report.breakEven.threshold.carbonPrice, 10);
  const {rows, summaries, ledgers} = csvTables(report);
  assert.deepEqual(rows.find((row) => row[0] === "Break-even status"), ["Break-even status", "threshold"]);
  assert.deepEqual(rows.find((row) => row[0] === "Nonnegative break-even estimate"),
    ["Nonnegative break-even estimate", "10", "50", "0"]);
  const lower = rows.find((row) => row[0] === "Below break-even bracket");
  assert.equal(Number(lower[1]), 9.999999999999998);
  assert.ok(Number(lower[3]) < 0);
  assert.deepEqual(rows.find((row) => row[0] === "Search lower endpoint"),
    ["Search lower endpoint", "0", "0", "-100"]);
  assert.deepEqual(rows.find((row) => row[0] === "Search upper endpoint"),
    ["Search upper endpoint", "200", "1000", "1900"]);
  assert.equal(summaries.length, 6);
  assert.equal(ledgers.length, 18, "The threshold is evidence, not an extra grid trial");
  assert.match(rows.find((row) => row[0] === "Break-even interpretation")[1], /No extrapolation/);
  const expected = sensitivityToCSV(report);
  report.breakEven.threshold.carbonPrice = 199;
  report.breakEven.status = "edited";
  assert.equal(sensitivityToCSV(report), expected, "Recompute all evidence when exporting");
});

test("break-even CSV distinguishes covered, no-response, out-of-range and undefined results", () => {
  const examples = [
    [{}, "already_nonnegative", "nonnegative_at_zero"],
    [{annualTonnes: 0, annualSavings: 0, investment: 100}, "no_response", "zero_modeled_avoided_emissions"],
    [{...INPUT, investment: 1000}, "not_reached", "negative_at_upper_bound"],
    [{...INPUT, annualSavings: Number.MIN_VALUE, investment: 0}, "undefined", "undefined_at_lower_bound"],
  ];
  for (const [input, status, reason] of examples) {
    const {rows} = csvTables(buildCarbonPriceSensitivity(input));
    assert.equal(rows.find((row) => row[0] === "Break-even status")[1], status);
    assert.equal(rows.find((row) => row[0] === "Break-even reason")[1], reason);
    assert.equal(rows.some((row) => row[0] === "Below break-even bracket"), false);
    if (status === "already_nonnegative") {
      assert.equal(rows.find((row) => row[0] === "Zero-price evidence (already nonnegative)")[1], "0");
      assert.equal(rows.some((row) => row[0] === "Nonnegative break-even estimate"), false);
    } else assert.equal(rows.some((row) => row[0] === "Nonnegative break-even estimate"), false);
    if (status === "undefined") {
      assert.equal(rows.find((row) => row[0] === "Undefined calculation")[3], "Not defined");
    }
    assert.doesNotMatch(sensitivityToCSV({input}), /NaN|Infinity|undefined,/);
  }
});

test("price sensitivity carries added operating costs through negative, zero and positive net effects", () => {
  const report = buildCarbonPriceSensitivity({ ...INPUT, annualSavings: -60, carbonPrice: 30 });
  // Two tonnes avoided; net effect=-60+2p. Two-year PV factor=3/4.
  const expected = [
    [0, -60, -45, -145, -220],
    [25, -10, -7.5, -107.5, -120],
    [30, 0, 0, -100, -100],
    [50, 40, 30, -70, -20],
    [100, 140, 105, 5, 180],
    [150, 240, 180, 80, 380],
    [200, 340, 255, 155, 580],
  ];
  for (const [index, [price, annual, pv, npv, total]] of expected.entries()) {
    const trial = report.rows[index];
    assert.equal(trial.carbonPrice, price);
    assert.equal(trial.isCurrent, price === 30);
    assert.equal(trial.scenario.input.annualSavings, -60);
    assert.equal(trial.scenario.annualBenefit, annual);
    assert.equal(trial.scenario.presentValueBenefits, pv);
    assert.equal(trial.scenario.netPresentValue, npv);
    assert.equal(trial.scenario.undiscountedNetBenefit, total);
    assert.equal(trial.scenario.paybackYears, annual > 0 ? 100 / annual : null);
  }
  const tables = csvTables(report);
  assert.equal(tables.rows.find(row => row[0] === "Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)")[1], "-60");
  assert.match(tables.rows.find(row => row[0] === "Operating change sign")[1], /negative means added recurring operating costs/);
  const annualIndex = tables.summaryHeader.indexOf("Annual net cash effect (USD/year)");
  const npvIndex = tables.summaryHeader.indexOf("Net present value over selected period (USD at year zero)");
  assert.deepEqual(tables.summaries.map(row => [Number(row[0]), Number(row[annualIndex]), Number(row[npvIndex])]),
    expected.map(([price, annual, , npv]) => [price, annual, npv]));
  assert.equal(tables.ledgers.length, 21);
  assert.deepEqual(tables.ledgers[1], ["0", "false", "1", "-60", "0.5", "-30", "-160", "-130"]);
});

test("negative discounted underflow remains undefined in every trial and CSV ledger", () => {
  const report = buildCarbonPriceSensitivity({ ...INPUT, annualTonnes: 0,
    annualSavings: -Number.MIN_VALUE, investment: 0, horizonYears: 3 });
  for (const { scenario } of report.rows) {
    assert.equal(scenario.paybackYears, null);
    assert.equal(scenario.annualBenefit, -Number.MIN_VALUE);
    assert.equal(scenario.presentValueBenefits, null);
    assert.equal(scenario.netPresentValue, null);
    assert.equal(scenario.undiscountedNetBenefit, -Number.MIN_VALUE * 3);
  }
  const tables = csvTables(report);
  const pvIndex = tables.summaryHeader.indexOf("Present value of year-end net cash flows (USD at year zero)");
  assert.ok(tables.summaries.every(row => row[pvIndex] === "Not defined"));
  assert.deepEqual(tables.ledgers[1], ["0", "false", "1", "-5e-324", "0.5", "Not defined", "-5e-324", "Not defined"]);
  assert.equal(report.breakEven.status, "undefined");
  assert.equal(report.breakEven.reason, "undefined_at_lower_bound");
});
