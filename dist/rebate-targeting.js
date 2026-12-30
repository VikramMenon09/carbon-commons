/** Compare who receives the same annual rebate budget in the synthetic policy lab. */
import { calculateScenario, HOUSEHOLDS, netTransfer } from "./model.js";
import { APP_VERSION } from "./version.js";

const MIN_NORMAL = 2 ** -1022;

function makePlan(scenario, eligibleCount) {
  const { households, dividend, totals } = scenario;
  const universal = eligibleCount === households.length;
  // Reuse the reference exactly. Summing five equal payments and dividing
  // again can shift the original dividend by a floating-point rounding step.
  const payment = universal ? dividend : totals.dividends / eligibleCount;
  const rows = households.map((household, index) => {
    const { id, label, income, tax, net: universalNet } = household;
    const eligible = index < eligibleCount;
    const received = eligible ? payment : 0;
    const net = universal ? universalNet : netTransfer(received, tax);
    return {
      id, label, income, tax, eligible, universalNet,
      payment: received,
      net,
      netShareIncome: universal ? household.netShareIncome : (net / income) * 100,
      // The common charge cancels. Subtracting two rounded net transfers
      // instead would erase small changes when the charge is much larger.
      change: received - dividend,
    };
  });
  return { eligibleCount, payment, rows };
}

function limitedPrecision(scenario, plans) {
  const { input, dividend, publicFundsPerHousehold, households } = scenario;
  if (input.carbonPrice === 0) return false;
  const rebates = input.rebateShare > 0;
  if (rebates && (input.rebateShare / 100 < MIN_NORMAL || dividend < MIN_NORMAL)) return true;
  if (input.rebateShare < 100 && publicFundsPerHousehold < MIN_NORMAL) return true;
  if (households.some(({ tax }) => tax < MIN_NORMAL)) return true;

  return plans.some(({ eligibleCount, rows }) => rows.some(({ net, income, change }) => {
    // A real tie is allowed. Otherwise the ratio used before scaling to
    // percent must be normal, which also guarantees a normal money amount.
    if (net !== 0 && Math.abs(net / income) < MIN_NORMAL) return true;
    // With positive rebates every targeted plan changes every payment.
    return rebates && eligibleCount < households.length && Math.abs(change) < MIN_NORMAL;
  }));
}

function comparePlans(scenario) {
  const { input, totals, dividend, households } = scenario;
  // The policy model orders its equally weighted households by rising income.
  const plans = households.map((_, index) => makePlan(scenario, index + 1));
  const limited = limitedPrecision(scenario, plans);
  if (limited) {
    for (const plan of plans.slice(0, -1)) {
      plan.payment = null;
      for (const row of plan.rows) {
        row.payment = row.net = row.netShareIncome = row.change = null;
      }
    }
  }
  return {
    input,
    budget: totals.dividends,
    publicFunds: totals.publicFunds,
    totalTax: totals.tax,
    universalPayment: dividend,
    status: limited ? "precision_limit" : "available",
    plans,
  };
}

export function buildRebateTargeting(input = {}) {
  return comparePlans(calculateScenario(input));
}

function csvCell(value) {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Only normalized policy inputs and model-owned labels reach the file. */
export function rebateTargetingToCSV(report) {
  const supplied = report && typeof report === "object" && !Array.isArray(report)
    && Object.hasOwn(report, "input") ? report.input : undefined;
  if (supplied === undefined) {
    throw new TypeError("Pass a rebate targeting report with valid inputs.");
  }
  const scenario = calculateScenario(supplied);
  const { input, budget, publicFunds, totalTax, universalPayment, status, plans } = comparePlans(scenario);
  const lines = [
    ["Carbon Commons household rebate targeting"],
    ["App version", APP_VERSION],
    ["Scope", "Five synthetic, equally weighted households ordered by income. Direct transfers only. No observed data, welfare estimates or policy recommendations."],
    ["Period", "One year in illustrative USD without calendar-year, inflation or exchange-rate calibration"],
    ["Source", "Carbon Commons policy model assumptions (docs/METHODOLOGY.md). Each household has weight 0.2. Totals sum all five households."],
    ["Unscaled baseline emissions at 2.5 people (tonnes CO2e/year)", HOUSEHOLDS.map((h) => h.id + " " + h.baselineTonnes).join(", ")],
    ["Charge", "Scale baseline emissions by household size / 2.5. Reduce by the smaller of 0.8 and response / 100 times price / 100. Multiply remaining tonnes by carbon price."],
    ["Reference", "All five households receive the average charge times the rebate share / 100. Public funds retain the remainder of total charges."],
    ["Eligibility", "The lowest-income groups up to the selected count split the total reference rebate budget equally. Other groups receive zero. Charges and emissions stay fixed."],
    ["Net transfer", "Payment minus charge. Net as a percent of income equals 100 times net divided by annual income."],
    ["Change", "Payment minus universal payment. Positive means a larger transfer. Each count is a separate plan."],
    ["Numerical limits", "Binary64 totals may differ by rounding. Net transfers within 8 machine epsilons times the larger of payment and charge are treated as zero."],
    ["Comparison status", status],
    ["Missing values", "available includes all plans. precision_limit flags subnormal values or underflow in charges, rebates, retained funds, changes or income ratios. Alternative results are blank. The original model values remain visible."],
    ["Carbon price (USD/tonne CO2e)", input.carbonPrice],
    ["Revenue returned to households (percent)", input.rebateShare],
    ["Assumed reduction at USD 100 per tonne CO2e (percent)", input.response],
    ["Household size (people)", input.householdSize],
    ["Scenario reduction (fraction)", scenario.reductionRate],
    ["Total carbon charges (USD/year)", totalTax],
    ["Total rebate budget (USD/year)", budget],
    ["Total retained public funds (USD/year)", publicFunds],
    ["Universal payment (USD/household/year)", universalPayment],
    [],
    [
      "Eligible groups (count)", "Household ID", "Household group", "Annual income (USD/year)",
      "Size-adjusted baseline emissions (tonnes CO2e/year)", "Remaining emissions (tonnes CO2e/year)",
      "Carbon charge (USD/year)", "Universal payment (USD/year)", "Universal net transfer (USD/year)",
      "Eligible", "Plan payment (USD/year)", "Plan net transfer (USD/year)",
      "Plan net transfer (percent of income)", "Change from universal payment (USD/year)", "Comparison status",
    ],
    ...plans.flatMap(({ eligibleCount, rows }) => rows.map((row, index) => {
      const h = scenario.households[index];
      return [
        eligibleCount, row.id, row.label, row.income, h.baselineTonnes, h.afterTonnes,
        row.tax, universalPayment, row.universalNet, row.eligible, row.payment, row.net,
        row.netShareIncome, row.change, status,
      ];
    })),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
