/** Self-contained, exact-data reports from validated scenario inputs. */
import { calculateBusiness } from "./business.js";
import { calculateScenario, HOUSEHOLDS } from "./model.js";
import { buildHash } from "./state.js";
import { APP_VERSION } from "./version.js";
import { investmentRecovery } from "./recovery.js";

const LIVE_LAB = "https://vikrammenon09.github.io/carbon-commons/";
const METHODOLOGY =
  "https://github.com/VikramMenon09/carbon-commons/blob/main/docs/METHODOLOGY.md";

const escapeHTML = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const exact = (value) => (value === null ? "Not defined" : String(value));

function tableHTML(id, caption, headers, rows, wide = false) {
  return `<div class="table-region" role="region" tabindex="0" aria-labelledby="${escapeHTML(id)}-caption">
<table id="${escapeHTML(id)}"${wide ? ' class="wide-table"' : ""}>
<caption id="${escapeHTML(id)}-caption">${escapeHTML(caption)}</caption>
<thead><tr>${headers.map((header) => `<th scope="col">${escapeHTML(header)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((row) => `<tr>${row.map((value, index) => index === 0
    ? `<th scope="row">${escapeHTML(exact(value))}</th>`
    : `<td>${escapeHTML(exact(value))}</td>`).join("")}</tr>`).join("\n")}</tbody>
</table>
</div>`;
}

const BUSINESS_INPUTS = [
  ["revenue", "Annual revenue (USD/year)"],
  ["operatingCost", "Annual operating cost before carbon charge (USD/year)"],
  ["annualTonnes", "Baseline emissions (tonnes CO2e/year)"],
  ["carbonPrice", "Carbon price (USD/tonne CO2e)"],
  ["reductionPercent", "Assumed emissions reduction (percent)"],
  ["investment", "Upfront investment (USD)"],
  ["annualSavings", "Annual operating change: savings (+) or added costs (-) excluding carbon charge (USD/year)"],
  ["horizonYears", "Analysis period (years)"],
  ["discountRate", "Annual real discount rate (percent)"],
];
const BUSINESS_OUTCOMES = [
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
const CASH_FLOW_COLUMNS = [
  ["year", "Year"],
  ["cashFlow", "Cash flow (USD)"],
  ["discountFactor", "Discount factor (fraction)"],
  ["presentValue", "Present value (USD at year zero)"],
  ["cumulativeCashFlow", "Cumulative cash flow (USD)"],
  ["cumulativePresentValue", "Cumulative present value (USD at year zero)"],
];
const POLICY_INPUTS = [
  ["carbonPrice", "Carbon price (USD/tonne CO2e)"],
  ["rebateShare", "Revenue returned to households (percent)"],
  ["response", "Assumed emissions reduction at USD 100/tonne CO2e (percent)"],
  ["householdSize", "Common household size (people)"],
];
const POLICY_SUMMARY = [
  ["reductionRate", "Scenario emissions reduction (fraction)"],
  ["baselineTonnes", "Average baseline emissions (tonnes CO2e/household/year)"],
  ["afterTonnes", "Average scenario emissions (tonnes CO2e/household/year)"],
  ["avoidedTonnes", "Average avoided emissions (tonnes CO2e/household/year)"],
  ["averageTax", "Average carbon charge (USD/household/year)"],
  ["dividend", "Equal household rebate (USD/household/year)"],
  ["publicFundsPerHousehold", "Retained public funds (USD/household/year)"],
  ["winners", "Groups with a non-negative direct net transfer at a positive price (count)"],
];
const POLICY_TOTALS = [
  ["householdCount", "Representative households (count)"],
  ["baselineTonnes", "Total baseline emissions (tonnes CO2e/year)"],
  ["afterTonnes", "Total scenario emissions (tonnes CO2e/year)"],
  ["avoidedTonnes", "Total avoided emissions (tonnes CO2e/year)"],
  ["tax", "Total carbon charges (USD/year)"],
  ["dividends", "Total household rebates (USD/year)"],
  ["publicFunds", "Total retained public funds (USD/year)"],
  ["netHouseholds", "Total household net transfers (USD/year)"],
  ["budgetBalance", "Budget balance: charges minus rebates minus public funds (USD/year)"],
];
const HOUSEHOLD_LEDGER = [
  ["id", "Household ID"],
  ["label", "Household group"],
  ["income", "Annual income (USD/year)"],
  ["baselineTonnes", "Size-adjusted baseline emissions (tonnes CO2e/year)"],
  ["afterTonnes", "Scenario emissions (tonnes CO2e/year)"],
  ["avoidedTonnes", "Avoided emissions (tonnes CO2e/year)"],
  ["tax", "Annual carbon charge (USD/year)"],
  ["dividend", "Annual household rebate (USD/year)"],
  ["net", "Annual direct net transfer (USD/year)"],
  ["netShareIncome", "Net transfer as a share of income (percent)"],
];
const fieldRows = (fields, values) => fields.map(([key, label]) => [label, values[key]]);

function businessBody(result) {
  const recovery = investmentRecovery(result);
  const recoveryFields = [
    ["status", "Recovery status"], ["year", "Recovery year — year end"],
    ["previousYear", "Previous year"], ["previousBalance", "Previous cumulative balance"],
    ["balance", "Cumulative balance at recovery"], ["finalBalance", "Final cumulative balance"],
  ];
  const recoveryRows = recoveryFields.map(([key, label]) => [label,
    ...["discounted", "undiscounted"].map((basis) => {
      const value = recovery[basis][key];
      return value === null && key !== "finalBalance" ? "Not reported" : value;
    }),
  ]);
  return `<section aria-labelledby="scope-heading">
<h2 id="scope-heading">Scope and timing</h2>
<p>Annual operating cash flow is before income tax. The investment occurs at year zero, followed by constant signed net cash flows at each year end over the selected analysis period. The user-chosen discount rate is a real annual rate; no rate or asset life is recommended.</p>
<p>The operating-change input is positive for savings and negative for added recurring costs, excluding carbon charges. Adding the avoided carbon charge gives the annual net cash effect; a negative result is retained as a loss. Simple payback is not defined when that net effect is zero or negative, even with zero upfront cost.</p>
<p>Revenue and the baseline operating-cost input stay fixed. This simplified scenario excludes inflation, financing, income taxes, salvage value, replacements and implementation risk. Simple payback ignores discounting and is separate from net present value.</p>
</section>
<section aria-labelledby="inputs-heading">
<h2 id="inputs-heading">Assumptions</h2>
${tableHTML("business-inputs", "Business inputs — exact values", ["Assumption and unit", "Value"], fieldRows(BUSINESS_INPUTS, result.input))}
</section>
<section aria-labelledby="outcomes-heading">
<h2 id="outcomes-heading">Modeled outcomes</h2>
${tableHTML("business-outcomes", "Business outcomes — exact values", ["Outcome and unit", "Value"], fieldRows(BUSINESS_OUTCOMES, result))}
</section>
<section aria-labelledby="cash-flows-heading">
<h2 id="cash-flows-heading">Complete investment ledger</h2>
<p>Year zero contains the upfront investment. Later rows contain signed year-end net cash flows. Cumulative values include the upfront investment exactly once. A nonzero discounted flow too small for the calculation to represent stays Not defined, together with its dependent present-value totals; zero remains a defined value.</p>
${tableHTML("business-cash-flows", "Annual cash flows — every year from zero through the selected period", CASH_FLOW_COLUMNS.map(([, label]) => label), result.cashFlows.map((row) => CASH_FLOW_COLUMNS.map(([key]) => row[key])), true)}
</section>
<section aria-labelledby="recovery-heading">
<h2 id="recovery-heading">Upfront cost recovery</h2>
<p>The first nonnegative cumulative balance at a year end is reported at the ledger's calculation precision. Near zero, rounding can change the reported year. Year-end cash flows are not interpolated into a fractional payback time. Discounted balances are illustrative USD at year zero; undiscounted balances are illustrative constant USD.</p>
${tableHTML("business-recovery", "Upfront cost recovery — existing ledger evidence", ["Field", "Discounted", "Undiscounted"], recoveryRows)}
<p><strong>recovered</strong> supplies the first recovery year and adjacent balances. <strong>not_recovered</strong> means no crossing within the selected period, not a claim about later years. <strong>no_upfront_cost</strong> means there is no upfront outlay to recover; later cash flows may still be negative. <strong>not_defined</strong> means a required cumulative balance was unrepresentable before a crossing could be established.</p>
<p>Not reported marks absent crossing fields. A Not defined final balance is distinct from zero; a crossing identified before a later unrepresentable balance remains reported. A recovery year does not establish investment suitability or rank alternatives.</p>
</section>`;
}

function policyBody(result) {
  return `<section aria-labelledby="scope-heading">
<h2 id="scope-heading">Scope and interpretation</h2>
<p>Five synthetic, equally weighted representative households each stand for 20% of this toy population. They are not measured income quintiles. All use the same household size. Emissions scale with that size; incomes stay fixed. The equal rebate is per household, not per person.</p>
<p>The response input is an assumed reduction at USD 100 per tonne CO2e, not an estimated elasticity. Charges apply to remaining emissions. Retained public funds are a budget residual with no additional emissions or welfare benefit assigned. Direct net transfers omit abatement costs, changed consumption, wages, prices, employment and environmental benefits.</p>
</section>
<section aria-labelledby="inputs-heading">
<h2 id="inputs-heading">Assumptions</h2>
${tableHTML("policy-inputs", "Policy inputs — exact values", ["Assumption and unit", "Value"], fieldRows(POLICY_INPUTS, result.input))}
</section>
<section aria-labelledby="outcomes-heading">
<h2 id="outcomes-heading">Modeled annual outcomes</h2>
${tableHTML("policy-summary", "Policy summary — exact values", ["Outcome and unit", "Value"], fieldRows(POLICY_SUMMARY, result))}
<p>The reduction is reported as a fraction. The group count is zero at a zero carbon price; a non-negative direct transfer does not establish a welfare gain.</p>
${tableHTML("policy-budget", "Budget and emissions totals — all five representative households", ["Total and unit", "Value"], fieldRows(POLICY_TOTALS, result.totals))}
<p>These totals cover only the five representative households; they are not population or national totals.</p>
</section>
<section aria-labelledby="definitions-heading">
<h2 id="definitions-heading">Synthetic household definitions</h2>
<p>These unscaled source definitions use 2.5 people per household. The calculated ledgers below apply the selected household size. Colors are presentation only and carry no model data.</p>
${tableHTML("policy-household-definitions", "Source households — unscaled baseline at 2.5 people each", ["Household ID", "Household group", "Annual income (USD/year)", "Baseline emissions (tonnes CO2e/year)"], HOUSEHOLDS.map((household) => [household.id, household.label, household.income, household.baselineTonnes]), true)}
</section>
<section aria-labelledby="households-heading">
<h2 id="households-heading">Complete household ledgers</h2>
${result.households.map((household) => `<section class="household" aria-labelledby="household-${escapeHTML(household.id)}-heading">
<h3 id="household-${escapeHTML(household.id)}-heading">${escapeHTML(household.label)}</h3>
${tableHTML(`policy-household-${household.id}`, `${household.label} — exact annual ledger`, ["Field and unit", "Value"], fieldRows(HOUSEHOLD_LEDGER, household))}
</section>`).join("\n")}
</section>`;
}

/** Recompute from numeric inputs; unknown fields and caller-supplied results are ignored. */
export function scenarioReportHTML(mode, input = {}) {
  if (mode !== "business" && mode !== "policy") {
    throw new RangeError('Report mode must be "business" or "policy".');
  }
  const result = mode === "business" ? calculateBusiness(input) : calculateScenario(input);
  const title = mode === "business" ? "Business scenario report" : "Policy scenario report";
  const scenarioURL = `${LIVE_LAB}${buildHash(mode, result.input)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escapeHTML(title)} | Carbon Commons</title>
<style>
:root { color-scheme: light; color: #292b25; background: #f3f0e8; font-family: Georgia, "Times New Roman", serif; font-size: 16px; line-height: 1.55; }
* { box-sizing: border-box; }
body { margin: 0; }
main { width: min(100%, 62rem); margin: 0 auto; padding: 3rem clamp(1rem, 5vw, 4rem); background: #fffdf7; }
header { border-top: .3rem solid #52674b; border-bottom: 1px solid #c8cbbd; padding: 1.5rem 0; margin-bottom: 2rem; }
.brand, .version, caption, th, td, .report-notes, footer { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.brand { margin: 0; text-transform: uppercase; letter-spacing: .12em; font-size: .8rem; font-weight: 700; color: #52674b; }
h1 { font-size: clamp(2rem, 5vw, 3rem); line-height: 1.12; font-weight: 400; margin: .8rem 0 1rem; }
h2 { margin: 2rem 0 .75rem; font-size: 1.5rem; font-weight: 400; }
h3 { margin: 1.4rem 0 .5rem; font-size: 1.15rem; }
p { margin: .7rem 0; }
.version { font-size: .9rem; color: #50554a; }
.report-notes { padding: 1rem 1.2rem; border: 1px solid #c8cbbd; border-radius: .6rem; background: #f3f4ec; font-size: .9rem; }
.table-region { max-width: 100%; overflow-x: auto; margin: 1rem 0; border: 1px solid #c8cbbd; border-radius: .3rem; }
.table-region:focus-visible { outline: 3px solid #52674b; outline-offset: 3px; }
table { border-collapse: collapse; width: 100%; table-layout: fixed; }
caption { text-align: left; padding: .8rem; background: #e9ede1; font-size: .9rem; font-weight: 700; }
th, td { text-align: left; vertical-align: top; padding: .65rem .8rem; border-bottom: 1px solid #dcded3; overflow-wrap: anywhere; font-size: .95rem; }
thead th { background: #f1f2eb; font-size: .82rem; }
tbody th { font-weight: 500; width: 62%; }
td { font-variant-numeric: tabular-nums; }
tbody tr:last-child > * { border-bottom: 0; }
table:not(.wide-table) th:first-child { width: 62%; }
.wide-table { min-width: 40rem; }
.wide-table th:first-child { width: 12%; }
footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #c8cbbd; font-size: .9rem; }
footer ul { padding-left: 1.2rem; }
footer li { margin: .7rem 0; }
a { color: #294f39; text-underline-offset: .15em; overflow-wrap: anywhere; }
.link-address { display: block; margin-top: .2rem; font-size: .8rem; overflow-wrap: anywhere; }
@media (max-width: 420px) {
  main { padding: 1.25rem 1rem; }
  th, td { padding: .55rem; }
  table:not(.wide-table) th:first-child { width: 57%; }
  .report-notes { padding: .8rem; }
}
@media print {
  @page { margin: 15mm; }
  :root { background: white; color: black; font-size: 11pt; }
  main { width: auto; max-width: none; margin: 0; padding: 0; background: white; }
  header { margin-bottom: 1rem; padding: 1rem 0; }
  h1 { font-size: 26pt; }
  h2 { font-size: 17pt; margin-top: 1.4rem; }
  h3 { font-size: 13pt; }
  h1, h2, h3, caption { break-after: avoid; page-break-after: avoid; }
  .report-notes { background: white; }
  .table-region { overflow: visible; max-width: none; border-radius: 0; }
  .table-region:focus-visible { outline: none; }
  .wide-table { min-width: 0; width: 100%; }
  #policy-household-definitions th:first-child { width: 16%; }
  .household { break-inside: avoid; page-break-inside: avoid; }
  th, td { padding: .4rem; font-size: 10pt; overflow-wrap: anywhere; }
  thead { display: table-header-group; }
  thead th, caption { font-size: 10pt; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  a { color: black; }
  footer { font-size: 9pt; }
  .link-address { font-size: 9pt; }
}
</style>
</head>
<body>
<main>
<header>
<p class="brand">Carbon Commons</p>
<h1>${escapeHTML(title)}</h1>
<p>Hypothetical educational scenario. These are model calculations, not measured data, a forecast, a welfare estimate or investment advice.</p>
<p class="version">App version: ${escapeHTML(APP_VERSION)}</p>
</header>
<aside class="report-notes" aria-label="Units, precision and printing">
<p>Money is illustrative constant USD with no calendar-year calibration, inflation adjustment or exchange-rate conversion. Operating and household quantities are annual. CO2e means carbon dioxide equivalent.</p>
<p>Every data table retains the model's exact round-trip decimal values, including scientific notation. <strong>Not defined</strong> means ${mode === "business" ? "simple payback lacks a positive annual net cash effect, or a calculated value is not finitely representable" : "no finite representable value"}; it is distinct from zero. Minor accounting differences can reflect floating-point precision.</p>
<p>This self-contained report opens offline. Use your browser's Print command to print it or save a PDF. Wide tables can be scrolled horizontally by keyboard when focused.</p>
</aside>
${mode === "business" ? businessBody(result) : policyBody(result)}
<footer aria-labelledby="reproduce-heading">
<h2 id="reproduce-heading">Reproduce and interpret</h2>
<p>The report is recomputed from the assumptions shown above. The following links require an internet connection; the report itself needs none. The scenario link includes its numerical assumptions.</p>
<ul>
<li><a href="${escapeHTML(scenarioURL)}" rel="noreferrer">Reopen this scenario in the online lab</a><span class="link-address">${escapeHTML(scenarioURL)}</span></li>
<li><a href="${escapeHTML(METHODOLOGY)}" rel="noreferrer">Read the methodology online</a><span class="link-address">${escapeHTML(METHODOLOGY)}</span></li>
</ul>
</footer>
</main>
</body>
</html>
`;
}
