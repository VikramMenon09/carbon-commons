import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS, calculateBusiness, businessToCSV } from "../dist/business.js";

const business = (overrides = {}) => calculateBusiness({
  carbonPrice: 0, annualSavings: 60, investment: 100,
  horizonYears: 2, discountRate: 100, ...overrides,
});
const near = (actual, expected, tolerance = 8 * Number.EPSILON) => {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected),
    `${actual} should be close to ${expected}`);
};
const ledgerKeys = ["year", "cashFlow", "discountFactor", "presentValue",
  "cumulativeCashFlow", "cumulativePresentValue"];

test("default timing is five years with no discounting and complete annual ledger", () => {
  assert.equal(BUSINESS_DEFAULTS.horizonYears, 5);
  assert.equal(BUSINESS_DEFAULTS.discountRate, 0);
  const result = calculateBusiness();
  assert.equal(result.presentValueBenefits, 78750);
  assert.equal(result.netPresentValue, 28750);
  assert.equal(result.undiscountedNetBenefit, 28750);
  assert.deepEqual(result.cashFlows, [
    [-50000, -50000], [15750, -34250], [15750, -18500],
    [15750, -2750], [15750, 13000], [15750, 28750],
  ].map(([flow, cumulative], year) => ({year, cashFlow: flow,
    discountFactor: 1, presentValue: flow, cumulativeCashFlow: cumulative,
    cumulativePresentValue: cumulative})));
});

test("two year 100 percent case independently discounts sixty to thirty and fifteen", () => {
  const result = business();
  assert.equal(result.presentValueBenefits, 45);
  assert.equal(result.netPresentValue, -55);
  assert.equal(result.undiscountedNetBenefit, 20);
  assert.deepEqual(result.cashFlows, [
    {year: 0, cashFlow: -100, discountFactor: 1, presentValue: -100,
      cumulativeCashFlow: -100, cumulativePresentValue: -100},
    {year: 1, cashFlow: 60, discountFactor: 0.5, presentValue: 30,
      cumulativeCashFlow: -40, cumulativePresentValue: -70},
    {year: 2, cashFlow: 60, discountFactor: 0.25, presentValue: 15,
      cumulativeCashFlow: 20, cumulativePresentValue: -55},
  ]);
});

test("zero rate uses the same chosen period without discounting or double counting upfront cost", () => {
  const result = business({discountRate: 0});
  assert.equal(result.presentValueBenefits, 120);
  assert.equal(result.netPresentValue, 20);
  assert.equal(result.undiscountedNetBenefit, 20);
  assert.deepEqual(result.cashFlows.map((row) => row.cumulativePresentValue), [-100, -40, 20]);
  for (const horizonYears of [1, 7, 30]) {
    const fractional = business({horizonYears, annualSavings: 0.1, investment: 0.7, discountRate: 0});
    assert.equal(fractional.presentValueBenefits, 0.1 * horizonYears);
    for (const row of fractional.cashFlows.slice(1)) {
      assert.equal(row.cumulativeCashFlow, 0.1 * row.year - 0.7);
      assert.equal(row.cumulativePresentValue, row.cumulativeCashFlow);
    }
  }
});

test("ordinary nonbinary discounting agrees with independent rational cash flows", () => {
  // At 25% the two factors are 4/5 and 16/25: 100 * (4/5+16/25) = 144.
  const result = business({annualSavings: 100, investment: 150, discountRate: 25});
  near(result.cashFlows[1].presentValue, 80);
  near(result.cashFlows[2].presentValue, 64);
  near(result.presentValueBenefits, 144);
  near(result.netPresentValue, -6, 32 * Number.EPSILON);
  assert.equal(result.undiscountedNetBenefit, 50);
});

test("maximum horizon has thirty year-end benefits and a separately represented year zero", () => {
  const result = business({horizonYears: 30});
  assert.equal(result.cashFlows.length, 31);
  assert.deepEqual(result.cashFlows.map((row) => row.year), Array.from({length: 31}, (_, i) => i));
  // Geometric series at 100%: sixty * (1/2 + ... + 1/2^30).
  assert.equal(result.presentValueBenefits, 60 * (1 - 2 ** -30));
  near(result.netPresentValue, 60 * (1 - 2 ** -30) - 100);
  assert.equal(result.undiscountedNetBenefit, 1700);
  assert.equal(result.cashFlows.at(-1).discountFactor, 2 ** -30);
});

test("timing validation rejects fractional horizons and all invalid bounds without coercion", () => {
  for (const horizonYears of [0, -1, 31, 1.1, 2.5, 29.999999999]) {
    assert.throws(() => business({horizonYears}), RangeError);
  }
  for (const discountRate of [-Number.MIN_VALUE, -1, 100.00001, 101]) {
    assert.throws(() => business({discountRate}), RangeError);
  }
  for (const key of ["horizonYears", "discountRate"]) {
    for (const value of ["5", null, undefined, false, true, NaN, Infinity, -Infinity]) {
      assert.throws(() => business({[key]: value}), TypeError);
    }
  }
  for (const horizonYears of [1, 30]) {
    for (const discountRate of [0, Number.MIN_VALUE, 0.25, 100]) {
      assert.doesNotThrow(() => business({horizonYears, discountRate}));
    }
  }
});

test("changing timing leaves every annual operating result unchanged", () => {
  const keys = ["baselineCarbonCost", "remainingTonnes", "avoidedTonnes", "futureCarbonCost",
    "avoidedCarbonCost", "baselineProfit", "futureProfit", "annualBenefit", "paybackYears",
    "yearOneNetBenefit", "baselineMargin", "futureMargin"];
  const baseline = calculateBusiness();
  for (const horizonYears of [1, 15, 30]) {
    for (const discountRate of [0, 5, 100]) {
      const result = calculateBusiness({horizonYears, discountRate});
      assert.deepEqual(keys.map((key) => result[key]), keys.map((key) => baseline[key]));
    }
  }
});

test("no benefit remains zero even at a positive rate and includes only the upfront outflow", () => {
  for (const investment of [0, 100, 1e12]) {
    const result = business({annualSavings: 0, investment});
    assert.equal(result.presentValueBenefits, 0);
    assert.equal(result.netPresentValue, investment === 0 ? 0 : -investment);
    assert.equal(result.undiscountedNetBenefit, investment === 0 ? 0 : -investment);
    assert.equal(result.paybackYears, null);
    for (const row of result.cashFlows.slice(1)) assert.equal(row.presentValue, 0);
  }
  const noUpfront = business({investment: 0});
  assert.equal(noUpfront.netPresentValue, 45);
  assert.equal(noUpfront.cashFlows[0].presentValue, 0);
});

test("tiny positive discount rates retain genuine negative NPV near an undiscounted neutral case", () => {
  const result = business({annualSavings: 100, investment: 100, horizonYears: 1, discountRate: 1e-16});
  assert.equal(result.undiscountedNetBenefit, 0);
  assert.equal(result.presentValueBenefits, 100); // Rounded total cannot encode the loss.
  near(result.netPresentValue, -1e-16);
  assert.equal(result.cashFlows[1].cumulativePresentValue, result.netPresentValue);
  const three = business({annualSavings: 100, investment: 300, horizonYears: 3, discountRate: 1e-16});
  // First-order losses 1 + 2 + 3 times 10^-16; quadratic terms are below double precision.
  near(three.netPresentValue, -6e-16);
  assert.match(businessToCSV(result), /Net present value over selected period \(USD at year zero\),-1e-16\r\n/);
});

test("subnormal entered percentages retain representable money losses before division", () => {
  const result = business({annualSavings: 1e12, investment: 1e12,
    horizonYears: 1, discountRate: Number.MIN_VALUE});
  assert.equal(Number.MIN_VALUE / 100, 0);
  assert.equal(result.netPresentValue, -Number.MIN_VALUE * 1e10);
  assert.ok(result.netPresentValue < 0);
  assert.equal(result.cashFlows[1].discountFactor, 1);
});

test("an unrepresentable positive yearly PV makes only dependent discounted values undefined", () => {
  const result = business({annualSavings: Number.MIN_VALUE, investment: 0, horizonYears: 3});
  assert.equal(result.annualBenefit, Number.MIN_VALUE);
  assert.equal(result.presentValueBenefits, null);
  assert.equal(result.netPresentValue, null);
  assert.equal(result.undiscountedNetBenefit, Number.MIN_VALUE * 3);
  assert.equal(result.cashFlows[0].presentValue, 0);
  for (const row of result.cashFlows.slice(1)) {
    assert.equal(row.presentValue, null);
    assert.equal(row.cumulativePresentValue, null);
    assert.equal(row.cumulativeCashFlow, Number.MIN_VALUE * row.year);
    assert.ok(row.discountFactor > 0);
  }
  const gradual = business({annualSavings: Number.MIN_VALUE * 4, investment: 0, horizonYears: 4});
  assert.deepEqual(gradual.cashFlows.map((row) => row.presentValue), [0, Number.MIN_VALUE * 2, Number.MIN_VALUE, null, null]);
  assert.equal(gradual.cashFlows[2].cumulativePresentValue, Number.MIN_VALUE * 3);
  assert.equal(gradual.cashFlows[3].cumulativePresentValue, null);
});

test("boundary inputs produce finite ledger numbers or explicit null and respect discount order", () => {
  for (const annualSavings of [-1e12, -1, -1e-300, -Number.MIN_VALUE, 0, Number.MIN_VALUE, 1e-300, 1, 1e12]) {
    for (const investment of [0, Number.MIN_VALUE, 1e12]) {
      for (const discountRate of [0, Number.MIN_VALUE, 1e-16, 1e-6, 1, 100]) {
        const result = business({annualSavings, investment, discountRate, horizonYears: 30});
        for (const row of result.cashFlows) {
          for (const key of ledgerKeys) {
            assert.ok(row[key] === null || Number.isFinite(row[key]), `${key} must be finite or null`);
          }
          assert.ok(row.discountFactor > 0 && row.discountFactor <= 1);
          if (row.year > 0 && row.presentValue !== null) {
            assert.ok(Math.abs(row.presentValue) <= Math.abs(annualSavings));
            assert.equal(Math.sign(row.presentValue), Math.sign(annualSavings));
          }
        }
        assert.equal(result.netPresentValue, result.cashFlows.at(-1).cumulativePresentValue);
        assert.equal(result.undiscountedNetBenefit, result.cashFlows.at(-1).cumulativeCashFlow);
      }
    }
  }
  const maximum = calculateBusiness({annualSavings: 1e12, annualTonnes: 1e9,
    carbonPrice: 200, reductionPercent: 100, investment: 1e12, horizonYears: 30});
  assert.equal(maximum.presentValueBenefits, 36e12);
  assert.equal(maximum.netPresentValue, 35e12);
});

test("investment CSV contains all assumptions and every year at round-trip numeric precision", () => {
  for (const overrides of [{}, {discountRate: 0}, {discountRate: 7.125, horizonYears: 13},
    {annualSavings: Number.MIN_VALUE, investment: 0}, {discountRate: Number.MIN_VALUE}]) {
    const result = business(overrides);
    const rows = businessToCSV(result).trimEnd().split("\r\n").map((row) => row.split(","));
    const field = (label) => rows.find((row) => row[0] === label)?.[1];
    assert.equal(Number(field("Analysis period (years)")), result.input.horizonYears);
    assert.equal(Number(field("Annual real discount rate (percent)")), result.input.discountRate);
    assert.match(field("Timing"), /year zero; constant annual net cash flows at each year end/);
    assert.match(field("Currency"), /constant USD/);
    assert.match(field("Exclusions"), /No inflation; salvage value; replacement costs; financing or income taxes/);
    const header = rows.findIndex((row) => row[0] === "Year");
    assert.deepEqual(rows[header], ["Year", "Cash flow (USD)", "Discount factor", "Present value (USD at year zero)", "Cumulative cash flow (USD)", "Cumulative present value (USD at year zero)"]);
    const parsed = rows.slice(header + 1).map((row) => Object.fromEntries(
      row.map((value, index) => [ledgerKeys[index], value === "Not defined" ? null : Number(value)])));
    assert.deepEqual(parsed, result.cashFlows);
    assert.doesNotMatch(businessToCSV(result), /NaN|Infinity/);
  }
});

test("CSV recomputes edited investment outputs and ledger without mutating valid inputs", () => {
  const input = Object.freeze({...BUSINESS_DEFAULTS, horizonYears: 7, discountRate: 4.5});
  const result = calculateBusiness(input);
  const expected = businessToCSV(result);
  result.presentValueBenefits = "=HYPERLINK()";
  result.netPresentValue = 0;
  result.cashFlows[0].cashFlow = "edited";
  result.cashFlows.push({year: 999});
  assert.equal(businessToCSV(result), expected);
  assert.equal(input.horizonYears, 7);
  assert.equal(input.discountRate, 4.5);
  assert.equal(calculateBusiness().cashFlows.length, 6);
  result.input.horizonYears = 1.5;
  assert.throws(() => businessToCSV(result), RangeError);
});

test("two negative year-end flows retain their sign when discounted", () => {
  const result = business({ annualSavings: -60 });
  assert.equal(result.presentValueBenefits, -45);
  assert.equal(result.netPresentValue, -145);
  assert.equal(result.undiscountedNetBenefit, -220);
  assert.equal(result.paybackYears, null);
  assert.deepEqual(result.cashFlows, [
    { year: 0, cashFlow: -100, discountFactor: 1, presentValue: -100,
      cumulativeCashFlow: -100, cumulativePresentValue: -100 },
    { year: 1, cashFlow: -60, discountFactor: 0.5, presentValue: -30,
      cumulativeCashFlow: -160, cumulativePresentValue: -130 },
    { year: 2, cashFlow: -60, discountFactor: 0.25, presentValue: -15,
      cumulativeCashFlow: -220, cumulativePresentValue: -145 },
  ]);
  const zeroRate = business({ annualSavings: -60, discountRate: 0 });
  assert.equal(zeroRate.netPresentValue, -220);
  const maximum = business({ annualSavings: -1e12, investment: 1e12,
    discountRate: 0, horizonYears: 30 });
  assert.equal(maximum.presentValueBenefits, -30e12);
  assert.equal(maximum.netPresentValue, -31e12);
});

test("negative discounted underflow preserves undefined PVs and signed undiscounted flows", () => {
  const result = business({ annualSavings: -Number.MIN_VALUE, investment: 0, horizonYears: 3 });
  assert.equal(result.annualBenefit, -Number.MIN_VALUE);
  assert.equal(result.paybackYears, null);
  assert.equal(result.presentValueBenefits, null);
  assert.equal(result.netPresentValue, null);
  assert.equal(result.undiscountedNetBenefit, -Number.MIN_VALUE * 3);
  assert.deepEqual(result.cashFlows.map(row => row.presentValue), [0, null, null, null]);
  assert.deepEqual(result.cashFlows.map(row => row.cumulativePresentValue), [0, null, null, null]);
  assert.deepEqual(result.cashFlows.map(row => row.cumulativeCashFlow), [0, -Number.MIN_VALUE,
    -Number.MIN_VALUE * 2, -Number.MIN_VALUE * 3]);
  const gradual = business({ annualSavings: -Number.MIN_VALUE * 4, investment: 0, horizonYears: 4 });
  assert.deepEqual(gradual.cashFlows.map(row => row.presentValue),
    [0, -Number.MIN_VALUE * 2, -Number.MIN_VALUE, null, null]);
  assert.equal(gradual.cashFlows[2].cumulativePresentValue, -Number.MIN_VALUE * 3);
  assert.equal(gradual.cashFlows[3].cumulativePresentValue, null);
  const noDiscount = business({ annualSavings: -Number.MIN_VALUE, investment: 0,
    horizonYears: 3, discountRate: 0 });
  assert.equal(noDiscount.presentValueBenefits, -Number.MIN_VALUE * 3);
  assert.equal(noDiscount.netPresentValue, -Number.MIN_VALUE * 3);
  assert.match(businessToCSV(result), /1,-5e-324,0\.5,Not defined,-5e-324,Not defined\r\n/);
});
