import test from "node:test";
import assert from "node:assert/strict";
import { APP_VERSION } from "../dist/version.js";
import { calculateScenario, DEFAULTS, HOUSEHOLDS } from "../dist/model.js";
import { buildRebateCoverage, rebateCoverageToCSV } from "../dist/rebate-coverage.js";

const shares = [37.5, 62.5, 87.5, 125, 187.5];
const statuses = ["reachable", "reachable", "reachable", "above_limit", "above_limit"];
const worked = Object.freeze({
  carbonPrice: 125, response: 40, householdSize: 5, rebateShare: 62.5,
});

test("defaults cover two groups and show what it would take to cover a third", () => {
  const report = buildRebateCoverage();
  assert.deepEqual(report.input, DEFAULTS);
  assert.equal(report.averageTax, 760);
  assert.equal(report.dividend, 570);
  assert.equal(report.publicFundsPerHousehold, 190);
  assert.equal(report.rows.filter((row) => row.net >= 0).length, 2);
  assert.deepEqual(report.rows.map((r) => r.requiredShare), shares);
  assert.deepEqual(report.rows.map((r) => r.status), statuses);
  assert.deepEqual(report.rows.map((r) => r.retainedAtThreshold), [475, 285, 95, null, null]);
  // The middle group pays USD 665. Raising its rebate by USD 95 would
  // remove its shortfall and lower the current retained USD 190 to USD 95.
  assert.equal(report.rows[2].tax, 665);
  assert.equal(report.rows[2].net, -95);
});

test("a doubled household size and a 50% emissions reduction cancel in the worked example", () => {
  const report = buildRebateCoverage(worked);
  // The original 80 tonnes across five households cost USD 10,000 in total.
  assert.equal(report.averageTax, 2000);
  assert.equal(report.dividend, 1250);
  assert.equal(report.publicFundsPerHousehold, 750);
  assert.deepEqual(report.rows.map((r) => r.baselineTonnes), [6, 10, 14, 20, 30]);
  assert.deepEqual(report.rows.map((r) => r.tax), [750, 1250, 1750, 2500, 3750]);
  assert.deepEqual(report.rows.map((r) => r.net), [500, 0, -500, -1250, -2500]);
  assert.deepEqual(report.rows.map((r) => r.retainedAtThreshold), [1250, 750, 250, null, null]);
  assert.equal(report.rows.reduce((total, row) => total + row.net, 0), -3750);
});

test("a reachable share brackets the sign change, even when the current rebate differs", () => {
  for (const input of [
    { carbonPrice: 0.3, response: 10, householdSize: 1.3, rebateShare: 0 },
    { carbonPrice: 200, response: 40, householdSize: 6, rebateShare: 100 },
    { carbonPrice: 1e-300, response: 0, householdSize: 1, rebateShare: 87.5 },
  ]) {
    const report = buildRebateCoverage(input);
    const current = calculateScenario(input);
    const at = (rebateShare) => calculateScenario({ ...input, rebateShare });
    assert.deepEqual(report.rows.map((r) => r.requiredShare), shares);
    assert.deepEqual(report.rows.map((r) => r.status), statuses);
    for (const [i, row] of report.rows.entries()) {
      assert.equal(row.tax, current.households[i].tax);
      assert.equal(row.net, current.households[i].net);
      if (i >= 3) {
        assert.ok(at(100).households[i].net < 0);
        assert.equal(row.retainedAtThreshold, null);
        continue;
      }
      const tie = at(row.requiredShare);
      assert.ok(at(row.requiredShare - 1e-9).households[i].net < 0);
      assert.equal(tie.households[i].net, 0);
      assert.ok(at(row.requiredShare + 1e-9).households[i].net > 0);
      assert.equal(row.retainedAtThreshold, tie.publicFundsPerHousehold);
      assert.ok(row.retainedAtThreshold > 0);
    }
  }
});

test("a zero price needs no rebate threshold even when the share is 100%", () => {
  for (const carbonPrice of [0, -0]) {
    const { rows } = buildRebateCoverage({ carbonPrice, rebateShare: 100 });
    assert.equal(rows.length, 5);
    for (const row of rows) {
      assert.equal(row.status, "no_charge");
      assert.equal(row.requiredShare, null);
      assert.equal(row.retainedAtThreshold, null);
      assert.ok(row.tax === 0 && row.net === 0);
    }
  }
});

test("subnormal average charges withhold monetary estimates, never the structural shares", () => {
  // With 16 tonnes per household, this price yields the smallest normal average.
  const price = 2 ** -1026;
  const boundary = buildRebateCoverage({ carbonPrice: price, response: 0 });
  assert.equal(boundary.averageTax, 2 ** -1022);
  assert.deepEqual(boundary.rows.map((r) => r.retainedAtThreshold),
    [10 * price, 6 * price, 2 * price, null, null]);
  for (const input of [
    { carbonPrice: price - Number.MIN_VALUE, response: 0 },
    { carbonPrice: Number.MIN_VALUE, householdSize: 1 },
  ]) {
    const report = buildRebateCoverage(input);
    assert.ok(report.averageTax > 0 && report.averageTax < 2 ** -1022);
    assert.deepEqual(report.rows.map((r) => r.requiredShare), shares);
    assert.deepEqual(report.rows.map((r) => r.status), statuses);
    assert.ok(report.rows.every((r) => r.retainedAtThreshold === null));
  }
});

test("reports own their snapshots and normalize only supported fields", () => {
  const original = structuredClone(HOUSEHOLDS);
  const input = Object.freeze({ response: 0, name: "Ignored" });
  const first = buildRebateCoverage(input);
  const next = buildRebateCoverage(input);
  assert.deepEqual(first.input, { ...DEFAULTS, response: 0 });
  assert.notEqual(first.input, next.input);
  assert.notEqual(first.rows, next.rows);
  first.rows[0].label = "edited";
  first.rows[0].baselineTonnes = 999;
  assert.equal(next.rows[0].label, "Lowest income");
  assert.equal(next.rows[0].baselineTonnes, 6);
  assert.deepEqual(HOUSEHOLDS, original);
});

test("the builder and exporter preserve strict scenario input validation", () => {
  for (const input of [null, [], "policy", { carbonPrice: "50" }, { response: NaN },
    { householdSize: Infinity }, { rebateShare: undefined }]) {
    assert.throws(() => buildRebateCoverage(input), TypeError);
    assert.throws(() => rebateCoverageToCSV({ input }), TypeError);
  }
  for (const input of [{ carbonPrice: -Number.MIN_VALUE }, { carbonPrice: 201 },
    { response: 41 }, { householdSize: 0.9 }, { rebateShare: 100.1 }]) {
    assert.throws(() => buildRebateCoverage(input), RangeError);
    assert.throws(() => rebateCoverageToCSV({ input }), RangeError);
  }
  for (const report of [null, undefined, {}, [], { input: undefined }]) {
    assert.throws(() => rebateCoverageToCSV(report), TypeError);
  }
});

function csvLines(input) {
  const csv = rebateCoverageToCSV(buildRebateCoverage(input));
  assert.ok(csv.endsWith("\r\n"));
  assert.doesNotMatch(csv.replaceAll("\r\n", ""), /[\r\n]/);
  assert.doesNotMatch(csv, /undefined|NaN|Infinity/);
  return csv.slice(0, -2).split("\r\n");
}

test("CSV gives the input, annual units and complete worked household rows", () => {
  const lines = csvLines(worked);
  assert.ok(lines.some((line) => /^Scope,.*synthetic.*equally weighted/i.test(line)));
  assert.ok(lines.some((line) => /^Period,.*one year.*illustrative USD/i.test(line)));
  assert.ok(lines.some((line) => /^Numerical limits,.*underflow/i.test(line)));
  for (const line of [
    `App version,${APP_VERSION}`,
    "Carbon price (USD/tonne CO2e),125",
    "Revenue returned to households (percent),62.5",
    "Assumed reduction at USD 100 per tonne CO2e (percent),40",
    "Household size (people),5",
    "Mean unscaled baseline emissions at 2.5 people (tonnes CO2e/year),16",
    "Average carbon charge (USD/household/year),2000",
    "Equal dividend (USD/household/year),1250",
    "Retained public funds (USD/household/year),750",
  ]) assert.ok(lines.includes(line), line);
  assert.deepEqual(lines.at(-6).split(","), [
    "Household ID", "Household group", "Unscaled baseline emissions at 2.5 people (tonnes CO2e/year)",
    "Current carbon charge (USD/household/year)", "Current net transfer (USD/household/year)",
    "Required rebate share (percent)", "Threshold status", "Retained funds at threshold (USD/household/year)",
    "Retained funds status",
  ]);
  assert.deepEqual(lines.slice(-5), [
    "q1,Lowest income,6,750,500,37.5,reachable,1250,available",
    "q2,Lower middle,10,1250,0,62.5,reachable,750,available",
    "q3,Middle income,14,1750,-500,87.5,reachable,250,available",
    "q4,Upper middle,20,2500,-1250,125,above_limit,,above_limit",
    "q5,Highest income,30,3750,-2500,187.5,above_limit,,above_limit",
  ]);
});

test("CSV separates no charge, unattainable shares and precision limits", () => {
  const zero = csvLines({ carbonPrice: 0 }).slice(-5);
  assert.ok(zero.every((line) => line.endsWith(",0,0,,no_charge,,no_charge")));
  const tiny = csvLines({ carbonPrice: Number.MIN_VALUE });
  assert.ok(tiny.includes("Carbon price (USD/tonne CO2e),5e-324"));
  assert.match(tiny.at(-5), /,37\.5,reachable,,precision_limit$/);
  assert.match(tiny.at(-1), /,187\.5,above_limit,,above_limit$/);
  for (const carbonPrice of [50, 1e-300]) {
    const rows = csvLines({ carbonPrice }).slice(-5);
    const current = calculateScenario({ carbonPrice });
    for (const [i, household] of current.households.entries()) {
      assert.deepEqual(rows[i].split(",").slice(3, 5), [String(household.tax), String(household.net)]);
    }
  }
});

test("CSV trusts only the validated input, including after report edits", () => {
  const report = buildRebateCoverage(worked);
  const expected = rebateCoverageToCSV(report);
  report.rows[0].label = "=1+1";
  report.rows[1].requiredShare = -1;
  report.averageTax = 999;
  assert.equal(rebateCoverageToCSV(report), expected);
  Object.defineProperty(report, "rows", { get() { throw new Error("Untrusted rows read"); } });
  report.input = { carbonPrice: 0 };
  assert.equal(rebateCoverageToCSV(report), rebateCoverageToCSV(buildRebateCoverage({ carbonPrice: 0 })));
});

test("CSV validates and exports the same input snapshot when a getter changes", () => {
  let reads = 0;
  const report = {
    get input() { return ++reads === 1 ? worked : undefined; },
  };
  assert.equal(rebateCoverageToCSV(report), rebateCoverageToCSV({ input: worked }));
  assert.equal(reads, 1);
});
