import { APP_VERSION } from "./version.js";

const escape = (value) => String(value).replace(/[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const fields = {
  business: [
    ["revenue", "Annual revenue", "constant USD / year"],
    ["operatingCost", "Annual operating costs", "constant USD / year"],
    ["annualTonnes", "Baseline emissions", "tonnes CO2e / year"],
    ["carbonPrice", "Carbon price", "constant USD / tonne CO2e"],
    ["reductionPercent", "Emissions reduction", "% of baseline emissions"],
    ["investment", "Upfront investment", "constant USD, year 0"],
    ["annualSavings", "Annual operating change: savings (+) or added costs (-) excluding carbon charge", "constant USD / year"],
    ["horizonYears", "Analysis period", "years"],
    ["discountRate", "Annual real discount rate", "%"],
  ],
  policy: [
    ["carbonPrice", "Carbon price", "USD / tonne CO2e"],
    ["rebateShare", "Revenue returned", "%"],
    ["response", "Assumed reduction at $100/t", "%"],
    ["householdSize", "Average household size", "people"],
  ],
};

/** Presentation of a validated file and a workspace plan; no calculations or writes. */
export function scenarioFilePreview(file, filename, plan, openedCases = new Set()) {
  const ready = plan.outcome === "ready";
  const explanation = plan.outcome === "full"
    ? `There is not enough room to add this file. Free slots: ${plan.capacity.business} business, ${plan.capacity.policy} policy. Remove saved cases before adding the file; no partial import will be made.`
    : plan.outcome === "duplicate"
      ? "Every case has assumptions already in your saved library. Existing names and cases will be kept."
      : `${plan.added} new ${plan.added === 1 ? "case" : "cases"} can be added. ${plan.skipped} matching ${plan.skipped === 1 ? "case" : "cases"} will be skipped.`;
  return `<section class="file-preview" aria-labelledby="file-preview-heading">
    <h3 id="file-preview-heading" tabindex="-1">Review this scenario file</h3>
    <p class="file-name">${escape(filename)}</p>
    <p>${escape(explanation)}</p>
    <p>${plan.outcome === "full" ? "Adding this file would need room for" : plan.outcome === "duplicate" ? "Your library has" : "After adding:"} ${plan.counts.business} business and ${plan.counts.policy} policy cases. Each lab holds up to three.</p>
    <p>File version: ${escape(file.appVersion)}. Results will use Carbon Commons ${APP_VERSION}. These are hypothetical assumptions, not verified company or household data.</p>
    <div class="file-case-list">${file.scenarios.map((record, index) => `<details class="file-case" data-file-case="${index}"${openedCases.has(String(index)) ? " open" : ""}><summary id="file-case-summary-${index}">Case ${index + 1}: ${escape(record.name)} <span>${record.mode === "business" ? "Business" : "Policy"}</span></summary><dl>${fields[record.mode].map(([key, label, unit]) => `<div><dt>${label}</dt><dd>${escape(record.input[key])} <span>${unit}</span></dd></div>`).join("")}</dl></details>`).join("")}</div>
    <div class="file-actions"><button type="button" class="btn btn-primary" id="confirm-scenario-import"${ready ? "" : " disabled"}>Add ${plan.added} saved ${plan.added === 1 ? "case" : "cases"}</button><button type="button" class="btn" id="cancel-scenario-import">Cancel import</button></div>
    <p class="file-scope">Current form inputs stay as they are. Matching assumptions keep the existing case, even when names differ. Available space is checked again when you add the cases.</p>
  </section>`;
}
