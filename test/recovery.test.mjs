import test from "node:test";
import assert from "node:assert/strict";
import { calculateBusiness } from "../dist/business.js";
import { investmentRecovery } from "../dist/recovery.js";

const business = (overrides = {}) => calculateBusiness({
  carbonPrice: 0, annualSavings: 60, investment: 100,
  horizonYears: 2, discountRate: 0, ...overrides,
});
const pending = (status, finalBalance) => ({
  status, year: null, previousYear: null, previousBalance: null,
  balance: null, finalBalance,
});
const recovered = (year, previousBalance, balance, finalBalance = balance) => ({
  status: "recovered", year, previousYear: year - 1,
  previousBalance, balance, finalBalance,
});

test("one hundred upfront and two sixty year-end flows recover in year two at zero rate", () => {
  // Independently worked balances: -100, -100 + 60 = -40, -100 + 120 = 20.
  assert.deepEqual(investmentRecovery(business()), {
    discounted: recovered(2, -40, 20),
    undiscounted: recovered(2, -40, 20),
  });
});

test("one hundred percent discounting does not recover in two years despite nominal recovery", () => {
  // Year-end present values are 30 and 15; discounted balances are -70 and -55.
  assert.deepEqual(investmentRecovery(business({ discountRate: 100 })), {
    discounted: pending("not_recovered", -55),
    undiscounted: recovered(2, -40, 20),
  });
});

test("default annual net cash effect of 15750 first covers 50000 at year four", () => {
  assert.deepEqual(investmentRecovery(calculateBusiness()), {
    discounted: recovered(4, -2750, 13000, 28750),
    undiscounted: recovered(4, -2750, 13000, 28750),
  });
});

test("exact zero is a covered upfront cost at the first year end or later", () => {
  assert.deepEqual(investmentRecovery(business({ annualSavings: 100, horizonYears: 1 })), {
    discounted: recovered(1, -100, 0),
    undiscounted: recovered(1, -100, 0),
  });
  // 80 / 2 + 80 / 4 = 60: exact binary discounting reaches zero in year two.
  assert.deepEqual(investmentRecovery(business({
    annualSavings: 80, investment: 60, discountRate: 100,
  })), {
    discounted: recovered(2, -20, 0),
    undiscounted: recovered(1, -60, 20, 100),
  });
});

test("a horizon ending before the first covered year remains not recovered", () => {
  assert.deepEqual(investmentRecovery(business({ horizonYears: 1 })), {
    discounted: pending("not_recovered", -40),
    undiscounted: pending("not_recovered", -40),
  });
});

test("zero upfront cost has its own status including negative or undefined final balances", () => {
  for (const [annualSavings, discountedBalance, undiscountedBalance] of [
    [60, 45, 120], [-60, -45, -120], [0, 0, 0],
    [Number.MIN_VALUE, null, Number.MIN_VALUE * 2],
    [-Number.MIN_VALUE, null, -Number.MIN_VALUE * 2],
  ]) {
    assert.deepEqual(investmentRecovery(business({
      investment: 0, annualSavings, discountRate: 100,
    })), {
      discounted: pending("no_upfront_cost", discountedBalance),
      undiscounted: pending("no_upfront_cost", undiscountedBalance),
    });
  }
});

test("zero and negative annual net cash effects do not cover a positive upfront cost", () => {
  assert.deepEqual(investmentRecovery(business({ annualSavings: 0, discountRate: 100 })), {
    discounted: pending("not_recovered", -100),
    undiscounted: pending("not_recovered", -100),
  });
  assert.deepEqual(investmentRecovery(business({ annualSavings: -60, discountRate: 100 })), {
    discounted: pending("not_recovered", -145),
    undiscounted: pending("not_recovered", -220),
  });
});

test("binary64 evidence: a retained tiny negative balance does not count as zero", () => {
  const result = business({
    annualSavings: 100, investment: 100, horizonYears: 1, discountRate: 1e-16,
  });
  assert.equal(result.cashFlows[1].cumulativePresentValue, -1e-16);
  assert.deepEqual(investmentRecovery(result), {
    discounted: pending("not_recovered", -1e-16),
    undiscounted: recovered(1, -100, 0),
  });
});

test("binary64 evidence: tiny positive and negative finite balances have no monetary floor", () => {
  const tiny = Number.MIN_VALUE;
  assert.deepEqual(investmentRecovery(business({
    annualSavings: tiny * 2, investment: tiny, horizonYears: 1,
  })), {
    discounted: recovered(1, -tiny, tiny),
    undiscounted: recovered(1, -tiny, tiny),
  });
  assert.deepEqual(investmentRecovery(business({
    annualSavings: tiny, investment: tiny * 2, horizonYears: 1,
  })), {
    discounted: pending("not_recovered", -tiny),
    undiscounted: pending("not_recovered", -tiny),
  });
});

test("binary64 evidence: undefined discounted balances before recovery preserve nominal evidence", () => {
  const tiny = Number.MIN_VALUE;
  assert.deepEqual(investmentRecovery(business({
    annualSavings: tiny, investment: tiny, discountRate: 100, horizonYears: 2,
  })), {
    discounted: pending("not_defined", null),
    undiscounted: recovered(1, -tiny, 0, tiny),
  });
  assert.deepEqual(investmentRecovery(business({
    annualSavings: -tiny, investment: tiny, discountRate: 100, horizonYears: 2,
  })), {
    discounted: pending("not_defined", null),
    undiscounted: pending("not_recovered", -tiny * 3),
  });
});

test("binary64 evidence: recovery already observed survives later discounted underflow", () => {
  const tiny = Number.MIN_VALUE;
  const result = business({
    annualSavings: tiny * 4, investment: tiny, discountRate: 100, horizonYears: 4,
  });
  assert.deepEqual(result.cashFlows.map(row => row.cumulativePresentValue), [
    -tiny, tiny, tiny * 2, null, null,
  ]);
  assert.deepEqual(investmentRecovery(result), {
    discounted: recovered(1, -tiny, tiny, null),
    undiscounted: recovered(1, -tiny, tiny * 3, tiny * 15),
  });
});

test("trusted ledger evidence is read unchanged and undefined gaps cannot establish a crossing", () => {
  // This fixture is not a model forecast: it isolates evidence consumption.
  const fixture = {
    input: { investment: 100 },
    cashFlows: [
      { year: 0, cumulativePresentValue: -100, cumulativeCashFlow: -100 },
      { year: 1, cumulativePresentValue: null, cumulativeCashFlow: -10 },
      { year: 2, cumulativePresentValue: 10, cumulativeCashFlow: 0 },
      { year: 3, cumulativePresentValue: 20, cumulativeCashFlow: 99 },
    ],
  };
  assert.deepEqual(investmentRecovery(fixture), {
    discounted: pending("not_defined", 20),
    undiscounted: recovered(2, -10, 0, 99),
  });
  fixture.cashFlows[0].cumulativeCashFlow = null;
  assert.deepEqual(investmentRecovery(fixture).undiscounted,
    pending("not_defined", 99));
});

test("returned records contain exactly the contracted fields and leave the result unchanged", () => {
  const result = business({ discountRate: 100 });
  const before = structuredClone(result);
  Object.freeze(result.input);
  result.cashFlows.forEach(Object.freeze);
  Object.freeze(result.cashFlows);
  Object.freeze(result);
  const summary = investmentRecovery(result);
  assert.deepEqual(Object.keys(summary), ["discounted", "undiscounted"]);
  for (const record of Object.values(summary)) {
    assert.deepEqual(Object.keys(record), [
      "status", "year", "previousYear", "previousBalance", "balance", "finalBalance",
    ]);
  }
  assert.deepEqual(result, before);
  summary.discounted.status = "edited";
  assert.equal(investmentRecovery(result).discounted.status, "not_recovered");
});

test("malformed trusted-result structures are rejected rather than treated as evidence", () => {
  for (const result of [undefined, null, {}, { input: {}, cashFlows: [] },
    { input: { investment: 100 }, cashFlows: [] }]) {
    assert.throws(() => investmentRecovery(result), TypeError);
  }
  for (const change of [
    result => { result.input.investment = "100"; },
    result => { result.input.investment = -1; },
    result => { result.cashFlows[0].year = 1; },
    result => { result.cashFlows[1].cumulativePresentValue = NaN; },
    result => { result.cashFlows[1].cumulativeCashFlow = Infinity; },
    result => { delete result.cashFlows[1].cumulativeCashFlow; },
  ]) {
    const result = business();
    change(result);
    assert.throws(() => investmentRecovery(result), TypeError);
  }
});
