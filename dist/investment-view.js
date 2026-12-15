/** Presentation for the validated business cash-flow ledger. */
import { cash, inputNumber, money, signedMoney } from "./format.js";
import { investmentRecovery } from "./recovery.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const amount = (value) => value === null ? "Not defined" : literal(money(value));
const signed = (value) => value === null ? "Not defined" : literal(signedMoney(value));
// Keep large totals readable on phones; the ledger keeps non-compact amounts; CSV retains calculation precision.
const summaryAmount = (value) => value !== null && Math.abs(value) >= 1e9 ? literal(cash(value)) : amount(value);
const summarySigned = (value) => value !== null && Math.abs(value) >= 1e9
  ? literal(`${value > 0 ? "+" : "−"}${cash(Math.abs(value))}`) : signed(value);

function recoveryMarkup(result) {
  const recovery = investmentRecovery(result);
  const card = (basis, label) => {
    const point = recovery[basis];
    const title = point.status === "recovered" ? `End of year ${point.year}`
      : point.status === "no_upfront_cost" ? "No upfront cost"
        : point.status === "not_defined" ? "Not defined" : "Not reached";
    const note = point.status === "recovered"
      ? `Balance moves from ${summarySigned(point.previousBalance)} at year ${point.previousYear} to ${summarySigned(point.balance)} at year ${point.year}.`
      : point.status === "no_upfront_cost"
        ? "There is no upfront outlay to recover. Future net cash flows can still be negative."
        : point.status === "not_defined"
          ? "A required cumulative balance cannot be represented; no recovery year is reported."
          : `No nonnegative year-end balance within the selected ${result.input.horizonYears}-year period. Final balance: ${summarySigned(point.finalBalance)}.`;
    return `<div><p>${label}</p><strong data-investment-result="recovery-${basis}" data-recovery-status="${point.status}">${title}</strong><span>${note}</span></div>`;
  };
  return `<h4>Upfront cost recovery</h4><div class="investment-summary" role="group" aria-label="Upfront cost recovery">${card("discounted", "With discounting · USD at year zero")}${card("undiscounted", "Without discounting · USD")}</div><p class="investment-limit">First nonnegative cumulative balance at a year end, using the ledger at calculation precision. Near zero, rounding can change the reported year. Cash flows arrive at year ends; this does not interpolate a fractional payback time or establish investment suitability. Export CSV and Export report retain the crossing balances and status.</p>`;
}

function cashFlowChart(result) {
  const rows = result.cashFlows;
  const values = rows.flatMap((row) => [row.cumulativeCashFlow, row.cumulativePresentValue])
    .filter((value) => value !== null);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = high - low || 1;
  const bottom = low - span * 0.08;
  const top = high + span * 0.12;
  const x = (year) => 85 + (year / result.input.horizonYears) * 490;
  const y = (value) => 185 - ((value - bottom) / (top - bottom)) * 160;
  const path = (key) => rows.filter((row) => row[key] !== null)
    .map((row, index) => `${index ? "L" : "M"} ${x(row.year)} ${y(row[key])}`).join(" ");
  const ticks = [...new Set([0, Math.ceil(result.input.horizonYears / 2), result.input.horizonYears])];
  const levels = [...new Set([low, 0, high])];
  const grid = levels.map((value) => {
    // Keep the zero guide without overlapping a nearby endpoint label.
    const label = value !== 0 || !levels.some((other) => other !== 0 && Math.abs(y(other) - y(0)) < 18);
    return `<line class="chart-grid" x1="85" x2="575" y1="${y(value)}" y2="${y(value)}"/>${label ? `<text class="investment-axis" x="75" y="${y(value) + 5}" text-anchor="end">${literal(cash(value))}</text>` : ""}`;
  }).join("");
  return `<div class="table-scroll investment-chart-scroll" tabindex="0" role="region" aria-label="Cumulative cash-flow chart, horizontally scrollable"><svg class="investment-chart" viewBox="0 0 620 230" role="img" aria-labelledby="investment-chart-title investment-chart-desc"><title id="investment-chart-title">Cumulative cash flow over ${result.input.horizonYears} years</title><desc id="investment-chart-desc">Investment is paid today. Constant annual net cash flows occur at each year end. The dashed line is undiscounted; the solid line applies a ${literal(inputNumber(result.input.discountRate))}% annual real discount rate. Final undiscounted net cash flow: ${amount(result.undiscountedNetBenefit)}. Net present value: ${amount(result.netPresentValue)}. The complete annual ledger follows.</desc>${grid}<path d="${path("cumulativeCashFlow")}" fill="none" stroke="#66746b" stroke-width="2.5" stroke-dasharray="7 5"/><path d="${path("cumulativePresentValue")}" fill="none" stroke="#2b6147" stroke-width="3"/>${ticks.map((year) => `<text class="investment-axis" x="${x(year)}" y="215" text-anchor="middle">${year === 0 ? "Today" : "Year " + year}</text>`).join("")}</svg></div>`;
}

export function investmentMarkup(result, cashFlowOpen = false) {
  const { horizonYears, discountRate } = result.input;
  const undefinedPV = result.presentValueBenefits === null;
  const rows = result.cashFlows.map((row) => `<tr><th scope="row">${row.year === 0 ? "0 · Today" : row.year}</th><td>${signed(row.cashFlow)}</td><td>${literal(inputNumber(row.discountFactor))}</td><td>${signed(row.presentValue)}</td><td>${signed(row.cumulativeCashFlow)}</td><td>${signed(row.cumulativePresentValue)}</td></tr>`).join("");
  return `<section class="investment-panel" aria-labelledby="investment-heading">
    <div class="investment-primary"><h3 id="investment-heading">Net present value</h3><strong data-investment-result="npv">${summarySigned(result.netPresentValue)}</strong><p>Discounted net cash flows minus upfront cost</p></div>
    <p class="investment-assumptions">${horizonYears}-year analysis · ${literal(inputNumber(discountRate))}% annual real discount rate</p>
    <p class="investment-scope">Hypothetical constant cash flows. No inflation, financing, income taxes, replacements or resale value are modeled. A positive NPV does not establish investment suitability.</p>
    ${undefinedPV ? '<p class="result-status">A nonzero discounted amount is too small for this calculation to represent. Affected present values are shown as “Not defined”; undiscounted amounts remain available.</p>' : ""}
    <details class="investment-ledger" data-disclosure="business-cashflow"${cashFlowOpen ? " open" : ""}><summary>Review cash flow by year</summary><div class="disclosure-body">
      <div class="investment-summary"><div><p>Present value of year-end net cash flows</p><strong data-investment-result="pv">${summaryAmount(result.presentValueBenefits)}</strong><span>All ${horizonYears} year-end net cash flows</span></div><div><p>Undiscounted net cash flow</p><strong data-investment-result="undiscounted">${summarySigned(result.undiscountedNetBenefit)}</strong><span>Same period without discounting</span></div></div>
      ${recoveryMarkup(result)}
      ${cashFlowChart(result)}<div class="investment-legend"><span><i class="legend-line" aria-hidden="true"></i>Discounted cumulative cash flow</span><span><i class="legend-line undiscounted-line" aria-hidden="true"></i>Undiscounted cumulative cash flow</span></div>
      <p class="chart-interpretation">${discountRate === 0 ? "At 0%, the lines coincide. " : ""}The upfront cost occurs today; constant net cash flows occur at each year end. The selected period is an assumption about how long those flows continue, not a verified asset life.</p>
      <div class="table-scroll" tabindex="0" role="region" aria-label="Annual investment cash-flow ledger, horizontally scrollable"><table><caption>Cash-flow ledger · illustrative constant USD; year zero is today</caption><thead><tr><th scope="col">Year</th><th scope="col">Cash flow · USD</th><th scope="col">Discount factor</th><th scope="col">Present value · USD</th><th scope="col">Cumulative cash flow · USD</th><th scope="col">Cumulative present value · USD</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="investment-limit">Values are rounded for display; Export CSV includes every input and year at calculation precision. Simple payback remains undiscounted.</p>
    </div></details>
  </section>`;
}
