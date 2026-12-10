import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS, calculateBusiness } from "../dist/business.js";
import { BREAK_EVEN_RANGE, buildCarbonPriceBreakEven } from "../dist/break-even.js";

const ordinary = Object.freeze({
  annualSavings: 0, investment: 100, annualTonnes: 10,
  reductionPercent: 50, horizonYears: 2, discountRate: 0,
});

// Independent next-up construction using a typed-array representation. Tests
// assert adjacency directly, rather than reproducing the search algorithm.
function nextUp(value) {
  const buffer = new ArrayBuffer(8);
  const floating = new Float64Array(buffer);
  const integer = new BigUint64Array(buffer);
  floating[0] = value;
  integer[0] += 1n;
  return floating[0];
}

function verifyEvidence(report) {
  for (const evidence of [report.current, report.lowerEndpoint, report.upperEndpoint,
    report.below, report.threshold, report.undefinedPoint].filter(Boolean)) {
    assert.ok(evidence.carbonPrice >= 0 && evidence.carbonPrice <= 200);
    const expected = calculateBusiness({...report.input, carbonPrice: evidence.carbonPrice});
    assert.equal(evidence.netPresentValue, expected.netPresentValue);
    assert.equal(evidence.annualBenefit, expected.annualBenefit);
    assert.ok(evidence.netPresentValue === null || Number.isFinite(evidence.netPresentValue));
    assert.ok(Number.isFinite(evidence.annualBenefit));
  }
  assert.ok(Number.isInteger(report.searchProbes));
  assert.ok(report.searchProbes >= 0 && report.searchProbes <= 63);
  if (report.status === "threshold") {
    assert.ok(report.below.netPresentValue < 0);
    assert.ok(report.threshold.netPresentValue >= 0);
    assert.equal(nextUp(report.below.carbonPrice), report.threshold.carbonPrice);
    assert.equal(report.undefinedPoint, null);
  }
}

test("default assumptions already recover investment at zero carbon price", () => {
  const report = buildCarbonPriceBreakEven();
  assert.deepEqual(report.input, BUSINESS_DEFAULTS);
  assert.deepEqual(report.range, {min: 0, max: 200});
  assert.equal(report.status, "already_nonnegative");
  assert.equal(report.reason, "nonnegative_at_zero");
  assert.deepEqual(report.current, {carbonPrice: 50, netPresentValue: 28750, annualBenefit: 15750});
  assert.deepEqual(report.threshold, {carbonPrice: 0, netPresentValue: 10000, annualBenefit: 12000});
  assert.equal(report.below, null);
  assert.equal(report.searchProbes, 0);
  verifyEvidence(report);
});

test("independent undiscounted case brackets price ten exactly", () => {
  // Avoided emissions=5 tonnes/year. Two annual benefits: 2 * 5 * price.
  // The 100 investment is recovered at price 10 USD/t.
  const report = buildCarbonPriceBreakEven(ordinary);
  assert.equal(report.status, "threshold");
  assert.equal(report.reason, "adjacent_sign_change");
  assert.deepEqual(report.threshold, {carbonPrice: 10, netPresentValue: 0, annualBenefit: 50});
  assert.equal(report.below.carbonPrice, 9.999999999999998);
  assert.ok(report.below.netPresentValue < 0);
  assert.equal(report.lowerEndpoint.netPresentValue, -100);
  assert.equal(report.upperEndpoint.netPresentValue, 1900);
  verifyEvidence(report);
});

test("year-end discounting changes the independently worked threshold to eight", () => {
  // At 100% over two years, benefits have PV factor 1/2 + 1/4 = 3/4.
  // Five avoided tonnes * price * 3/4 = 30 investment at price 8.
  const report = buildCarbonPriceBreakEven({...ordinary, investment: 30, discountRate: 100});
  assert.equal(report.status, "threshold");
  assert.deepEqual(report.threshold, {carbonPrice: 8, netPresentValue: 0, annualBenefit: 40});
  assert.equal(report.lowerEndpoint.netPresentValue, -30);
  assert.equal(report.upperEndpoint.netPresentValue, 720);
  verifyEvidence(report);
});

test("operating savings reduce the required price while revenue and ordinary operating cost do not", () => {
  // Two benefits of (20 savings + 5 * price) recover 100 at mathematical price
  // 6. The unchanged floating-point model rounds the immediately lower price's
  // annual benefit to 50, so the model bracket qualifies one binary64 step early.
  const report = buildCarbonPriceBreakEven({...ordinary, annualSavings: 20});
  assert.equal(nextUp(report.threshold.carbonPrice), 6);
  assert.equal(report.threshold.netPresentValue, 0);
  const other = buildCarbonPriceBreakEven({...ordinary, annualSavings: 20, revenue: 0, operatingCost: 1e12});
  assert.deepEqual(other.threshold, report.threshold);
  assert.deepEqual(other.below, report.below);
  verifyEvidence(report);
  verifyEvidence(other);
});

test("a zero-price neutral result is already nonnegative and does not become a positive threshold", () => {
  const report = buildCarbonPriceBreakEven({...ordinary, annualSavings: 50});
  assert.equal(report.status, "already_nonnegative");
  assert.equal(report.threshold.carbonPrice, 0);
  assert.equal(report.threshold.netPresentValue, 0);
  assert.equal(report.searchProbes, 0);
  verifyEvidence(report);
});

test("the supported upper bound can itself be the qualifying price", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: 200,
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 0});
  assert.equal(report.status, "threshold");
  assert.equal(report.threshold.carbonPrice, 200);
  assert.equal(report.threshold.netPresentValue, 0);
  assert.ok(report.below.carbonPrice < 200);
  verifyEvidence(report);
});

test("a tiny negative upper-bound NPV remains not reached without tolerance or extrapolation", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: nextUp(200),
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 0});
  assert.equal(report.status, "not_reached");
  assert.equal(report.reason, "negative_at_upper_bound");
  assert.equal(report.upperEndpoint.netPresentValue, -(2 ** -45));
  assert.equal(report.threshold, null);
  assert.equal(report.below, null);
  assert.equal(report.searchProbes, 0);
  verifyEvidence(report);
});

test("zero modeled avoided emissions explain no response, including physical underflow", () => {
  for (const overrides of [{annualTonnes: 0}, {reductionPercent: 0},
    {annualTonnes: Number.MIN_VALUE, reductionPercent: 50}]) {
    const report = buildCarbonPriceBreakEven({...ordinary, ...overrides});
    assert.equal(report.status, "no_response");
    assert.equal(report.reason, "zero_modeled_avoided_emissions");
    assert.equal(report.lowerEndpoint.netPresentValue, -100);
    assert.equal(report.upperEndpoint.netPresentValue, -100);
    assert.equal(report.threshold, null);
    assert.equal(report.searchProbes, 0);
    verifyEvidence(report);
  }
  const smallLoss = buildCarbonPriceBreakEven({...ordinary, reductionPercent: 0, investment: Number.MIN_VALUE});
  assert.equal(smallLoss.status, "no_response");
  assert.equal(smallLoss.lowerEndpoint.netPresentValue, -Number.MIN_VALUE);
});

test("already nonnegative takes precedence when zero modeled avoided emissions need no carbon benefit", () => {
  const report = buildCarbonPriceBreakEven({...ordinary, reductionPercent: 0, annualSavings: 100});
  assert.equal(report.status, "already_nonnegative");
  assert.equal(report.threshold.carbonPrice, 0);
  verifyEvidence(report);
});

test("a meaningful tiny negative NPV at zero is not erased by a price or money tolerance", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 100, investment: 100,
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 1e-16});
  assert.equal(report.lowerEndpoint.netPresentValue, -1e-16);
  assert.equal(report.status, "threshold");
  assert.ok(report.threshold.carbonPrice > 0);
  assert.ok(report.threshold.carbonPrice < 1e-13);
  assert.ok(report.threshold.netPresentValue > 0);
  assert.equal(report.below.netPresentValue, -1e-16);
  verifyEvidence(report);
});

test("subnormal price brackets terminate without rounded-midpoint stalls", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: Number.MIN_VALUE,
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 0});
  assert.equal(report.status, "threshold");
  assert.equal(report.threshold.carbonPrice, Number.MIN_VALUE);
  assert.equal(report.threshold.netPresentValue, 0);
  assert.equal(report.below.carbonPrice, 0);
  assert.equal(report.below.netPresentValue, -Number.MIN_VALUE);
  verifyEvidence(report);
});

test("undefined zero-price NPV is preserved rather than assigned a sign", () => {
  const report = buildCarbonPriceBreakEven({...ordinary, annualSavings: Number.MIN_VALUE, discountRate: 100});
  assert.equal(report.status, "undefined");
  assert.equal(report.reason, "undefined_at_lower_bound");
  assert.equal(report.lowerEndpoint.netPresentValue, null);
  assert.deepEqual(report.undefinedPoint, report.lowerEndpoint);
  assert.equal(report.threshold, null);
  assert.equal(report.searchProbes, 0);
  verifyEvidence(report);
});

test("undefined upper-price NPV cannot establish recovery or failure to recover", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: Number.MIN_VALUE,
    annualTonnes: Number.MIN_VALUE, reductionPercent: 100, horizonYears: 30, discountRate: 100});
  assert.equal(report.status, "undefined");
  assert.equal(report.reason, "undefined_at_upper_bound");
  assert.equal(report.lowerEndpoint.netPresentValue, -Number.MIN_VALUE);
  assert.equal(report.upperEndpoint.netPresentValue, null);
  assert.deepEqual(report.undefinedPoint, report.upperEndpoint);
  assert.equal(report.threshold, null);
  verifyEvidence(report);
});

test("an undefined interior probe stops conservatively and retains its evidence", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: Number.MIN_VALUE,
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 100});
  assert.equal(report.status, "undefined");
  assert.equal(report.reason, "undefined_during_search");
  assert.equal(report.undefinedPoint.netPresentValue, null);
  assert.ok(report.undefinedPoint.carbonPrice > 0 && report.undefinedPoint.carbonPrice < 200);
  assert.equal(report.lowerEndpoint.netPresentValue, -Number.MIN_VALUE);
  assert.ok(report.upperEndpoint.netPresentValue > 0);
  assert.equal(report.threshold, null);
  assert.equal(report.below, null);
  assert.ok(report.searchProbes > 0);
  verifyEvidence(report);
});

test("undefined evidence snapshots can be edited without altering endpoint or current evidence", () => {
  const cases = [
    [{...ordinary, annualSavings: Number.MIN_VALUE, discountRate: 100}, "lowerEndpoint"],
    [{annualSavings: 0, investment: Number.MIN_VALUE, annualTonnes: Number.MIN_VALUE,
      reductionPercent: 100, horizonYears: 30, discountRate: 100}, "upperEndpoint"],
  ];
  for (const [input, endpointKey] of cases) {
    const report = buildCarbonPriceBreakEven(input);
    const snapshot = structuredClone(report);
    assert.deepEqual(report.undefinedPoint, report[endpointKey]);
    assert.notEqual(report.undefinedPoint, report[endpointKey]);
    report.undefinedPoint.carbonPrice = 123;
    report.undefinedPoint.netPresentValue = 456;
    report.undefinedPoint.annualBenefit = 789;
    for (const key of ["lowerEndpoint", "upperEndpoint", "current"]) {
      assert.deepEqual(report[key], snapshot[key]);
    }
    const reverse = buildCarbonPriceBreakEven(input);
    reverse[endpointKey].netPresentValue = 999;
    assert.deepEqual(reverse.undefinedPoint, snapshot.undefinedPoint);
    assert.deepEqual(buildCarbonPriceBreakEven(input), snapshot);
  }
});

test("an undefined current result does not veto a separately established endpoint bracket", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: 100,
    annualTonnes: 1, reductionPercent: 100, horizonYears: 1, discountRate: 100,
    carbonPrice: Number.MIN_VALUE});
  assert.equal(report.current.netPresentValue, null);
  assert.equal(report.status, "threshold");
  assert.equal(report.threshold.carbonPrice, 200);
  assert.equal(report.threshold.netPresentValue, 0);
  verifyEvidence(report);
});

test("known nonnegative zero-price evidence remains valid even when a later point is undefined", () => {
  const report = buildCarbonPriceBreakEven({annualSavings: 0, investment: 0,
    annualTonnes: Number.MIN_VALUE, reductionPercent: 100, horizonYears: 30, discountRate: 100});
  assert.equal(report.status, "already_nonnegative");
  assert.equal(report.threshold.carbonPrice, 0);
  assert.equal(report.threshold.netPresentValue, 0);
  assert.equal(report.upperEndpoint.netPresentValue, null);
  assert.equal(report.undefinedPoint, null);
  verifyEvidence(report);
});

test("normalized inputs are independent, current price is retained, and repeated results are deterministic", () => {
  const input = Object.freeze({...ordinary, carbonPrice: 17.125});
  const report = buildCarbonPriceBreakEven(input);
  assert.deepEqual(report.input, calculateBusiness(input).input);
  assert.equal(report.current.carbonPrice, 17.125);
  assert.deepEqual(report, buildCarbonPriceBreakEven(input));
  report.input.investment = 1;
  report.range.max = 999;
  report.current.carbonPrice = 999;
  assert.equal(input.investment, 100);
  assert.equal(input.carbonPrice, 17.125);
  assert.deepEqual(BREAK_EVEN_RANGE, {min: 0, max: 200});
  assert.ok(Object.isFrozen(BREAK_EVEN_RANGE));
  const next = buildCarbonPriceBreakEven(input);
  assert.equal(next.input.investment, 100);
  assert.equal(next.range.max, 200);
  assert.equal(next.current.carbonPrice, 17.125);
  verifyEvidence(next);
});

test("invalid inputs retain the unchanged model's strict validation contract", () => {
  for (const input of [null, [], "scenario", 1]) {
    assert.throws(() => buildCarbonPriceBreakEven(input), TypeError);
  }
  for (const key of Object.keys(BUSINESS_DEFAULTS)) {
    for (const value of ["5", null, undefined, false, NaN, Infinity, -Infinity]) {
      assert.throws(() => buildCarbonPriceBreakEven({[key]: value}), TypeError);
    }
  }
  for (const input of [{carbonPrice: -1}, {carbonPrice: 201}, {horizonYears: 1.5},
    {horizonYears: 31}, {discountRate: 101}, {investment: 1e12 + 1}]) {
    assert.throws(() => buildCarbonPriceBreakEven(input), RangeError);
  }
});

test("bounded evidence remains finite or explicit null across materially different accepted scenarios", () => {
  for (const annualTonnes of [Number.MIN_VALUE, 1e-200, 0.25, 1e9]) {
    for (const horizonYears of [1, 30]) {
      for (const discountRate of [0, Number.MIN_VALUE, 1e-16, 1e-6, 5, 100]) {
        const report = buildCarbonPriceBreakEven({annualTonnes, horizonYears,
          discountRate, reductionPercent: 100, annualSavings: 0, investment: 1});
        assert.ok(["already_nonnegative", "threshold", "not_reached", "no_response", "undefined"].includes(report.status));
        assert.doesNotThrow(() => JSON.stringify(report));
        verifyEvidence(report);
      }
    }
  }
});

test("added operating costs can make exactly 200 the qualifying price", () => {
  // Added cost 5000 + annual capital recovery 10000 require avoided charges 15000.
  // At 75 tonnes avoided annually, the zero-rate five-year boundary is 200.
  const report = buildCarbonPriceBreakEven({ annualSavings: -5000 });
  assert.equal(report.status, "threshold");
  assert.deepEqual(report.threshold, { carbonPrice: 200, annualBenefit: 10000, netPresentValue: 0 });
  assert.equal(report.lowerEndpoint.annualBenefit, -5000);
  assert.equal(report.lowerEndpoint.netPresentValue, -75000);
  assert.equal(report.current.annualBenefit, -1250);
  assert.equal(report.current.netPresentValue, -56250);
  assert.ok(report.below.netPresentValue < 0);
  verifyEvidence(report);
  const outside = buildCarbonPriceBreakEven({ annualSavings: -5001 });
  assert.equal(outside.status, "not_reached");
  assert.equal(outside.upperEndpoint.netPresentValue, -5);
  assert.equal(outside.threshold, null);
  verifyEvidence(outside);
});

test("negative operating effects preserve no-response and undefined endpoint reasons", () => {
  const noResponse = buildCarbonPriceBreakEven({ annualSavings: -60,
    annualTonnes: 0, investment: 0, horizonYears: 2, discountRate: 100 });
  assert.equal(noResponse.status, "no_response");
  assert.equal(noResponse.lowerEndpoint.annualBenefit, -60);
  assert.equal(noResponse.lowerEndpoint.netPresentValue, -45);
  assert.equal(noResponse.upperEndpoint.netPresentValue, -45);
  verifyEvidence(noResponse);
  const tiny = buildCarbonPriceBreakEven({ annualSavings: -Number.MIN_VALUE,
    annualTonnes: 0, investment: 0, horizonYears: 2, discountRate: 100 });
  assert.equal(tiny.status, "undefined");
  assert.equal(tiny.reason, "undefined_at_lower_bound");
  assert.equal(tiny.lowerEndpoint.annualBenefit, -Number.MIN_VALUE);
  assert.equal(tiny.lowerEndpoint.netPresentValue, null);
  assert.equal(tiny.threshold, null);
  verifyEvidence(tiny);
});
