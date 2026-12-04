/** Bounded break-even evidence from the unchanged hypothetical business model. */
import { calculateBusiness } from "./business.js";

export const BREAK_EVEN_RANGE = Object.freeze({ min: 0, max: 200 });

// Nonnegative finite binary64 encodings have the same order as their values.
// Work with integer encodings so a search cannot stall at a rounded midpoint,
// even when the sign change is at a subnormal price or immediately below 200.
function priceEncoding(price) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, price, false);
  return view.getBigUint64(0, false);
}

function encodedPrice(encoding) {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, encoding, false);
  return view.getFloat64(0, false);
}

function point(scenario) {
  return {
    carbonPrice: scenario.input.carbonPrice === 0 ? 0 : scenario.input.carbonPrice,
    netPresentValue: scenario.netPresentValue,
    annualBenefit: scenario.annualBenefit,
  };
}

/**
 * Normalize with calculateBusiness, then vary only carbonPrice in [0, 200].
 * A threshold result is a verified adjacent binary64 sign-change bracket:
 * below has a strictly negative modeled NPV and threshold a nonnegative NPV.
 * This is approximate numerical evidence, not an exact mathematical root or a
 * proof of a global minimum; the underlying finite-precision model can round.
 * Search performs at most 63 interior probes. No sign tolerance is applied.
 * Undefined NPVs are never treated as zero or assigned a sign. An undefined
 * current input result is reported separately and does not veto other trials.
 * Partial input objects use ordinary model defaults; invalid inputs throw.
 */
export function buildCarbonPriceBreakEven(input = {}) {
  const currentScenario = calculateBusiness(input);
  const normalized = { ...currentScenario.input };
  const trial = (carbonPrice) => point(calculateBusiness({ ...normalized, carbonPrice }));
  const lowerEndpoint = trial(BREAK_EVEN_RANGE.min);
  const upperEndpoint = trial(BREAK_EVEN_RANGE.max);
  const report = {
    input: normalized,
    range: { ...BREAK_EVEN_RANGE },
    status: "undefined",
    reason: "undefined_at_lower_bound",
    current: point(currentScenario),
    lowerEndpoint,
    upperEndpoint,
    below: null,
    threshold: null,
    undefinedPoint: null,
    searchProbes: 0,
  };
  const defined = (evidence) => typeof evidence.netPresentValue === "number"
    && Number.isFinite(evidence.netPresentValue);
  if (!defined(lowerEndpoint)) {
    report.undefinedPoint = { ...lowerEndpoint };
    return report;
  }
  if (lowerEndpoint.netPresentValue >= 0) {
    report.status = "already_nonnegative";
    report.reason = "nonnegative_at_zero";
    report.threshold = { ...lowerEndpoint };
    return report;
  }
  if (!defined(upperEndpoint)) {
    report.reason = "undefined_at_upper_bound";
    report.undefinedPoint = { ...upperEndpoint };
    return report;
  }
  if (currentScenario.avoidedTonnes === 0) {
    report.status = "no_response";
    report.reason = "zero_modeled_avoided_emissions";
    return report;
  }
  if (upperEndpoint.netPresentValue < 0) {
    report.status = "not_reached";
    report.reason = "negative_at_upper_bound";
    return report;
  }

  let lower = priceEncoding(BREAK_EVEN_RANGE.min);
  let upper = priceEncoding(BREAK_EVEN_RANGE.max);
  let below = lowerEndpoint;
  let threshold = upperEndpoint;
  while (upper - lower > 1n && report.searchProbes < 63) {
    const midpoint = (lower + upper) / 2n;
    const evidence = trial(encodedPrice(midpoint));
    report.searchProbes++;
    if (!defined(evidence)) {
      report.reason = "undefined_during_search";
      report.undefinedPoint = { ...evidence };
      return report;
    }
    if (evidence.netPresentValue < 0) {
      lower = midpoint;
      below = evidence;
    } else {
      upper = midpoint;
      threshold = evidence;
    }
  }
  // The fixed range has fewer than 2^63 encodings. Keep an explicit guard so a
  // future range/limit edit cannot silently claim a completed adjacent bracket.
  if (upper - lower !== 1n) {
    report.reason = "search_limit";
    return report;
  }
  report.status = "threshold";
  report.reason = "adjacent_sign_change";
  report.below = { ...below };
  report.threshold = { ...threshold };
  return report;
}
