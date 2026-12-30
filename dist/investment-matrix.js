/** Joint price and real-rate sensitivity for the hypothetical business investment. */
import { calculateBusiness } from "./business.js";
import { FIXED_CARBON_PRICES } from "./sensitivity.js";
import { APP_VERSION } from "./version.js";

export const FIXED_DISCOUNT_RATES = Object.freeze([0, 5, 10, 15, 20]);

function axis(fixed, current) {
  return [...new Set([...fixed, current])].sort((a, b) => a - b);
}

/** Classify the model's unrounded NPV, including near-zero and unavailable results. */
export function npvSign(value) {
  if (!Number.isFinite(value)) return "Not defined";
  if (value === 0) return "Zero";
  return value > 0 ? "Positive" : "Negative";
}

export function buildInvestmentMatrix(input = {}) {
  const normalized = calculateBusiness(input).input;
  const prices = axis(FIXED_CARBON_PRICES, normalized.carbonPrice);
  const rates = axis(FIXED_DISCOUNT_RATES, normalized.discountRate);
  const rows = rates.map((discountRate) => ({
    discountRate,
    cells: prices.map((carbonPrice) => {
      const { netPresentValue, annualBenefit, presentValueBenefits } =
        calculateBusiness({ ...normalized, carbonPrice, discountRate });
      return {
        carbonPrice,
        isCurrent: carbonPrice === normalized.carbonPrice && discountRate === normalized.discountRate,
        netPresentValue,
        annualBenefit,
        presentValueBenefits,
      };
    }),
  }));
  return { input: normalized, prices, rates, rows };
}

function csvCell(value) {
  const text = value === null ? "Not defined" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Recompute from the input snapshot. Caller-supplied rows and labels are untrusted. */
export function investmentMatrixToCSV(report) {
  const input = report?.input;
  if (!report || typeof report !== "object" || Array.isArray(report)
      || !input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Pass an investment matrix report with valid inputs.");
  }
  const { input: current, rows } = buildInvestmentMatrix(input);
  const lines = [
    ["Carbon Commons illustrative investment matrix"],
    ["App version", APP_VERSION],
    ["Scope", "Hypothetical operating cash flow before income tax. No forecast, probability or investment recommendation."],
    ["Timing", "Upfront investment at year zero and constant annual net cash flows at each year end"],
    ["Currency", "Illustrative constant USD with no calendar-year calibration"],
    ["Exclusions", "No inflation, salvage value, replacement costs, financing or income taxes"],
    ["Trials", "Each pair uses a constant carbon price and annual real discount rate. The other seven inputs stay fixed."],
    ["Grid assumptions", "Prices and rates are illustrative. No price or discount rate is recommended."],
    ["Fixed price grid (USD/tonne CO2e)", FIXED_CARBON_PRICES.join(", ")],
    ["Fixed annual real rate grid (percent)", FIXED_DISCOUNT_RATES.join(", ")],
    ["Current input pair", "Each axis includes its exact current input once. Only their intersection is marked true."],
    ["NPV sign", "Positive, Zero or Negative compares the unrounded model result with zero."],
    ["Precision", "The model calculates NPV separately to preserve small differences. Subtracting the investment from the exported present value can give a slightly different result near zero."],
    ["Not defined", "A nonzero discounted amount could not be represented. Its present value total and NPV are unavailable."],
    [],
    ["Original normalized inputs"],
    ["Annual revenue (USD/year)", current.revenue],
    ["Annual operating cost before carbon charge (USD/year)", current.operatingCost],
    ["Baseline emissions (tonnes CO2e/year)", current.annualTonnes],
    ["Current input carbon price (USD/tonne CO2e)", current.carbonPrice],
    ["Assumed emissions reduction (percent)", current.reductionPercent],
    ["Upfront investment (USD)", current.investment],
    ["Annual operating change excluding carbon charge (USD/year, positive savings or negative added cost)", current.annualSavings],
    ["Analysis period (years)", current.horizonYears],
    ["Current input annual real discount rate (percent)", current.discountRate],
    [],
    ["Investment matrix"],
    [
      "Annual real discount rate (percent)", "Carbon price (USD/tonne CO2e)", "Current input pair",
      "Annual net cash effect (USD/year)", "Present value of year-end net cash flows (USD at year zero)",
      "Net present value over selected period (USD at year zero)", "NPV sign",
    ],
    ...rows.flatMap(({ discountRate, cells }) => cells.map((cell) => [
      discountRate, cell.carbonPrice, cell.isCurrent, cell.annualBenefit,
      cell.presentValueBenefits, cell.netPresentValue, npvSign(cell.netPresentValue),
    ])),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
