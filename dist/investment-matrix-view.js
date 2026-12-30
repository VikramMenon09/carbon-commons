/** Read-only comparison of hypothetical business cash flows at year zero. */
import { signedMoney } from "./format.js";
import { npvSign } from "./investment-matrix.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const amount = (value) => Number.isFinite(value) ? literal(signedMoney(value)) : "Not defined";

function valueCell({ netPresentValue, isCurrent }) {
  const sign = npvSign(netPresentValue);
  const tone = sign === "Positive" ? "positive" : sign === "Negative" ? "negative" : "";
  return `<td class="${tone}"${isCurrent ? ' aria-current="true"' : ""}>
    ${amount(netPresentValue)}${isCurrent ? '<span class="current-price-label">Current</span>' : ""}
  </td>`;
}

export function investmentMatrixMarkup(report, open = false) {
  const { input, prices, rows } = report;
  const currentColumn = prices.indexOf(input.carbonPrice);
  const priceLabels = prices.map((price, i) =>
    `<th scope="col"${i === currentColumn ? ' class="matrix-axis"' : ""}>$${literal(price)}<span class="visually-hidden"> per tonne CO₂e</span></th>`
  ).join("");
  const values = rows.map(({ discountRate, cells }) =>
    `<tr><th scope="row"${discountRate === input.discountRate ? ' class="matrix-axis"' : ""}>${literal(discountRate)}%</th>${cells.map(valueCell).join("")}</tr>`
  ).join("");
  const endpoint = ({ discountRate, cells }) =>
    `<strong>${amount(cells[currentColumn].netPresentValue)}</strong> at ${literal(discountRate)}%`;
  const period = `${literal(input.horizonYears)} ${input.horizonYears === 1 ? "year" : "years"}`;
  const hasMissing = rows.some(({ cells }) => cells.some(({ netPresentValue }) => netPresentValue === null));

  return `<details class="table-panel report-details" data-disclosure="investment-matrix"${open ? " open" : ""}>
    <summary>Compare prices and discount rates<span class="timing-summary">${prices.length} carbon prices × ${rows.length} annual real rates</span></summary>
    <div class="sensitivity-content matrix-content">
      <p>At $${literal(input.carbonPrice)} per tonne CO₂e, net present value (NPV) is ${endpoint(rows[0])} and ${endpoint(rows.at(-1))}.</p>
      <p class="sensitivity-context" id="matrix-context">NPV over ${period} · constant USD at year zero</p>
      <p class="sensitivity-scroll-note">Read across a row to compare carbon prices at one real rate. Scroll sideways on smaller screens.</p>
      <div class="table-scroll" role="region" tabindex="0" aria-label="Investment matrix, horizontally scrollable" aria-describedby="matrix-context">
        <table class="investment-matrix">
          <caption class="visually-hidden">Net present value in year-zero USD over ${period} by annual real discount rate and carbon price</caption>
          <thead><tr><th scope="col">Real rate</th>${priceLabels}</tr></thead>
          <tbody>${values}</tbody>
        </table>
      </div>
      <p class="sensitivity-note">Prices and rates are illustrative. No price or discount rate is recommended. All other inputs stay fixed. Positive NPV means discounted cash flows exceed the upfront cost. Values are rounded for display.${hasMissing ? " “Not defined” means a discounted amount was too small to represent." : ""}</p>
      <div class="sensitivity-export"><button id="download-investment-matrix" class="btn" type="button">Export matrix CSV</button><p>Includes all inputs and every price and rate pair at calculation precision.</p></div>
    </div>
  </details>`;
}
