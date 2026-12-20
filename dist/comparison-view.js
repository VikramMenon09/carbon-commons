import { inputNumber } from "./format.js";

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

function valueText(value, signed = false) {
  if (value === null) return "Not defined";
  const sign = signed && value !== 0 ? (value > 0 ? "+" : "−") : "";
  return escapeHTML(sign + inputNumber(signed ? Math.abs(value) : value));
}

function caseValue(row, value) {
  // Rounding an imported share onto the exact rebate threshold can hide a difference.
  if (row.key === "input.rebateShare" && value !== null) return escapeHTML(value);
  return valueText(value);
}

function comparisonTable(comparison, kind, caption) {
  const reference = comparison.cases[comparison.referenceIndex];
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="${caption}, horizontally scrollable"><table class="comparison-table"><caption>${caption} · saved cases only</caption><thead><tr><th scope="col">Measure and unit</th>${comparison.cases.map((item, index) => `<th scope="col">Case ${index + 1}: ${escapeHTML(item.name)}${index === comparison.referenceIndex ? '<span class="comparison-reference">Reference</span>' : ""}</th>`).join("")}</tr></thead><tbody>${comparison.rows.filter((row) => row.kind === kind).map((row) => `<tr><th scope="row">${escapeHTML(row.label)}<span class="comparison-unit">${escapeHTML(row.unit)}</span></th>${row.values.map((value, index) => `<td><span class="comparison-value">${caseValue(row, value)}</span>${index === comparison.referenceIndex ? "" : `<span class="comparison-change">Change: ${valueText(row.deltas[index], true)}${row.deltaUnit !== row.unit ? ` ${escapeHTML(row.deltaUnit)}` : ""}</span>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="comparison-table-note">Changes are each case minus Case ${comparison.referenceIndex + 1}: ${escapeHTML(reference.name)}.</p>`;
}

/** Render the validated, recomputed comparison; never interpolate saved text raw. */
export function comparisonMarkup(comparison, assumptionsOpen = false) {
  const undefinedExplanation = comparison.mode === "business"
    ? "Simple payback is “Not defined” when the annual net cash effect is zero or negative, even with zero upfront cost. “Not defined” also marks ratios, nonzero discounted amounts or differences that cannot be represented as finite numbers. A difference involving an undefined source value also stays “Not defined”."
    : "“Not defined” means a source ratio, discounted amount or difference cannot be represented as a finite number.";
  return `<div class="comparison-toolbar"><div class="comparison-reference-control"><label for="comparison-reference">Reference scenario</label><select id="comparison-reference" aria-describedby="comparison-explanation">${comparison.cases.map((item, index) => `<option value="${index}"${index === comparison.referenceIndex ? " selected" : ""}>Case ${index + 1}: ${escapeHTML(item.name)}</option>`).join("")}</select></div><button class="btn" type="button" id="download-comparison">Export comparison CSV</button></div><p id="comparison-explanation" class="comparison-explanation">Compare saved cases and choose a reference for the differences. Unsaved edits are excluded. These hypothetical cases may change several assumptions at once; the differences do not isolate a cause or identify a best choice.</p>${comparisonTable(comparison, "output", "Modeled outcomes")}<details class="comparison-assumptions" data-disclosure="${comparison.mode}-comparison-assumptions"${assumptionsOpen ? " open" : ""}><summary>Compare every assumption</summary>${comparisonTable(comparison, "input", "Scenario assumptions")}</details><p class="comparison-explanation">${comparison.mode === "business" ? "Compare investment results over compatible periods and discount assumptions; changing either changes the question. " : ""}Values are rounded for display; CSV retains calculation precision, inputs, units, and the app version. ${undefinedExplanation} Percentage changes here are differences in percentage points, not relative growth rates.</p>`;
}
