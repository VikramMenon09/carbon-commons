/** Presentation for the validated, fixed-assumption carbon-price trials. */
import { inputNumber, money, signedMoney, years } from "./format.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const amount = (value, signed = false) => value === null ? "Not defined"
  : literal(signed ? signedMoney(value) : money(value));
const payback = (value) => value === null ? "Not defined"
  : value > 0 && value < 0.1 ? "&lt;0.1" : literal(years(value));

export function sensitivityMarkup(report, open = false) {
  const rows = report.rows.map(({ carbonPrice, isCurrent, scenario }) => {
    const sign = scenario.netPresentValue === null || scenario.netPresentValue === 0
      ? "" : scenario.netPresentValue > 0 ? "positive" : "negative";
    return `<tr${isCurrent ? ' class="current-price-row"' : ""}><th scope="row">${literal(String(carbonPrice))}${isCurrent ? '<span class="current-price-label">Current price</span>' : ""}</th><td>${amount(scenario.annualBenefit)}</td><td class="${sign}">${amount(scenario.netPresentValue, true)}</td><td>${payback(scenario.paybackYears)}</td></tr>`;
  }).join("");
  return `<details class="table-panel report-details price-sensitivity" data-disclosure="business-sensitivity"${open ? " open" : ""}><summary>Explore carbon prices<span class="timing-summary">${report.rows.length} illustrative prices</span></summary>
    <div class="sensitivity-content"><p>Only the carbon price changes. All other assumptions, including emissions and operating savings, stay fixed. These prices are hypothetical examples, not forecasts.</p>
    <p class="sensitivity-context" id="sensitivity-context">Net present value over ${literal(report.input.horizonYears)} years at a ${literal(inputNumber(report.input.discountRate))}% annual real rate · illustrative constant USD</p>
    <p class="sensitivity-scroll-note">On narrow screens, scroll the table sideways; price labels stay visible.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Carbon price sensitivity, horizontally scrollable" aria-describedby="sensitivity-context"><table class="sensitivity-table"><caption class="visually-hidden">Business outcomes at each illustrative carbon price</caption><thead><tr><th scope="col">Carbon price<br>USD / t CO₂e</th><th scope="col">Annual cash benefit<br>USD / year</th><th scope="col">Net present value<br>USD at year zero</th><th scope="col">Simple payback<br>Years</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sensitivity-note">Prices retain their calculation precision. Results are rounded for display; “Not defined” means no finite representable value. Simple payback ignores discounting.</p>
    <div class="sensitivity-export"><button id="download-sensitivity" class="btn" type="button">Export sensitivity CSV</button><p>Includes every assumption, price and annual cash-flow row.</p></div>
    </div></details>`;
}
