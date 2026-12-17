/** Equal-rebate thresholds for the policy lab's synthetic households. */
import { calculateScenario, HOUSEHOLDS } from "./model.js";
import { APP_VERSION } from "./version.js";

const MEAN_BASELINE = HOUSEHOLDS.reduce((sum, h) => sum + h.baselineTonnes, 0)
  / HOUSEHOLDS.length;
const MIN_NORMAL = 2 ** -1022; // Smallest positive normal binary64 value.

function retainedAtShare(scenario, index, share) {
  if (scenario.averageTax < MIN_NORMAL) return null;
  const trial = calculateScenario({ ...scenario.input, rebateShare: share });
  const retained = trial.publicFundsPerHousehold;
  if (trial.households[index].net !== 0 || (share < 100 && retained === 0)) {
    return null;
  }
  return retained;
}

/**
 * At a positive price the common size, response and price factors cancel
 * from charge / average charge. Use the original baselines to avoid taking
 * a ratio of rounded cash flows. Status describes the mathematical share,
 * independently of tie normalization or underflow in the current transfer.
 */
export function buildRebateCoverage(input = {}) {
  const scenario = calculateScenario(input);
  const { averageTax, dividend, publicFundsPerHousehold } = scenario;
  const rows = HOUSEHOLDS.map(({ id, label, baselineTonnes }, index) => {
    const { tax, net } = scenario.households[index];
    const requiredShare = scenario.input.carbonPrice === 0
      ? null : 100 * baselineTonnes / MEAN_BASELINE;
    const status = requiredShare === null ? "no_charge"
      : requiredShare > 100 ? "above_limit" : "reachable";
    const retainedAtThreshold = status === "reachable"
      ? retainedAtShare(scenario, index, requiredShare) : null;
    return { id, label, baselineTonnes, tax, net, requiredShare, status, retainedAtThreshold };
  });
  return { input: scenario.input, averageTax, dividend, publicFundsPerHousehold, rows };
}

function retainedStatus(row) {
  if (row.status !== "reachable") return row.status;
  return row.retainedAtThreshold === null ? "precision_limit" : "available";
}

function csvCell(value) {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rebuild exclusively from validated inputs, ignoring editable results and labels. */
export function rebateCoverageToCSV(report) {
  const supplied = report && typeof report === "object" && !Array.isArray(report)
    && Object.hasOwn(report, "input") ? report.input : undefined;
  if (supplied === undefined) {
    throw new TypeError("Pass a rebate coverage report with valid inputs.");
  }
  const { input, averageTax, dividend, publicFundsPerHousehold, rows } = buildRebateCoverage(supplied);
  const lines = [
    ["Carbon Commons household rebate coverage"],
    ["App version", APP_VERSION],
    ["Scope", "Five synthetic, equally weighted households. Direct transfers only. No observed data, welfare estimates or policy recommendations."],
    ["Period", "One year in illustrative USD without calendar-year, inflation or exchange-rate calibration"],
    ["Input bounds", "Carbon price 0-200 USD/tonne CO2e, rebate share 0-100 percent, response 0-40 percent and household size 1-6 people."],
    ["Charge", "Carbon price times baseline tonnes times household size / 2.5 times (1 - reduction). Reduction is the smaller of 0.8 and response / 100 times carbon price / 100."],
    ["Equal dividend", "Average charge times the share of revenue returned / 100. Current net transfer equals dividend minus charge."],
    ["Required share", "At positive prices, 100 times unscaled household tonnes divided by mean unscaled tonnes. Price, size and response factors cancel."],
    ["Threshold status", "reachable means a share within 0 to 100 percent. above_limit needs more than all revenue. no_charge means a zero carbon price and no unique threshold."],
    ["Retained funds", "Each reachable row changes only the rebate share. Retained funds equal average charge minus the equal dividend at that threshold."],
    ["Numerical limits", "Binary64 arithmetic can round or underflow. Current net transfers use the model's relative tie tolerance. Threshold shares use the baseline ratio."],
    ["Missing values", "Blank numeric cells use the status in the next column. precision_limit means a subnormal average charge, failed model tie or underflow of positive retained funds."],
    ["Carbon price (USD/tonne CO2e)", input.carbonPrice],
    ["Revenue returned to households (percent)", input.rebateShare],
    ["Assumed reduction at USD 100 per tonne CO2e (percent)", input.response],
    ["Household size (people)", input.householdSize],
    ["Mean unscaled baseline emissions at 2.5 people (tonnes CO2e/year)", MEAN_BASELINE],
    ["Average carbon charge (USD/household/year)", averageTax],
    ["Equal dividend (USD/household/year)", dividend],
    ["Retained public funds (USD/household/year)", publicFundsPerHousehold],
    [],
    ["Household ID", "Household group", "Unscaled baseline emissions at 2.5 people (tonnes CO2e/year)",
      "Current carbon charge (USD/household/year)", "Current net transfer (USD/household/year)",
      "Required rebate share (percent)", "Threshold status",
      "Retained funds at threshold (USD/household/year)", "Retained funds status"],
    ...rows.map((row) => [
      row.id, row.label, row.baselineTonnes, row.tax, row.net, row.requiredShare,
      row.status, row.retainedAtThreshold, retainedStatus(row),
    ]),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
