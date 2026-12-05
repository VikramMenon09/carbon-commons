/** Independent price trials of the existing synthetic household accounting model. */
import { calculateScenario, HOUSEHOLDS } from "./model.js";
import { APP_VERSION } from "./version.js";

export const POLICY_CARBON_PRICES = Object.freeze([0, 25, 50, 100, 150, 200]);

/**
 * Delegate defaults and validation to calculateScenario. Only carbonPrice varies;
 * rebateShare, response and householdSize remain fixed. Each trial has its own
 * input and result records. Exact numeric equality deduplicates the current price.
 */
export function buildPolicyPriceSensitivity(input = {}) {
  const normalized = calculateScenario(input).input;
  const prices = [...new Set([...POLICY_CARBON_PRICES, normalized.carbonPrice])]
    .sort((a, b) => a - b);
  return {
    input: { ...normalized },
    prices,
    rows: prices.map((carbonPrice) => ({
      carbonPrice,
      isCurrent: carbonPrice === normalized.carbonPrice,
      scenario: calculateScenario({ ...normalized, carbonPrice }),
    })),
  };
}

const INPUT_FIELDS = [
  ["carbonPrice", "Current input carbon price (USD/tonne CO2e)"],
  ["rebateShare", "Revenue returned to households (percent)"],
  ["response", "Assumed reduction at USD 100 per tonne CO2e (percent)"],
  ["householdSize", "Household size (people)"],
];

const SUMMARY_FIELDS = [
  ["reductionRate", "Assumed emissions reduction (fraction)"],
  ["baselineTonnes", "Average baseline emissions (tonnes CO2e/household/year)"],
  ["afterTonnes", "Average remaining emissions (tonnes CO2e/household/year)"],
  ["avoidedTonnes", "Average avoided emissions (tonnes CO2e/household/year)"],
  ["averageTax", "Average carbon charge (illustrative USD/household/year)"],
  ["dividend", "Equal dividend (illustrative USD/household/year)"],
  ["publicFundsPerHousehold", "Retained public funds (illustrative USD/household/year)"],
  ["winners", "Groups with nonnegative direct transfer at positive price (count)"],
];

const TOTAL_FIELDS = [
  ["householdCount", "Representative households (count)"],
  ["baselineTonnes", "Total baseline emissions (tonnes CO2e/year)"],
  ["afterTonnes", "Total remaining emissions (tonnes CO2e/year)"],
  ["avoidedTonnes", "Total avoided emissions (tonnes CO2e/year)"],
  ["tax", "Total carbon charges (illustrative USD/year)"],
  ["dividends", "Total dividends (illustrative USD/year)"],
  ["publicFunds", "Total retained public funds (illustrative USD/year)"],
  ["netHouseholds", "Total household net transfers (illustrative USD/year)"],
  ["budgetBalance", "Budget balance: charges minus dividends minus public funds (illustrative USD/year)"],
];

const HOUSEHOLD_FIELDS = [
  ["id", "Household ID"],
  ["label", "Household group"],
  ["income", "Annual income (illustrative USD/year)"],
  ["baselineTonnes", "Size-adjusted baseline emissions (tonnes CO2e/year)"],
  ["afterTonnes", "Remaining emissions (tonnes CO2e/year)"],
  ["avoidedTonnes", "Avoided emissions (tonnes CO2e/year)"],
  ["tax", "Carbon charge (illustrative USD/year)"],
  ["dividend", "Equal dividend (illustrative USD/year)"],
  ["net", "Net transfer (illustrative USD/year)"],
  ["netShareIncome", "Net transfer (percent of income)"],
];

function csvCell(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Rebuild from report.input, ignoring editable rows, prices, results and labels.
 * Numbers use String's round-trip representation without display rounding.
 */
export function policySensitivityToCSV(report) {
  if (!report || typeof report !== "object" || Array.isArray(report)
      || !report.input || typeof report.input !== "object"
      || Array.isArray(report.input)) {
    throw new TypeError("Pass a policy-price sensitivity report with valid inputs.");
  }
  const rebuilt = buildPolicyPriceSensitivity(report.input);
  const trialHeaders = ["Carbon price (USD/tonne CO2e)", "Current input price"];
  const lines = [
    ["Carbon Commons policy carbon-price sensitivity"],
    ["App version", APP_VERSION],
    ["Scope", "Synthetic illustrative household accounting; not observed data, a forecast, a causal estimate or a welfare analysis"],
    ["Period", "One year for every independent trial; no calendar-year calibration"],
    ["Currency", "Illustrative USD; no inflation or exchange-rate adjustment"],
    ["Emissions", "Annual tonnes CO2e; all modeled emissions are assumed covered by the charge"],
    ["Sensitivity", "Only carbon price varies; rebate share, response and household size remain fixed. Independent trials are not a time path, probability distribution or search for an optimum"],
    ["Response assumption", "A user-chosen percent reduction at USD 100/tonne CO2e; not an estimated elasticity. Reduction is capped at 80 percent"],
    ["Revenue interpretation", "A higher price can lower collected revenue as the assumed response shrinks the remaining emissions tax base"],
    ["Household weighting", "Five synthetic groups with equal weight 0.2 each; within-group variation is omitted"],
    ["Baseline scaling", "The original baseline below is unscaled at 2.5 people; each trial scales emissions by householdSize / 2.5. Income is fixed and the equal dividend is per household"],
    ["Totals scope", "Totals sum five representative households; they are not national totals"],
    ["Transfer interpretation", "Net transfer is dividend minus carbon charge; a nonnegative transfer is not a welfare gain. The nonnegative-group count is zero at zero price"],
    ["Exclusions", "No abatement costs; changes in wages or other prices; employment effects; environmental benefits; within-group variation; or additional effects of retained public funds"],
    ["Supported input bounds", "Carbon price 0-200 USD/tonne CO2e; rebate share 0-100 percent; response 0-40 percent; household size 1-6 people"],
    ["Numerical limits", "JavaScript binary64 arithmetic; tiny modeled effects may underflow and accounting identities may contain rounding error. Numeric cells preserve representable values; results are not exact real arithmetic"],
    ["Fixed price grid (USD/tonne CO2e)", POLICY_CARBON_PRICES.join(", ")],
    ["Trial selection", "Fixed grid plus the exact normalized current input carbon price; deduplicated by exact numeric equality and sorted numerically; no rounding or tolerance"],
    ["Current marker", '"Current input price" is true only for the exact normalized current input carbon price; false for every other trial. Positive and negative zero denote the same numerical price'],
    [],
    ["Original normalized inputs"],
    ...INPUT_FIELDS.map(([key, label]) => [label, rebuilt.input[key]]),
    [],
    ["Synthetic baseline households (unscaled at 2.5 people)"],
    ["Household ID", "Household group", "Annual income (illustrative USD/year)",
      "Unscaled baseline emissions at 2.5 people (tonnes CO2e/year)", "Household weight (fraction)"],
    ...HOUSEHOLDS.map((household) => [household.id, household.label,
      household.income, household.baselineTonnes, 1 / HOUSEHOLDS.length]),
    [],
    ["Trial summaries"],
    [...trialHeaders, ...SUMMARY_FIELDS.map(([, label]) => label)],
    ...rebuilt.rows.map(({ carbonPrice, isCurrent, scenario }) => [
      carbonPrice, isCurrent, ...SUMMARY_FIELDS.map(([key]) => scenario[key]),
    ]),
    [],
    ["Trial totals (five representative households)"],
    [...trialHeaders, ...TOTAL_FIELDS.map(([, label]) => label)],
    ...rebuilt.rows.map(({ carbonPrice, isCurrent, scenario }) => [
      carbonPrice, isCurrent, ...TOTAL_FIELDS.map(([key]) => scenario.totals[key]),
    ]),
    [],
    ["Household ledgers for every independent trial"],
    [...trialHeaders, ...HOUSEHOLD_FIELDS.map(([, label]) => label)],
    ...rebuilt.rows.flatMap(({ carbonPrice, isCurrent, scenario }) =>
      scenario.households.map((household) => [
        carbonPrice, isCurrent, ...HOUSEHOLD_FIELDS.map(([key]) => household[key]),
      ])),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
