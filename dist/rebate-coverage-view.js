/** View of the existing equal household rebate, with an explicit 100% ceiling. */
import { controlFormats, money, signedMoney } from "./format.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

function thresholdCell(row, currentShare) {
  if (row.status === "no_charge") return "No charge";
  const share = literal(row.requiredShare) + "%";
  if (row.status === "above_limit") return `${share}<span class="coverage-limit">Above 100%</span>`;
  if (row.retainedAtThreshold === null) return share;
  const current = row.requiredShare === currentShare;
  const action = current ? "Using" : "Use";
  return `<button type="button" class="btn coverage-action" id="apply-rebate-${literal(row.id)}"
    aria-label="${action} ${share} for ${literal(row.label)}" aria-disabled="${current}">${action} ${share}</button>`;
}

function funds(row) {
  if (row.status === "no_charge") return "No charge";
  if (row.status === "above_limit") return "Over budget";
  if (row.retainedAtThreshold === null) return "Precision limit";
  return literal(money(row.retainedAtThreshold));
}

export function rebateCoverageMarkup(report, open = false) {
  const { input, rows } = report;
  const zeroPrice = input.carbonPrice === 0;
  const precisionLimit = rows.some((row) => row.status === "reachable" && row.retainedAtThreshold === null);
  const explanation = zeroPrice
    ? "At a zero carbon price, every charge and rebate is zero. Choose a positive price to compare the shares."
    : "Each row shows how much revenue you’d need to return for the equal rebate to cover that group’s charge. Shares above 100% exceed the available revenue.";
  return `<details class="table-panel report-details" data-disclosure="rebate-coverage"${open ? " open" : ""}>
    <summary>What rebate covers each group’s charge?<span class="timing-summary">${zeroPrice ? "No carbon charge" : `${literal(controlFormats.rebateShare(input.rebateShare))} returned · ${literal(money(report.publicFundsPerHousehold))} retained per household`}</span></summary>
    <div class="sensitivity-content coverage-content">
      <p id="coverage-context">${explanation}</p>
      ${!zeroPrice && !precisionLimit ? '<p class="sensitivity-context">Choose a share to update the current scenario for all five groups. Only the share changes. Saved cases stay as they are.</p>' : ""}
      ${precisionLimit ? '<p class="sensitivity-note">Dollar amounts near the calculation limit may be unreliable. The percentages still follow from emissions. Affected rows show “Precision limit” and have no apply button.</p>' : ""}
      <table class="coverage-table" role="table" aria-describedby="coverage-context">
          <caption>Five synthetic groups · illustrative USD per household per year</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Income group</th><th scope="col" role="columnheader">Required share</th><th scope="col" role="columnheader">Net transfer now</th><th scope="col" role="columnheader">Public funds at that share</th></tr></thead>
          <tbody role="rowgroup">${rows.map((row) => `<tr role="row"><th scope="row" role="rowheader">${literal(row.label)}</th>
            <td role="cell"><span class="coverage-mobile" aria-hidden="true">Required share</span>${thresholdCell(row, input.rebateShare)}</td>
            <td role="cell" class="${row.net > 0 ? "positive" : row.net < 0 ? "negative" : ""}"><span class="coverage-mobile" aria-hidden="true">Net transfer now</span>${literal(signedMoney(row.net))}</td>
            <td role="cell"><span class="coverage-mobile" aria-hidden="true">Funds at that share</span>${funds(row)}</td></tr>`).join("")}</tbody>
      </table>
      <p class="sensitivity-note">Each share compares one group’s emissions with the average. Price, household size and the common response scale every charge together. The dollar amounts can change while the percentages stay fixed at positive prices.</p>
      <div class="sensitivity-export"><button id="download-rebate-coverage" type="button" class="btn">Export rebate thresholds CSV</button>
        <p>Includes assumptions, current charges and transfers, required shares and retained funds at calculation precision.</p>
      </div>
    </div>
  </details>`;
}
