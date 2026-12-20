/** Presentation for independent trials of the existing synthetic household model. */
import { controlFormats, inputNumber, money, signedMoney, tonnes } from "./format.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const priceCell = ({ carbonPrice, isCurrent }) =>
  `<th scope="row">${literal(String(carbonPrice))}${isCurrent ? ' <span class="current-price-label">Current price</span>' : ""}</th>`;

export function policySensitivityMarkup(report, open = false) {
  const summaries = report.rows.map((row) => {
    const s = row.scenario;
    return `<tr${row.isCurrent ? ' class="current-price-row"' : ""}>${priceCell(row)}<td>${literal(tonnes(s.afterTonnes, 2))}</td><td>${literal(money(s.averageTax))}</td><td>${literal(money(s.dividend))}</td><td>${literal(money(s.publicFundsPerHousehold))}</td></tr>`;
  }).join("");
  const groups = report.rows[0].scenario.households;
  const transfers = report.rows.map((row) =>
    `<tr${row.isCurrent ? ' class="current-price-row"' : ""}>${priceCell(row)}${row.scenario.households.map((h) => `<td class="${h.net > 0 ? "positive" : h.net < 0 ? "negative" : ""}">${literal(signedMoney(h.net))}</td>`).join("")}</tr>`
  ).join("");
  return `<details class="table-panel report-details price-sensitivity" data-disclosure="policy-sensitivity"${open ? " open" : ""}><summary>Explore carbon prices<span class="timing-summary">${report.rows.length} illustrative prices</span></summary>
    <div class="sensitivity-content"><p>Compare independent price scenarios for the same five synthetic household groups. The rebate share, response assumption and household size stay fixed. These prices are hypothetical examples, not forecasts.</p>
    <p class="sensitivity-context" id="policy-sensitivity-context">${literal(controlFormats.rebateShare(report.input.rebateShare))} of revenue returned · ${literal(inputNumber(report.input.response))}% assumed reduction at $100/t · ${literal(inputNumber(report.input.householdSize))} people per household</p>
    <p>In this model, a higher price can also change emissions. A smaller tax base can lower the charge collected and the rebate, even as the price rises.</p>
    <p class="sensitivity-scroll-note">On narrow screens, scroll each table sideways; price labels stay visible.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Policy price outcomes, horizontally scrollable" aria-describedby="policy-sensitivity-context"><table class="sensitivity-table policy-sensitivity-summary"><caption>Average household outcomes · one year · illustrative USD</caption><thead><tr><th scope="col">Carbon price<br>USD / t CO₂e</th><th scope="col">Remaining emissions<br>t CO₂e / year</th><th scope="col">Carbon charge<br>USD / year</th><th scope="col">Equal rebate<br>USD / year</th><th scope="col">Retained public funds<br>USD / year</th></tr></thead><tbody>${summaries}</tbody></table></div>
    <div class="table-scroll policy-transfer-scroll" tabindex="0" role="region" aria-label="Household net transfers by carbon price, horizontally scrollable" aria-describedby="policy-transfer-context"><table class="sensitivity-table policy-transfer-table"><caption>Each group's annual net transfer · illustrative USD per household</caption><thead><tr><th scope="col">Carbon price<br>USD / t CO₂e</th>${groups.map((h) => `<th scope="col">${literal(h.label)}</th>`).join("")}</tr></thead><tbody>${transfers}</tbody></table></div>
    <p id="policy-transfer-context" class="sensitivity-note">Positive values mean the equal rebate exceeds the direct carbon charge; negative values mean a net charge. These transfers omit abatement costs and wider welfare effects. Retained public funds have no additional modeled emissions benefit.</p>
    <p class="sensitivity-note">Each price is a separate annual trial, not a time path. Results are rounded for display; the CSV keeps calculation precision, every household row and the full budget totals.</p>
    <div class="sensitivity-export"><button id="download-policy-sensitivity" class="btn" type="button">Export policy sensitivity CSV</button><p>Includes all assumptions, household definitions and outcomes at every price.</p></div>
    </div></details>`;
}
