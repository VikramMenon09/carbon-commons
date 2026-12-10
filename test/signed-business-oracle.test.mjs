/** Independent rational geometric-series oracle for signed annual cash effects. */
import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS, calculateBusiness } from "../dist/business.js";

// All selected input tokens are integers. Compute expected discounted totals
// with BigInt rational identities, not the model's log/exp annual summation.
function annuity(years, ratePercent) {
  if (years === 0) return [0n, 1n];
  if (ratePercent === 0) return [BigInt(years), 1n];
  const upper = BigInt(100 + ratePercent) ** BigInt(years);
  const lower = 100n ** BigInt(years);
  return [100n * (upper - lower), BigInt(ratePercent) * upper];
}

function compare(actual, numerator, denominator = 1n) {
  assert.equal(typeof actual, "number");
  assert.ok(Number.isFinite(actual));
  if (numerator === 0n) {
    assert.equal(actual, 0);
    return;
  }
  const expected = Number(numerator) / Number(denominator);
  assert.equal(Math.sign(actual), numerator < 0n ? -1 : 1);
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * 2e-12,
    `actual ${actual}, expected rational ${numerator}/${denominator} (~${expected})`);
}

test("504 signed scenarios agree with independent rational cash-flow identities", () => {
  let checked = 0;
  let negative = 0;
  let zero = 0;
  let positive = 0;
  for (const annualSavings of [-1e12, -5000, -3750, -60, 0, 12000, 1e12]) {
    for (const carbonPrice of [0, 50, 200]) {
      for (const horizonYears of [1, 5, 30]) {
        for (const discountRate of [0, 5, 25, 100]) {
          for (const investment of [0, 50000]) {
            const input = { ...BUSINESS_DEFAULTS, annualSavings, carbonPrice,
              horizonYears, discountRate, investment };
            const result = calculateBusiness(input);
            // These scenarios all return the known physical split: 75 avoided,
            // 175 remaining tonnes from the 250-tonne input and 30% reduction.
            const annual = BigInt(annualSavings) + 75n * BigInt(carbonPrice);
            const capital = BigInt(investment);
            const [an, ad] = annuity(horizonYears, discountRate);
            compare(result.avoidedTonnes, 75n);
            compare(result.remainingTonnes, 175n);
            compare(result.annualBenefit, annual);
            compare(result.baselineProfit, 200000n - 250n * BigInt(carbonPrice));
            compare(result.futureProfit, 200000n + BigInt(annualSavings) - 175n * BigInt(carbonPrice));
            compare(result.presentValueBenefits, annual * an, ad);
            compare(result.netPresentValue, annual * an - capital * ad, ad);
            compare(result.undiscountedNetBenefit, annual * BigInt(horizonYears) - capital);
            compare(result.yearOneNetBenefit, annual - capital);
            if (annual <= 0n) assert.equal(result.paybackYears, null);
            else compare(result.paybackYears, capital, annual);
            assert.deepEqual(result.input, input);
            assert.equal(result.cashFlows.length, horizonYears + 1);
            for (const row of result.cashFlows) {
              const [n, d] = annuity(row.year, discountRate);
              compare(row.cumulativePresentValue, annual * n - capital * d, d);
              compare(row.cumulativeCashFlow, annual * BigInt(row.year) - capital);
              if (row.year === 0) {
                compare(row.cashFlow, -capital);
                compare(row.presentValue, -capital);
                compare(row.discountFactor, 1n);
              } else {
                const factorN = 100n ** BigInt(row.year);
                const factorD = BigInt(100 + discountRate) ** BigInt(row.year);
                compare(row.cashFlow, annual);
                compare(row.discountFactor, factorN, factorD);
                compare(row.presentValue, annual * factorN, factorD);
              }
            }
            if (annual < 0n) negative++;
            else if (annual === 0n) zero++;
            else positive++;
            checked++;
          }
        }
      }
    }
  }
  assert.equal(checked, 504);
  assert.ok(negative > 0 && zero > 0 && positive > 0);
});
