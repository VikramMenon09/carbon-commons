/** Illustrative operating cash-flow comparison before income tax; see docs/METHODOLOGY.md. */
import { APP_VERSION } from "./version.js";
import { investmentResults } from "./investment.js";
import { investmentRecovery } from "./recovery.js";
export const BUSINESS_DEFAULTS = Object.freeze({
  revenue: 1000000,
  operatingCost: 800000,
  annualTonnes: 250,
  carbonPrice: 50,
  reductionPercent: 30,
  investment: 50000,
  annualSavings: 12000,
  horizonYears: 5,
  discountRate: 0,
});

const BUSINESS_LIMITS = Object.freeze({
  revenue: [0, 1e12],
  operatingCost: [0, 1e12],
  annualTonnes: [0, 1e9],
  carbonPrice: [0, 200],
  reductionPercent: [0, 100],
  investment: [0, 1e12],
  annualSavings: [-1e12, 1e12],
  horizonYears: [1, 30],
  discountRate: [0, 100],
});

function normalizeInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Business inputs must be an object.");
  }
  return Object.fromEntries(
    Object.entries(BUSINESS_LIMITS).map(([key, [min, max]]) => {
      const value = Object.hasOwn(input, key)
        ? input[key]
        : BUSINESS_DEFAULTS[key];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`${key} must be a finite number.`);
      }
      if (value < min || value > max) {
        throw new RangeError(`${key} must be between ${min} and ${max}.`);
      }
      if (key === "horizonYears" && !Number.isInteger(value)) {
        throw new RangeError("horizonYears must be a whole number of years.");
      }
      return [key, value];
    }),
  );
}

function finiteRatio(numerator, denominator, multiplier = 1) {
  if (denominator <= 0) return null;
  const ratio = (numerator * multiplier) / denominator;
  // Guard overflow and nonzero ratios too small for JavaScript to represent.
  return Number.isFinite(ratio) && (numerator === 0 || ratio !== 0)
    ? ratio
    : null;
}

export function calculateBusiness(input = {}) {
  const normalized = normalizeInput(input);
  const {
    revenue,
    operatingCost,
    annualTonnes,
    carbonPrice,
    reductionPercent,
    investment,
    annualSavings,
  } = normalized;
  // Calculate each physical amount directly. Subtracting nearly equal large
  // totals can erase a genuine small change; the endpoints stay exact.
  const avoidedTonnes =
    reductionPercent === 100
      ? annualTonnes
      : Math.min(annualTonnes, (annualTonnes * reductionPercent) / 100);
  const remainingTonnes = annualTonnes * ((100 - reductionPercent) / 100);
  const baselineCarbonCost = annualTonnes * carbonPrice;
  const futureCarbonCost = remainingTonnes * carbonPrice;
  const avoidedCarbonCost = avoidedTonnes * carbonPrice;
  const baselineProfit = revenue - operatingCost - baselineCarbonCost;
  const futureProfit =
    revenue - operatingCost + annualSavings - futureCarbonCost;
  const annualBenefit = annualSavings + avoidedCarbonCost;
  return {
    input: normalized,
    baselineCarbonCost,
    remainingTonnes,
    avoidedTonnes,
    futureCarbonCost,
    avoidedCarbonCost,
    baselineProfit,
    futureProfit,
    annualBenefit,
    paybackYears: finiteRatio(investment, annualBenefit),
    yearOneNetBenefit: annualBenefit - investment,
    baselineMargin: finiteRatio(baselineProfit, revenue, 100),
    futureMargin: finiteRatio(futureProfit, revenue, 100),
    ...investmentResults(normalized, annualBenefit),
  };
}

/** Recompute numeric inputs to keep CSV reproducible and free of caller labels. */
export function businessToCSV(result) {
  if (!result || typeof result !== "object" || !result.input) {
    throw new TypeError(
      "Pass the result of calculateBusiness to businessToCSV.",
    );
  }
  const s = calculateBusiness(result.input);
  const recovery = investmentRecovery(s);
  const number = (value) => (value === null ? "Not defined" : String(value));
  const rows = [
    ["Carbon Commons illustrative business scenario"],
    ["App version", APP_VERSION],
    [
      "Scope",
      "Hypothetical operating cash flow before income tax; not a forecast or complete investment appraisal",
    ],
    ["Period", "Annual operating metrics plus the selected investment horizon"],
    ["Timing", "Investment at year zero; constant annual net cash flows at each year end"],
    ["Currency", "Illustrative constant USD; no calendar-year calibration"],
    ["Discounting", "User-chosen annual real rate; no recommended rate or verified asset life"],
    ["Exclusions", "No inflation; salvage value; replacement costs; financing or income taxes"],
    ["Operating change sign", "Positive means recurring operating savings; negative means added recurring operating costs; both exclude carbon charges"],
    ["Not defined", "Payback requires a positive annual net cash effect; ratios or nonzero discounted amounts can also lack a finite representable value; dependent present-value totals remain undefined"],
    ["Annual revenue (USD/year)", s.input.revenue],
    [
      "Annual operating cost before carbon charge (USD/year)",
      s.input.operatingCost,
    ],
    ["Baseline emissions (tonnes CO2e/year)", s.input.annualTonnes],
    ["Carbon price (USD/tonne CO2e)", s.input.carbonPrice],
    ["Assumed emissions reduction (percent)", s.input.reductionPercent],
    ["Upfront investment (USD)", s.input.investment],
    [
      "Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)",
      s.input.annualSavings,
    ],
    ["Analysis period (years)", s.input.horizonYears],
    ["Annual real discount rate (percent)", s.input.discountRate],
    [],
    ["Metric", "Value"],
    ["Baseline carbon charge (USD/year)", s.baselineCarbonCost],
    ["Scenario emissions (tonnes CO2e/year)", s.remainingTonnes],
    ["Avoided emissions (tonnes CO2e/year)", s.avoidedTonnes],
    ["Scenario carbon charge (USD/year)", s.futureCarbonCost],
    ["Avoided carbon charge (USD/year)", s.avoidedCarbonCost],
    ["Baseline operating cash surplus (USD/year)", s.baselineProfit],
    ["Scenario operating cash surplus (USD/year)", s.futureProfit],
    ["Annual net cash effect (USD/year)", s.annualBenefit],
    ["Simple payback (years)", s.paybackYears],
    [
      "Year-one incremental cash flow after investment (USD)",
      s.yearOneNetBenefit,
    ],
    ["Baseline operating cash margin (percent)", s.baselineMargin],
    ["Scenario operating cash margin (percent)", s.futureMargin],
    ["Present value of year-end net cash flows (USD at year zero)", s.presentValueBenefits],
    ["Net present value over selected period (USD at year zero)", s.netPresentValue],
    ["Undiscounted net cash flow over selected period (USD)", s.undiscountedNetBenefit],
    [],
    ["Upfront cost recovery", "First nonnegative year-end cumulative balance within the selected period; no fractional interpolation"],
    ["Recovery precision", "Uses the existing ledger at calculation precision; near-zero rounding can change the reported year; does not establish investment suitability"],
    ["Recovery statuses", "recovered; not_recovered; no_upfront_cost; not_defined"],
    ["Recovery empty fields", "Not reported means no crossing is supplied; a Not defined final balance is unrepresentable"],
    ["Basis", "Balance unit", "Status", "Recovery year", "Previous year", "Previous balance", "Recovery balance", "Final balance"],
    ...[["discounted", "USD at year zero"], ["undiscounted", "USD"]].map(([basis, unit]) => {
      const point = recovery[basis];
      return [basis, unit, point.status, ...[point.year, point.previousYear, point.previousBalance, point.balance]
        .map((value) => value === null ? "Not reported" : value), point.finalBalance];
    }),
    [],
    ["Year", "Cash flow (USD)", "Discount factor", "Present value (USD at year zero)", "Cumulative cash flow (USD)", "Cumulative present value (USD at year zero)"],
    ...s.cashFlows.map((row) => [row.year, row.cashFlow, row.discountFactor,
      row.presentValue, row.cumulativeCashFlow, row.cumulativePresentValue]),
  ];
  return `${rows.map((row) => row.map((value) => (typeof value === "number" || value === null ? number(value) : value)).join(",")).join("\r\n")}\r\n`;
}
