/** Presentation for the validated, fixed-assumption carbon-price trials. */
import { inputNumber, money, signedMoney, years } from "./format.js";

const literal = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const amount = (value, signed = false) => value === null ? "Not defined"
  : literal(signed ? signedMoney(value) : money(value));
const payback = (value) => value === null ? "Not defined"
  : value > 0 && value < 0.1 ? "&lt;0.1" : literal(years(value));

function breakEvenMarkup(result) {
  let headline, explanation;
  if (result.status === "threshold") {
    const price = result.threshold.carbonPrice;
    const shown = price < 0.01 ? price.toExponential(2)
      : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(price);
    headline = `About $${literal(shown)} / t CO₂e`;
    explanation = "The modeled net cash flows cover the upfront investment around this constant carbon price, over your selected period and real discount rate. The displayed estimate is rounded; the CSV keeps the full calculation precision.";
  } else if (result.status === "already_nonnegative") {
    headline = "Already covered at $0";
    explanation = "The operating change alone covers the upfront investment over your selected period and real discount rate. No positive carbon price is needed for a nonnegative modeled NPV.";
  } else if (result.status === "no_response") {
    headline = "Price cannot close the gap";
    explanation = "Modeled avoided emissions are zero, so changing the carbon price adds no cash benefit. The yearly operating change leaves modeled NPV negative over your selected period and real discount rate.";
  } else if (result.status === "not_reached") {
    headline = "Not reached by $200 / t CO₂e";
    explanation = "Modeled NPV remains negative at the top of the supported price range. No higher price is estimated.";
  } else {
    headline = "Break-even price not defined";
    explanation = "A required calculation could not be represented reliably. No price estimate is reported. The CSV retains the available calculation evidence.";
  }
  return `<section class="break-even-summary" aria-labelledby="break-even-title"><h3 id="break-even-title">What price covers the investment?</h3><p class="break-even-value">${headline}</p><p>${explanation}</p><p class="break-even-scope">A hypothetical calculation, not a forecast or investment recommendation. All other assumptions stay fixed.</p></section>`;
}

export function sensitivityMarkup(report, open = false) {
  const rows = report.rows.map(({ carbonPrice, isCurrent, scenario }) => {
    const sign = scenario.netPresentValue === null || scenario.netPresentValue === 0
      ? "" : scenario.netPresentValue > 0 ? "positive" : "negative";
    return `<tr${isCurrent ? ' class="current-price-row"' : ""}><th scope="row">${literal(String(carbonPrice))}${isCurrent ? '<span class="current-price-label">Current price</span>' : ""}</th><td>${amount(scenario.annualBenefit)}</td><td class="${sign}">${amount(scenario.netPresentValue, true)}</td><td>${payback(scenario.paybackYears)}</td></tr>`;
  }).join("");
  return `<details class="table-panel report-details price-sensitivity" data-disclosure="business-sensitivity"${open ? " open" : ""}><summary>Explore carbon prices<span class="timing-summary">${report.rows.length} illustrative prices</span></summary>
    <div class="sensitivity-content"><p>Only the carbon price changes. All other assumptions, including emissions and operating change, stay fixed. These prices are hypothetical examples, not forecasts.</p>
    <p class="sensitivity-context" id="sensitivity-context">Net present value over ${literal(report.input.horizonYears)} years at a ${literal(inputNumber(report.input.discountRate))}% annual real rate · illustrative constant USD</p>
    ${breakEvenMarkup(report.breakEven)}
    <p class="sensitivity-scroll-note">On narrow screens, scroll the table sideways; price labels stay visible.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Carbon price sensitivity, horizontally scrollable" aria-describedby="sensitivity-context"><table class="sensitivity-table"><caption class="visually-hidden">Business outcomes at each illustrative carbon price</caption><thead><tr><th scope="col">Carbon price<br>USD / t CO₂e</th><th scope="col">Annual net cash effect<br>USD / year</th><th scope="col">Net present value<br>USD at year zero</th><th scope="col">Simple payback<br>Years</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sensitivity-note">Prices retain their calculation precision. Results are rounded for display; “Not defined” means simple payback lacks a positive yearly net cash effect, or a calculated value is not finitely representable. Simple payback ignores discounting.</p>
    <div class="sensitivity-export"><button id="download-sensitivity" class="btn" type="button">Export sensitivity CSV</button><p>Includes every assumption, break-even evidence, price and annual cash-flow row.</p></div>
    </div></details>`;
}
