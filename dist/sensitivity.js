/** Independent carbon-price trials using the existing hypothetical business model. */
import { calculateBusiness } from "./business.js";
import { buildCarbonPriceBreakEven } from "./break-even.js";
import { APP_VERSION } from "./version.js";

export const FIXED_CARBON_PRICES = Object.freeze([0, 25, 50, 100, 150, 200]);

/**
 * Missing input fields use calculateBusiness defaults. Only carbonPrice varies;
 * every trial has the same other eight normalized inputs. The current price is
 * retained without rounding, and exact numeric equality removes grid duplicates.
 */
export function buildCarbonPriceSensitivity(input = {}) {
  const normalized = calculateBusiness(input).input;
  const prices = [...new Set([...FIXED_CARBON_PRICES, normalized.carbonPrice])]
    .sort((a, b) => a - b);
  return {
    input: { ...normalized },
    prices,
    rows: prices.map((carbonPrice) => ({
      carbonPrice,
      isCurrent: carbonPrice === normalized.carbonPrice,
      scenario: calculateBusiness({ ...normalized, carbonPrice }),
    })),
    breakEven: buildCarbonPriceBreakEven(normalized),
  };
}

const INPUT_FIELDS = [
  ["revenue", "Annual revenue (USD/year)"],
  ["operatingCost", "Annual operating cost before carbon charge (USD/year)"],
  ["annualTonnes", "Baseline emissions (tonnes CO2e/year)"],
  ["carbonPrice", "Current input carbon price (USD/tonne CO2e)"],
  ["reductionPercent", "Assumed emissions reduction (percent)"],
  ["investment", "Upfront investment (USD)"],
  ["annualSavings", "Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)"],
  ["horizonYears", "Analysis period (years)"],
  ["discountRate", "Annual real discount rate (percent)"],
];

const SUMMARY_FIELDS = [
  ["baselineCarbonCost", "Baseline carbon charge (USD/year)"],
  ["remainingTonnes", "Scenario emissions (tonnes CO2e/year)"],
  ["avoidedTonnes", "Avoided emissions (tonnes CO2e/year)"],
  ["futureCarbonCost", "Scenario carbon charge (USD/year)"],
  ["avoidedCarbonCost", "Avoided carbon charge (USD/year)"],
  ["baselineProfit", "Baseline operating cash surplus before income tax (USD/year)"],
  ["futureProfit", "Scenario operating cash surplus before income tax (USD/year)"],
  ["annualBenefit", "Annual net cash effect (USD/year)"],
  ["paybackYears", "Simple payback (years)"],
  ["yearOneNetBenefit", "Year-one incremental cash flow after investment (USD)"],
  ["baselineMargin", "Baseline operating cash margin (percent)"],
  ["futureMargin", "Scenario operating cash margin (percent)"],
  ["presentValueBenefits", "Present value of year-end net cash flows (USD at year zero)"],
  ["netPresentValue", "Net present value over selected period (USD at year zero)"],
  ["undiscountedNetBenefit", "Undiscounted net cash flow over selected period (USD)"],
];

const LEDGER_FIELDS = [
  ["year", "Year"],
  ["cashFlow", "Cash flow (USD)"],
  ["discountFactor", "Discount factor"],
  ["presentValue", "Present value (USD at year zero)"],
  ["cumulativeCashFlow", "Cumulative cash flow (USD)"],
  ["cumulativePresentValue", "Cumulative present value (USD at year zero)"],
];

function csvCell(value) {
  const text = value === null ? "Not defined" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Rebuild from validated inputs, ignoring editable prices, rows and labels.
 * Partial input objects use the same defaults as buildCarbonPriceSensitivity.
 * Numeric cells use String's round-trip representation; null remains undefined.
 */
export function sensitivityToCSV(report) {
  if (!report || typeof report !== "object" || Array.isArray(report)
      || !report.input || typeof report.input !== "object"
      || Array.isArray(report.input)) {
    throw new TypeError("Pass a carbon-price sensitivity report with valid inputs.");
  }
  const rebuilt = buildCarbonPriceSensitivity(report.input);
  const boundary = rebuilt.breakEven;
  const trialHeaders = ["Carbon price (USD/tonne CO2e)", "Current input price"];
  const lines = [
    ["Carbon Commons carbon-price sensitivity"],
    ["App version", APP_VERSION],
    ["Scope", "Hypothetical operating cash flow before income tax; not a forecast, causal estimate or complete investment appraisal"],
    ["Period", "Annual operating metrics plus the selected investment horizon"],
    ["Timing", "Investment at year zero; constant annual net cash flows at each year end"],
    ["Currency", "Illustrative constant USD; no calendar-year calibration"],
    ["Discounting", "User-chosen annual real rate; no recommended rate or verified asset life"],
    ["Exclusions", "No inflation; salvage value; replacement costs; financing or income taxes"],
    ["Sensitivity", "Independent constant-price trials; only carbon price varies. The other eight inputs are held fixed; trials are not a time path or probability distribution"],
    ["Fixed price grid (USD/tonne CO2e)", FIXED_CARBON_PRICES.join(", ")],
    ["Trial selection", "Fixed grid plus the exact normalized current input carbon price; deduplicated by exact numeric equality and sorted numerically; no rounding or tolerance"],
    ["Current marker", '"Current input price" is true only for the exact normalized current input carbon price; false for every other trial'],
    ["Operating change sign", "Positive means recurring operating savings; negative means added recurring operating costs; both exclude carbon charges"],
    ["Not defined", "Payback requires a positive annual net cash effect; ratios or nonzero discounted amounts can also lack a finite representable value; dependent present-value totals remain undefined"],
    [],
    ["Original normalized inputs"],
    ...INPUT_FIELDS.map(([key, label]) => [label, rebuilt.input[key]]),
    [],
    ["Investment break-even carbon price"],
    ["Break-even status", boundary.status],
    ["Break-even reason", boundary.reason],
    ["Search minimum (USD/tonne CO2e)", boundary.range.min],
    ["Search maximum (USD/tonne CO2e)", boundary.range.max],
    ["Break-even interpretation", "Approximate numerical boundary for nonnegative NPV; only carbon price changes. No extrapolation beyond the supported range and no recommendation"],
    ["Search method", "Bounded bisection of nonnegative binary64 price encodings; a threshold retains adjacent negative and nonnegative model evaluations. Floating-point results are not an exact real-arithmetic root"],
    ["Search interior evaluations", boundary.searchProbes],
    ["Evidence", "Carbon price (USD/tonne CO2e)", "Annual net cash effect (USD/year)", "Net present value over selected period (USD at year zero)"],
    ...[
      ["Current input price", boundary.current],
      ["Search lower endpoint", boundary.lowerEndpoint],
      ["Search upper endpoint", boundary.upperEndpoint],
      ["Below break-even bracket", boundary.below],
      [boundary.status === "already_nonnegative" ? "Zero-price evidence (already nonnegative)" : "Nonnegative break-even estimate", boundary.threshold],
      ["Undefined calculation", boundary.undefinedPoint],
    ].filter(([, point]) => point != null).map(([label, point]) =>
      [label, point.carbonPrice, point.annualBenefit, point.netPresentValue]),
    [],
    ["Trial summaries"],
    [...trialHeaders, ...SUMMARY_FIELDS.map(([, label]) => label)],
    ...rebuilt.rows.map(({ carbonPrice, isCurrent, scenario }) => [
      carbonPrice, isCurrent,
      ...SUMMARY_FIELDS.map(([key]) => scenario[key]),
    ]),
    [],
    ["Annual ledgers for every independent trial; year zero included"],
    [...trialHeaders, ...LEDGER_FIELDS.map(([, label]) => label)],
    ...rebuilt.rows.flatMap(({ carbonPrice, isCurrent, scenario }) =>
      scenario.cashFlows.map((row) => [
        carbonPrice, isCurrent,
        ...LEDGER_FIELDS.map(([key]) => row[key]),
      ])),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
