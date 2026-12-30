import test from "node:test";
import assert from "node:assert/strict";
import { APP_VERSION } from "../dist/version.js";
import { calculateScenario, DEFAULTS, HOUSEHOLDS } from "../dist/model.js";
import { buildRebateTargeting, rebateTargetingToCSV } from "../dist/rebate-targeting.js";

const MIN_NORMAL = 2 ** -1022;
const OFF_GRID = Object.freeze({
  carbonPrice: 63.123456789, rebateShare: 43.75, response: 17.5, householdSize: 3.25,
});
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

function close(actual, expected, scale = Math.abs(expected)) {
  assert.ok(Math.abs(actual - expected) <= 32 * Number.EPSILON * scale,
    `${actual} differs from ${expected} at scale ${scale}`);
}

function checkReference(report) {
  const scenario = calculateScenario(report.input);
  assert.equal(report.budget, scenario.totals.dividends);
  assert.equal(report.publicFunds, scenario.totals.publicFunds);
  assert.equal(report.totalTax, scenario.totals.tax);
  assert.equal(report.universalPayment, scenario.dividend);
  const reference = report.plans[4];
  assert.equal(reference.payment, scenario.dividend);
  assert.deepEqual(reference.rows, scenario.households.map((h) => ({
    id: h.id, label: h.label, income: h.income, tax: h.tax, eligible: true,
    universalNet: h.net, payment: h.dividend, net: h.net,
    netShareIncome: h.netShareIncome, change: 0,
  })));
}

test("the default budget pays 950 each to the three lowest incomes", () => {
  // 80 baseline tonnes × 95% × $50 = $3,800. Return 75% and retain $950.
  const report = buildRebateTargeting();
  assert.equal(report.status, "available");
  assert.deepEqual(report.input, DEFAULTS);
  assert.equal(report.totalTax, 3800);
  assert.equal(report.budget, 2850);
  assert.equal(report.publicFunds, 950);
  assert.equal(report.universalPayment, 570);
  assert.deepEqual(report.plans.map((plan) => plan.eligibleCount), [1, 2, 3, 4, 5]);
  assert.deepEqual(report.plans.map((plan) => plan.payment), [2850, 1425, 950, 712.5, 570]);
  const { rows } = report.plans[2];
  assert.deepEqual(rows.map((row) => row.payment), [950, 950, 950, 0, 0]);
  assert.deepEqual(rows.map((row) => row.net), [665, 475, 285, -950, -1425]);
  assert.deepEqual(rows.map((row) => row.change), [380, 380, 380, -570, -570]);
  close(rows[0].netShareIncome, 2.66);
  assert.equal(rows[2].universalNet, -95);
  checkReference(report);
});

test("every income cutoff preserves charges, public funds and total transfers", () => {
  for (const input of [
    OFF_GRID, { carbonPrice: 0.3 }, { carbonPrice: 1e-300 },
    { carbonPrice: 200, rebateShare: 100, response: 40, householdSize: 6 },
    { carbonPrice: 125, rebateShare: 62.5, response: 40, householdSize: 1 },
  ]) {
    const report = buildRebateTargeting(input);
    assert.equal(report.status, "available");
    checkReference(report);
    if (input.carbonPrice === 0.3) {
      // A round trip through total rebates would perturb the reference.
      assert.notEqual(report.budget / 5, report.universalPayment);
    }
    const original = calculateScenario(input).households;
    for (const { eligibleCount, payment, rows } of report.plans) {
      assert.deepEqual(rows.map((h) => h.income), [25000, 50000, 80000, 130000, 240000]);
      assert.equal(rows.filter((h) => h.eligible).length, eligibleCount);
      close(sum(rows, "payment"), report.budget);
      close(sum(rows, "payment") + report.publicFunds, report.totalTax);
      close(sum(rows, "net"), -report.publicFunds, report.totalTax);
      close(sum(rows, "change"), 0, report.budget);
      rows.forEach((row, index) => {
        assert.equal(row.tax, original[index].tax);
        assert.equal(row.universalNet, original[index].net);
        assert.equal(row.eligible, index < eligibleCount);
        assert.equal(row.payment, row.eligible ? payment : 0);
        close(row.net, row.payment - row.tax, report.totalTax);
        close(row.netShareIncome, 100 * row.net / row.income);
        close(row.change, row.net - row.universalNet, report.totalTax);
      });
    }
  }
});

test("zero price or no rebate produces genuine zero changes, even with tiny shares", () => {
  for (const input of [{ carbonPrice: 0 }, { carbonPrice: 0, rebateShare: Number.MIN_VALUE },
    { rebateShare: 0 }, { rebateShare: 0, carbonPrice: 1e-300 }]) {
    const report = buildRebateTargeting(input);
    assert.equal(report.status, "available");
    assert.equal(report.budget, 0);
    for (const plan of report.plans) {
      assert.equal(plan.payment, 0);
      for (const row of plan.rows) {
        assert.equal(row.change, 0);
        assert.ok(row.net === -row.tax);
      }
    }
  }
});

test("relative tie normalization keeps nearby gains, losses and tiny payment changes", () => {
  // At 30%, dividing $1,140 among four gives $285, equal to the first charge.
  const first = (rebateShare) => buildRebateTargeting({ rebateShare }).plans[3].rows[0];
  assert.equal(first(30).net, 0);
  assert.equal(first(30).netShareIncome, 0);
  assert.equal(first(30).change, 57);
  assert.ok(first(30 - 1e-10).net < 0);
  assert.ok(first(30 + 1e-10).net > 0);
  const tiny = first(1e-20);
  assert.equal(tiny.net, tiny.universalNet);
  close(tiny.change, 1.9e-20);
});

test("precision limits suppress only alternatives and retain the exact universal model", () => {
  for (const input of [
    { carbonPrice: Number.MIN_VALUE },                  // subnormal charges
    { rebateShare: Number.MIN_VALUE },                  // positive fraction vanished
    { rebateShare: 1e-306 },                           // subnormal rebate fraction
    { carbonPrice: 1e-200, rebateShare: 1e-200 },      // positive dividend vanished
    { carbonPrice: 1e-298, rebateShare: 99.99999999999999 }, // tiny public funds
    { carbonPrice: 1e-303 },                           // tiny net / income
    { carbonPrice: 0.125, response: 0, rebateShare: 100 * MIN_NORMAL }, // tiny change
  ]) {
    const report = buildRebateTargeting(input);
    assert.equal(report.status, "precision_limit");
    checkReference(report);
    for (const plan of report.plans.slice(0, -1)) {
      assert.equal(plan.payment, null);
      plan.rows.forEach((row, i) => {
        assert.equal(row.eligible, i < plan.eligibleCount);
        assert.equal(row.tax, report.plans[4].rows[i].tax);
        assert.equal(row.universalNet, report.plans[4].rows[i].net);
        assert.deepEqual([row.payment, row.net, row.netShareIncome, row.change],
          [null, null, null, null]);
      });
    }
  }
  const boundary = buildRebateTargeting({ carbonPrice: 0.25, response: 0, rebateShare: 100 * MIN_NORMAL });
  assert.equal(boundary.status, "available");
  assert.equal(boundary.plans[3].rows[0].change, MIN_NORMAL);
});

test("CSV records the assumptions, reference and 25 full-precision household outcomes", () => {
  for (const input of [OFF_GRID, { rebateShare: 0 }, { carbonPrice: Number.MIN_VALUE }]) {
    const report = buildRebateTargeting(input);
    const csv = rebateTargetingToCSV(report);
    assert.ok(csv.endsWith("\r\n"));
    assert.doesNotMatch(csv.replaceAll("\r\n", ""), /[\r\n]/);
    assert.doesNotMatch(csv, /undefined|NaN|Infinity/);
    const lines = csv.slice(0, -2).split("\r\n");
    for (const line of [
      `App version,${APP_VERSION}`,
      `Carbon price (USD/tonne CO2e),${report.input.carbonPrice}`,
      `Revenue returned to households (percent),${report.input.rebateShare}`,
      `Assumed reduction at USD 100 per tonne CO2e (percent),${report.input.response}`,
      `Household size (people),${report.input.householdSize}`,
      `Total carbon charges (USD/year),${report.totalTax}`,
      `Total rebate budget (USD/year),${report.budget}`,
      `Total retained public funds (USD/year),${report.publicFunds}`,
      `Comparison status,${report.status}`,
    ]) assert.ok(lines.includes(line));
    assert.match(csv, /Scope,"Five synthetic, equally weighted households/);
    assert.match(csv, /Numerical limits,.*rounding/);
    const start = lines.findIndex((line) => line.startsWith("Eligible groups (count),"));
    assert.equal(lines[start].split(",").length, 15);
    assert.equal(lines.length - start - 1, 25);
    const { households } = calculateScenario(input);
    let index = start + 1;
    for (const plan of report.plans) {
      plan.rows.forEach((row, i) => {
        const h = households[i];
        assert.deepEqual(lines[index++].split(","), [
          plan.eligibleCount, h.id, h.label, h.income, h.baselineTonnes, h.afterTonnes,
          h.tax, h.dividend, h.net, row.eligible, row.payment, row.net,
          row.netShareIncome, row.change, report.status,
        ].map((v) => v === null ? "" : String(v)));
      });
    }
  }
});

test("the CSV exporter ignores edited plans, labels and unrecognized inputs", () => {
  const report = buildRebateTargeting(OFF_GRID);
  const csv = rebateTargetingToCSV(report);
  report.input.source = "=1+2";
  report.plans[0].rows[0].label = "=1+2";
  report.plans[0].rows[0].payment = 123;
  report.plans.pop();
  report.status = "fake";
  report.publicFunds = 0;
  assert.equal(rebateTargetingToCSV(report), csv);
  assert.equal(HOUSEHOLDS[0].label, "Lowest income");
  report.input.carbonPrice = 0;
  assert.equal(rebateTargetingToCSV(report), rebateTargetingToCSV({ input: { ...OFF_GRID, carbonPrice: 0 } }));
});

test("both entry points reject malformed or out-of-range inputs", () => {
  for (const input of [null, [], "policy", { rebateShare: undefined }, { carbonPrice: "=1+1" },
    { householdSize: Infinity }, { response: NaN }]) {
    assert.throws(() => buildRebateTargeting(input), TypeError);
    assert.throws(() => rebateTargetingToCSV({ input }), TypeError);
  }
  for (const input of [{ rebateShare: 101 }, { carbonPrice: -1 }, { householdSize: 0 }, { response: 41 }]) {
    assert.throws(() => buildRebateTargeting(input), RangeError);
    assert.throws(() => rebateTargetingToCSV({ input }), RangeError);
  }
  for (const report of [undefined, null, [], {}, { input: undefined }, Object.create({ input: {} })]) {
    assert.throws(() => rebateTargetingToCSV(report), TypeError);
  }
});
