/** View-only comparison of a fixed rebate budget across income groups. */
import { money, signedMoney } from "./format.js";

const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

function amount(label, value) {
  const tone = value > 0 ? "positive" : value < 0 ? "negative" : "";
  return `<td role="cell" class="${tone}"><span class="coverage-mobile" aria-hidden="true">${label}</span>${escape(signedMoney(value, 2))}</td>`;
}

export function targetingSummary(report, plan) {
  if (report.input.carbonPrice === 0) return "At a zero carbon price there are no charges or rebates.";
  if (report.input.rebateShare === 0) return "With no revenue returned, each household pays its full charge.";
  return `Each eligible household receives ${money(plan.payment, 2)}, up from ${money(report.universalPayment, 2)}. The others receive $0.`;
}

export function targetingTable(plan) {
  return `<table class="coverage-table targeting-table" role="table" aria-describedby="targeting-note">
    <caption>Net transfers · illustrative USD per household per year</caption>
    <thead role="rowgroup"><tr role="row">
      <th role="columnheader" scope="col">Income group</th>
      <th role="columnheader" scope="col">Universal net</th>
      <th role="columnheader" scope="col">Targeted net</th>
      <th role="columnheader" scope="col">Change</th>
    </tr></thead>
    <tbody role="rowgroup">${plan.rows.map((row) => `<tr role="row">
      <th role="rowheader" scope="row">${escape(row.label)}
        <span class="targeting-eligibility">${row.eligible ? "Eligible" : "Ineligible"}</span></th>
      ${amount("Universal net", row.universalNet)}
      ${amount("Targeted net", row.net)}
      ${amount("Change", row.change)}
    </tr>`).join("")}</tbody>
  </table>`;
}

function comparison(report, count) {
  const choices = report.plans.filter((plan) => plan.eligibleCount < report.plans.length);
  const plan = choices.find((item) => item.eligibleCount === count);
  return `<p>Across five synthetic households, ${escape(money(report.budget, 2))} goes to rebates and ${escape(money(report.publicFunds, 2))} stays in public funds.</p>
    <div class="targeting-control comparison-reference-control">
      <label for="targeting-count">Who receives the rebate?</label>
      <select id="targeting-count" aria-controls="targeting-summary targeting-ledger">
        ${choices.map(({ eligibleCount: n }) =>
          `<option value="${n}"${n === count ? " selected" : ""}>${n} ${n === 1 ? "group" : "groups"} (lowest ${n * 20}%)</option>`
        ).join("")}
      </select>
    </div>
    <p id="targeting-summary" role="status" aria-atomic="true">${escape(targetingSummary(report, plan))}</p>
    <div id="targeting-ledger">${targetingTable(plan)}</div>
    <p class="sensitivity-note" id="targeting-note">Net transfer is the rebate minus the charge. Change shows how much more or less each household receives compared with paying all five equally. Charges and emissions stay fixed. Amounts are rounded.</p>`;
}

export function rebateTargetingMarkup(report, count = 3, open = false) {
  const limited = report.status === "precision_limit";
  return `<details class="table-panel report-details" data-disclosure="rebate-targeting"${open ? " open" : ""}>
    <summary>What if fewer households received the rebate?<span class="timing-summary">Compare eligibility at the same budget</span></summary>
    <div class="sensitivity-content coverage-content">
      ${limited
        ? '<p>Precision limit. Some amounts are too small to compare reliably. Targeted results are unavailable for these assumptions.</p>'
        : comparison(report, count)}
      <div class="sensitivity-export">
        <button id="download-rebate-targeting" class="btn" type="button">Export rebate comparison CSV</button>
        <p>${limited ? "Includes the original scenario and marks unavailable results." : "Includes the universal case and all four alternatives."} This preview leaves the current scenario and saved cases unchanged.</p>
      </div>
    </div>
  </details>`;
}
