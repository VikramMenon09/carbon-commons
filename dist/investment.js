/** Discounted cash flows; see docs/INVESTMENT.md for timing and numerical scope. */
function compensatedSum(values) {
  let total = 0;
  let correction = 0;
  for (const value of values) {
    const next = total + value;
    correction += Math.abs(total) >= Math.abs(value)
      ? (total - next) + value
      : (value - next) + total;
    total = next;
  }
  return total + correction;
}

/** Internal model helper: inputs and annualBenefit are validated by business.js. */
export function investmentResults(input, annualBenefit) {
  const { investment, horizonYears, discountRate } = input;
  const rate = discountRate / 100;
  const logRate = Math.log1p(rate);
  const initial = investment === 0 ? 0 : -investment;
  const cashFlows = [{
    year: 0,
    cashFlow: initial,
    discountFactor: 1,
    presentValue: initial,
    cumulativeCashFlow: initial,
    cumulativePresentValue: initial,
  }];
  const presentValues = [];
  const discountLosses = [];
  let representable = true;
  for (let year = 1; year <= horizonYears; year++) {
    const decay = year * logRate;
    // Preserve the exact binary endpoint at 100%; log1p retains small rates.
    const discountFactor = discountRate === 100
      ? 2 ** -year
      : Math.exp(-decay);
    const discounted = annualBenefit * discountFactor;
    const presentValue = annualBenefit !== 0 && discounted === 0
      ? null
      : discounted;
    if (presentValue === null) representable = false;
    else presentValues.push(presentValue);
    // Subtracting rounded PV totals can erase a genuine near-neutral loss.
    // Scale money by the entered percentage before dividing by 100 so that a
    // subnormal percentage can still produce a representable money effect.
    const loss = discountRate === 0 ? 0
      : ((annualBenefit * discountRate) * (year / 100))
        * (rate === 0 ? 1 : logRate / rate)
        * (decay === 0 ? 1 : -Math.expm1(-decay) / decay);
    discountLosses.push(loss);
    const cumulativeCashFlow = annualBenefit * year - investment;
    const cumulativePresentValue = !representable ? null
      : discountRate === 0 ? cumulativeCashFlow
      : discountRate <= 1e-6
        ? cumulativeCashFlow - compensatedSum(discountLosses)
        : compensatedSum([...presentValues, initial]);
    cashFlows.push({
      year,
      cashFlow: annualBenefit,
      discountFactor,
      presentValue,
      cumulativeCashFlow,
      cumulativePresentValue,
    });
  }
  return {
    presentValueBenefits: !representable ? null
      : discountRate === 0 ? annualBenefit * horizonYears
      : compensatedSum(presentValues),
    netPresentValue: cashFlows[horizonYears].cumulativePresentValue,
    undiscountedNetBenefit: annualBenefit * horizonYears - investment,
    cashFlows,
  };
}

