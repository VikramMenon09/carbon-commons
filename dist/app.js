import { DEFAULTS, calculateScenario, scenarioToCSV } from "./model.js";
import {
  BUSINESS_DEFAULTS,
  calculateBusiness,
  businessToCSV,
} from "./business.js";
import { buildHash, parseHash, defaults, STORAGE_KEY } from "./state.js";
import { createWorkspace } from "./workspace.js";
import { buildComparison, comparisonToCSV } from "./comparison.js";
import { comparisonMarkup } from "./comparison-view.js";
import { investmentMarkup } from "./investment-view.js";
import { buildCarbonPriceSensitivity, sensitivityToCSV } from "./sensitivity.js";
import { sensitivityMarkup } from "./sensitivity-view.js";
import { buildInvestmentMatrix, investmentMatrixToCSV } from "./investment-matrix.js";
import { investmentMatrixMarkup } from "./investment-matrix-view.js";
import { buildPolicyPriceSensitivity, policySensitivityToCSV } from "./policy-sensitivity.js";
import { policySensitivityMarkup } from "./policy-sensitivity-view.js";
import { buildRebateCoverage, rebateCoverageToCSV } from "./rebate-coverage.js";
import { rebateCoverageMarkup } from "./rebate-coverage-view.js";
import { buildRebateTargeting, rebateTargetingToCSV } from "./rebate-targeting.js";
import { rebateTargetingMarkup, targetingSummary, targetingTable } from "./rebate-targeting-view.js";
import { scenarioReportHTML } from "./scenario-report.js";
import { MAX_SCENARIO_FILE_BYTES, parseScenarioFile, serializeScenarioFile } from "./scenario-file.js";
import { scenarioFilePreview } from "./scenario-file-view.js";
import {
  number as num,
  money,
  compact,
  cash,
  signedMoney as signed,
  years,
  percent as pct,
  percentNumber,
  spokenPercent,
  tonnes,
  controlFormats as formats,
  inputNumber,
} from "./format.js";
import {
  readDraft,
  synchronizeReadouts,
  snapRange,
  stepImportedRange,
  isOnRangeStep,
} from "./form.js";

const REPO = "https://github.com/VikramMenon09/carbon-commons";
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  leaf: '<path d="M5 19c-2-10 4-16 15-15 1 11-5 17-15 15ZM5 19 15 9m-4 4V8m0 5h5"/>',
  wallet:
    '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 4h5m-4 3h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  link: '<path d="m10 14 4-4m-6 7-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 3a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2" transform="translate(1 1) scale(.9)"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  people:
    '<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m3 10v-3a6 6 0 0 0-2-4"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`;
let storage;
try {
  storage = window.localStorage;
} catch {
  storage = {
    getItem() {
      throw Error("Unavailable");
    },
    setItem() {
      throw Error("Unavailable");
    },
  };
}
const workspace = createWorkspace(storage);
const state = workspace.state;
let mode = "business";
let activePreset = "manufacturer";
let current = null;
let toastTimer;
let announcementTimer;
let shareRequest = 0;
let shareFallback = null;
let scenarioFileRequest = 0;
let pendingScenarioFile = null;
const comparisonReferences = { business: null, policy: null };
// View preferences stay in this tab; changing a disclosure never saves assumptions.
let targetingCount = 3;
const disclosureState = new Map();
const disclosureOpen = (key) => disclosureState.get(key) ? " open" : "";
function rememberDisclosures() {
  document.querySelectorAll("details[data-disclosure]").forEach((detail) => {
    disclosureState.set(detail.dataset.disclosure, detail.open);
  });
}
function bindDisclosures() {
  document.querySelectorAll("details[data-disclosure]").forEach((detail) => {
    if (detail.dataset.disclosureBound) return;
    detail.dataset.disclosureBound = "true";
    detail.addEventListener("toggle", () => {
      disclosureState.set(detail.dataset.disclosure, detail.open);
    });
  });
}
function revealInvalidControl(control) {
  let detail = control.closest?.("details");
  while (detail) {
    detail.open = true;
    if (detail.dataset.disclosure) disclosureState.set(detail.dataset.disclosure, true);
    detail = detail.parentElement?.closest?.("details");
  }
}
function timingSummary() {
  return `${state.business.horizonYears} years · ${inputNumber(state.business.discountRate)}% real rate`;
}
function policyAssumptionSummary() {
  return `${inputNumber(state.policy.response)}% response · ${inputNumber(state.policy.householdSize)} people`;
}
const presets = {
  business: [
    {
      id: "manufacturer",
      label: "Small manufacturer",
      input: { ...BUSINESS_DEFAULTS },
    },
    {
      id: "cafe",
      label: "Neighborhood café",
      input: {
        ...BUSINESS_DEFAULTS,
        revenue: 400000,
        operatingCost: 340000,
        annualTonnes: 40,
        carbonPrice: 50,
        reductionPercent: 25,
        investment: 15000,
        annualSavings: 4000,
      },
    },
    {
      id: "studio",
      label: "Digital studio",
      input: {
        ...BUSINESS_DEFAULTS,
        revenue: 600000,
        operatingCost: 480000,
        annualTonnes: 15,
        carbonPrice: 50,
        reductionPercent: 40,
        investment: 8000,
        annualSavings: 1800,
      },
    },
  ],
  policy: [
    { id: "balanced", label: "Shared transition", input: { ...DEFAULTS } },
    {
      id: "dividend",
      label: "Full household dividend",
      input: {
        carbonPrice: 75,
        rebateShare: 100,
        response: 10,
        householdSize: 2.5,
      },
    },
    {
      id: "public",
      label: "Public investment",
      input: {
        carbonPrice: 100,
        rebateShare: 25,
        response: 10,
        householdSize: 2.5,
      },
    },
  ],
};
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4300);
}
function renderStorageNotice() {
  const notice = $("#storage-notice");
  if (!notice) return;
  if (notice.dataset.message === workspace.warning) return;
  notice.dataset.message = workspace.warning;
  notice.innerHTML = workspace.warning
    ? `<div class="storage-warning" role="status"><p>${esc(workspace.warning)}</p><p>Automatic saving is paused after a browser storage problem. You can continue here, export CSVs, or copy links. Replacing browser data writes this session over the latest saved data, including changes from other tabs.</p><button id="recover-storage" type="button" class="btn">Replace browser data with this session</button></div>`
    : "";
  const recover = $("#recover-storage");
  if (recover)
    recover.addEventListener("click", () => {
      const saved = workspace.replaceBrowserData();
      renderStorageNotice();
      if (saved) {
        $("#reset").focus();
        toast(
          "Browser data replaced with this session. Automatic saving is working.",
        );
      } else {
        $("#recover-storage")?.focus();
        toast(
          "Browser storage is still unavailable. Keep your work with CSVs or scenario links.",
        );
      }
    });
}
function persistScenario(input) {
  const saved = workspace.updateScenario(mode, input);
  renderStorageNotice();
  return saved;
}
function field(
  key,
  label,
  {
    prefix = "",
    suffix = "",
    min = 0,
    max = 1e12,
    step = "any",
    help = "",
  } = {},
) {
  return `<div class="field"><label for="${key}">${label}</label><div class="input-wrap">${prefix ? `<span class="unit-prefix">${prefix}</span>` : ""}<input id="${key}" name="${key}" type="number" min="${min}" max="${max}" step="${step}" value="${state[mode][key]}" class="${prefix ? "has-prefix" : ""} ${suffix ? "has-suffix" : ""}" ${help ? `aria-describedby="${key}-help"` : ""}>${suffix ? `<span class="unit-suffix">${suffix}</span>` : ""}</div>${help ? `<small id="${key}-help">${help}</small>` : ""}</div>`;
}
function range(key, label, min, max, step, format, help = "") {
  const value = state[mode][key];
  const onStep = isOnRangeStep(value, min, step);
  return `<div class="field"><div class="range-heading"><label for="${key}">${label}</label><output id="${key}-value" for="${key}">${format(value)}</output></div><input type="range" id="${key}" name="${key}" min="${min}" max="${max}" step="${onStep ? step : "any"}" data-step="${step}" data-previous-value="${value}" value="${value}" aria-valuetext="${esc(format(value))}" ${help ? `aria-describedby="${key}-help"` : ""}><div class="range-endpoints"><span>${format(min)}</span><span>${format(max)}</span></div>${help ? `<small id="${key}-help">${help}</small>` : ""}</div>`;
}
function businessForm() {
  return `<p class="form-section-label">Your investment</p>
    <div class="field-row">${field("investment", "Upfront cost", { prefix: "$" })}${field("annualSavings", "Yearly operating change", { prefix: "$", min: -1e12, help: "Net savings (+) or added costs (−), excluding carbon charges." })}</div>
    <p class="form-section-label">Your emissions</p>
    ${field("annualTonnes", "Baseline emissions", { suffix: "t CO₂e", max: 1e9, help: "Annual emissions assumed subject to the charge." })}
    ${range("reductionPercent", "Emissions reduction", 0, 100, 1, formats.reductionPercent)}
    ${range("carbonPrice", "Carbon price", 0, 200, 5, formats.carbonPrice)}
    <details class="assumption-details" data-disclosure="business-timing"${disclosureOpen("business-timing")}><summary>Period and discount rate<span class="timing-summary" id="timing-summary">${timingSummary()}</span></summary><div class="disclosure-body">
      ${field("horizonYears", "Analysis period", { suffix: "years", min: 1, max: 30, step: 1, help: "Whole years of constant net cash flows, from 1 to 30." })}
      ${field("discountRate", "Annual real discount rate", { suffix: "%", max: 100, help: "Your assumption for constant-dollar cash flows; 0% applies no discounting." })}
      <p class="form-help">The 5-year and 0% defaults are illustrative. Choose assumptions for your scenario.</p>
    </div></details>
    <details class="assumption-details" data-disclosure="business-context"${disclosureOpen("business-context")}><summary>Business context<span class="timing-summary">Revenue and operating costs</span></summary><div class="disclosure-body">
      ${field("revenue", "Revenue", { prefix: "$" })}${field("operatingCost", "Operating costs", { prefix: "$" })}
      <p class="form-help">Annual figures before the carbon charge. These affect operating cash surplus and margins, not the investment's incremental benefit.</p>
    </div></details>`;
}
function policyForm() {
  return `<p class="form-section-label">Price and household rebate</p>
    ${range("carbonPrice", "Carbon price", 0, 200, 5, formats.carbonPrice)}
    ${range("rebateShare", "Revenue returned", 0, 100, 5, formats.rebateShare, "An equal annual dividend for every household.")}
    <details class="assumption-details" data-disclosure="policy-assumptions"${disclosureOpen("policy-assumptions")}><summary>Response and household size<span class="timing-summary" id="policy-assumption-summary">${policyAssumptionSummary()}</span></summary><div class="disclosure-body">
      ${range("response", "Reduction at $100/t", 0, 40, 1, formats.response, "An assumed response, not a measured forecast. It scales with the carbon price.")}
      ${range("householdSize", "Average household size", 1, 6, 0.1, formats.householdSize, "Scales each group’s emissions. Incomes stay fixed.")}
    </div></details>`;
}
function renderLab() {
  scenarioFileRequest++;
  pendingScenarioFile = null;
  rememberDisclosures();
  const match = presets[mode].find((p) =>
    Object.keys(defaults[mode]).every((k) => p.input[k] === state[mode][k]),
  );
  activePreset = match?.id || "";
  $("#app").innerHTML =
    `<div id="storage-notice"></div>
    <div class="lab-topline"><div class="preset-group"><span class="preset-label">Try an example</span><div class="preset-bar" role="group" aria-label="Illustrative scenarios">${presets[mode].map((p) => `<button type="button" data-preset="${p.id}" aria-pressed="${p.id === activePreset}">${p.label}</button>`).join("")}</div></div><span class="model-label">Hypothetical inputs · ${mode === "business" ? "constant USD" : "annual USD"}</span></div>
    <div class="lab-layout"><aside class="controls" aria-label="Scenario inputs"><div class="panel-heading"><h2 id="assumptions-heading" tabindex="-1">Your assumptions</h2><button class="reset" type="button" id="reset">Reset</button></div><button class="lab-shortcut" type="button" id="view-results">View results</button>
      <form id="scenario-form" class="form-body" novalidate>${mode === "business" ? businessForm() : policyForm()}<p id="form-error" class="form-error" role="alert"></p></form>
      <div class="control-footer">${mode === "business" ? "All examples are hypothetical. Results update when every input is valid." : "Five equally weighted synthetic households. These are accounting examples, not country estimates."}</div>
    </aside>
    <section class="results" aria-label="Scenario results"><div class="results-heading"><h2 id="results-heading" tabindex="-1">Your results</h2><button class="lab-shortcut" type="button" id="edit-assumptions">Edit assumptions</button></div>
      <p id="result-status" class="result-status" hidden>Showing the last valid scenario. Fix the highlighted input to update these results.</p>
      <div class="result-actions"><button class="btn btn-primary" id="save-scenario" type="button">${icon("save")}Save scenario</button><div class="action-group"><button class="btn" id="download" type="button">${icon("download")}Export CSV</button><button class="btn" id="download-report" type="button">${icon("download")}Export report</button><button class="btn" id="share" type="button">${icon("link")}Copy scenario link</button></div></div>
      <div id="result-content"></div>
    </section></div>
    <section class="saved-panel" aria-labelledby="saved-title"><div class="section-heading"><div><h2 id="saved-title" tabindex="-1">Compare saved scenarios</h2><p>Keep up to three ${mode === "business" ? "business" : "policy"} cases in this browser.</p></div><span class="tag" id="save-count">0 / 3 saved</span></div><div id="saved-content"></div>
      <details class="scenario-files" data-disclosure="scenario-files"${disclosureOpen("scenario-files")}><summary>Back up or import saved cases</summary><div class="file-body">
        <h3 id="scenario-files-heading" tabindex="-1">Take your saved cases with you</h3>
        <p>Export saved business and policy cases together, or review a file before adding its cases. Files contain the saved names and numerical assumptions.</p>
        <div class="file-actions"><button type="button" class="btn" id="export-scenario-file">Export saved cases (JSON)</button><span id="scenario-file-count"></span></div>
        <div class="file-picker"><label for="scenario-file-input">Choose a scenario file</label><input type="file" id="scenario-file-input" accept=".json,application/json" aria-describedby="scenario-file-help"><p id="scenario-file-help">A Carbon Commons scenario JSON file, up to 32 KiB. Processed in this browser. Review the assumptions before adding cases.</p></div>
        <p id="scenario-file-status" role="status" aria-live="polite"></p><p id="scenario-file-error" class="form-error" role="alert"></p><div id="scenario-file-preview"></div>
      </div></details>
    </section>
    <details class="method-details" data-disclosure="${mode}-method"${disclosureOpen(`${mode}-method`)}><summary>Assumptions and limits</summary><div class="below-lab"><div class="context-note"><h3>${mode === "business" ? "The economics behind the decision" : "A price signal and a household rebate"}</h3><p>${mode === "business" ? "An assumed emissions reduction can lower the modeled carbon charge while operating costs rise or fall. Compare the net yearly cash effect with upfront investment." : "The carbon price sets the charge. The rebate share determines how much revenue goes back to households. In this model, emissions respond to the price, independently of how revenue is returned."}</p></div><div class="context-note"><h3>What the model leaves out</h3><p>${mode === "business" ? "Simple payback remains undiscounted. The separate present-value calculation uses your analysis period and real discount rate with year-end net cash flows. Both omit financing, depreciation, income taxes and unentered costs. Operating cash surplus is not accounting net income." : "Direct charges and rebates omit wider effects on prices, employment, abatement costs, and welfare. Retained public funds are not assigned an extra emissions benefit."} <a href="${REPO}/blob/main/docs/METHODOLOGY.md" target="_blank" rel="noreferrer">See every formula.</a></p></div></div></details>`;
  $("#view-results").addEventListener("click", () => {
    $("#results-heading").focus();
    $("#results-heading").scrollIntoView({ block: "start" });
  });
  $("#edit-assumptions").addEventListener("click", () => {
    $("#assumptions-heading").focus();
    $("#assumptions-heading").scrollIntoView({ block: "start" });
  });
  bindDisclosures();
  $("#scenario-form").addEventListener("submit", (e) => e.preventDefault());
  $("#scenario-form").addEventListener("input", onInput);
  $("#scenario-form").addEventListener("keydown", (event) => {
    if (stepImportedRange(event)) onInput(event);
  });
  $("#reset").addEventListener("click", () => {
    persistScenario({ ...defaults[mode] });
    renderLab();
    $("#reset").focus();
    toast("Default assumptions restored.");
  });
  document.querySelectorAll("[data-preset]").forEach((b) =>
    b.addEventListener("click", () => {
      persistScenario({
        ...presets[mode].find((p) => p.id === b.dataset.preset).input,
      });
      renderLab();
      document.querySelector(`[data-preset="${b.dataset.preset}"]`).focus();
    }),
  );
  $("#save-scenario").addEventListener("click", saveScenario);
  $("#download").addEventListener("click", download);
  $("#download-report").addEventListener("click", downloadReport);
  $("#share").addEventListener("click", share);
  $("#export-scenario-file").addEventListener("click", exportScenarioFile);
  $("#scenario-file-input").addEventListener("change", readScenarioFile);
  renderStorageNotice();
  renderResults();
  renderSaved();
}
function onInput(event) {
  snapRange(event.target);
  updateDraft();
}
function updateDraft() {
  const form = $("#scenario-form");
  synchronizeReadouts(form, formats);
  const { values: data, invalid } = readDraft(form);
  document.querySelectorAll("[data-preset]").forEach((button) => {
    const preset = presets[mode].find(
      (item) => item.id === button.dataset.preset,
    );
    button.setAttribute(
      "aria-pressed",
      String(Object.keys(data).every((key) => preset.input[key] === data[key])),
    );
  });
  if (invalid.length) {
    const control = invalid[0];
    invalid.forEach(revealInvalidControl);
    $("#form-error").textContent =
      control.name === "horizonYears"
        ? "Enter a whole number of years from 1 to 30. Results still show your last valid scenario."
        : `Enter a valid ${control.labels[0].textContent.toLowerCase()} between ${num(Number(control.min))} and ${num(Number(control.max))}. Results still show your last valid scenario.`;
    setActionsDisabled(true);
    return;
  }
  try {
    (mode === "business" ? calculateBusiness : calculateScenario)(data);
  } catch {
    $("#form-error").textContent =
      "Check the input values. Results still show your last valid scenario.";
    setActionsDisabled(true);
    return;
  }
  $("#form-error").textContent = "";
  setActionsDisabled(false);
  persistScenario(data);
  if (mode === "business") $("#timing-summary").textContent = timingSummary();
  else $("#policy-assumption-summary").textContent = policyAssumptionSummary();
  renderResults();
}
function setActionsDisabled(value) {
  ["save-scenario", "download", "download-report", "share"].forEach((id) => {
    $(`#${id}`).disabled = value;
  });
  for (const id of ["download-sensitivity", "download-investment-matrix", "download-policy-sensitivity",
    "download-rebate-coverage", "download-rebate-targeting", "targeting-count"]) {
    const control = $(`#${id}`);
    if (control) control.disabled = value;
  }
  document.querySelectorAll(".coverage-action").forEach((button) => {
    button.disabled = value;
  });
  $("#result-status").hidden = !value;
}
function metric(label, value, detail, kind, featured = false) {
  return `<article class="metric ${featured ? "featured" : ""}"><p class="metric-label">${icon(kind)}${label}</p><p class="metric-value">${value}</p><p class="metric-detail">${detail}</p></article>`;
}
function bindRebateCoverage(report) {
  const download = $("#download-rebate-coverage");
  download.addEventListener("click", () => {
    if (mode !== "policy" || download.disabled || $("#download-rebate-coverage") !== download) return;
    downloadCSV(rebateCoverageToCSV(report), "rebate-coverage");
    toast("Rebate thresholds exported with all five household groups.");
  });
  for (const row of report.rows) {
    if (row.status !== "reachable" || row.retainedAtThreshold === null) continue;
    const selector = `#apply-rebate-${row.id}`;
    const button = $(selector);
    button.addEventListener("click", () => {
      if (mode !== "policy" || button.disabled || $("#download").disabled
          || $(selector) !== button || report.input.rebateShare === row.requiredShare) return;
      // Use the same off-grid representation as a shared scenario. A subsequent
      // slider edit snaps to the regular grid, never rounding another input.
      const slider = $("#rebateShare");
      slider.step = "any";
      slider.value = String(row.requiredShare);
      slider.dataset.previousValue = slider.value;
      updateDraft();
      $(selector).focus();
    });
  }
}
function bindRebateTargeting(report) {
  const download = $("#download-rebate-targeting");
  download.addEventListener("click", () => {
    if (mode !== "policy" || download.disabled || $("#download-rebate-targeting") !== download) return;
    downloadCSV(rebateTargetingToCSV(report), "rebate-targeting");
    toast("Rebate comparison exported for all five groups.");
  });
  const select = $("#targeting-count");
  if (!select) return; // No comparison at the precision limit.
  select.addEventListener("change", () => {
    if (mode !== "policy" || select.disabled || $("#targeting-count") !== select) return;
    const plan = report.plans.find((p) => String(p.eligibleCount) === select.value);
    if (!plan || plan.eligibleCount === report.plans.length) {
      select.value = String(targetingCount);
      return;
    }
    targetingCount = plan.eligibleCount;
    // Leave the focused select and its live region mounted.
    $("#targeting-summary").textContent = targetingSummary(report, plan);
    $("#targeting-ledger").innerHTML = targetingTable(plan);
  });
}
function renderResults() {
  rememberDisclosures();
  current =
    mode === "business"
      ? calculateBusiness(state.business)
      : calculateScenario(state.policy);
  const sensitivity = mode === "business" ? buildCarbonPriceSensitivity(current.input) : null;
  const matrix = mode === "business" ? buildInvestmentMatrix(current.input) : null;
  const policySensitivity = mode === "policy" ? buildPolicyPriceSensitivity(current.input) : null;
  const coverage = mode === "policy" ? buildRebateCoverage(current.input) : null;
  const targeting = mode === "policy" ? buildRebateTargeting(current.input) : null;
  $("#result-content").innerHTML =
    mode === "business"
      ? businessResults(current)
        + sensitivityMarkup(sensitivity, disclosureState.get("business-sensitivity"))
        + investmentMatrixMarkup(matrix, disclosureState.get("investment-matrix"))
      : policyResults(current)
        + rebateCoverageMarkup(coverage, disclosureState.get("rebate-coverage"))
        + rebateTargetingMarkup(targeting, targetingCount, disclosureState.get("rebate-targeting"))
        + policySensitivityMarkup(policySensitivity, disclosureState.get("policy-sensitivity"));
  bindDisclosures();
  if (coverage) bindRebateCoverage(coverage);
  if (targeting) bindRebateTargeting(targeting);
  if (matrix) {
    const download = $("#download-investment-matrix");
    download.addEventListener("click", () => {
      if (mode !== "business" || download.disabled || $("#download-investment-matrix") !== download) return;
      downloadCSV(investmentMatrixToCSV(matrix), "investment-matrix");
      toast("Investment matrix exported with the assumptions and every price and rate pair.");
    });
  }
  if (sensitivity) $("#download-sensitivity").addEventListener("click", () => {
    if (mode !== "business" || $("#download-sensitivity")?.disabled) return;
    downloadCSV(sensitivityToCSV(sensitivity), "price-sensitivity");
    toast("Sensitivity CSV exported with every price, assumption and annual cash-flow row.");
  });
  if (policySensitivity) $("#download-policy-sensitivity").addEventListener("click", () => {
    if (mode !== "policy" || $("#download-policy-sensitivity")?.disabled) return;
    downloadCSV(policySensitivityToCSV(policySensitivity), "price-sensitivity");
    toast("Policy sensitivity CSV exported with every price, assumption and household row.");
  });
  const announcement =
    mode === "business"
      ? `Annual net cash effect ${money(current.annualBenefit)}. ${current.avoidedTonnes > 0 && current.avoidedTonnes < 0.1 ? "less than 0.1" : num(current.avoidedTonnes, 1)} tonnes avoided. Simple payback ${current.paybackYears === null ? "not defined" : years(current.paybackYears) + " years"}. Net present value over ${current.input.horizonYears} years at ${inputNumber(current.input.discountRate)} percent: ${current.netPresentValue === null ? "not defined" : money(current.netPresentValue)}.`
      : `Annual dividend ${money(current.dividend)}. ${spokenPercent(current.reductionRate * 100)} percent modeled reduction.`;
  clearTimeout(announcementTimer);
  const region = $("#result-announcement");
  announcementTimer = setTimeout(() => {
    region.textContent = announcement;
  }, 300);
}
function businessResults(s) {
  const payback =
    s.paybackYears === null
      ? "—"
      : s.paybackYears > 0 && s.paybackYears < 0.1
        ? "&lt;0.1"
        : years(s.paybackYears);
  return `${investmentMarkup(s, disclosureState.get("business-cashflow"))}<div class="metrics summary-metrics">${metric("Annual net cash effect", cash(s.annualBenefit), "Operating change + avoided carbon charge", "wallet", true)}${metric("Emissions avoided", `${esc(tonnes(s.avoidedTonnes))}<span class="metric-unit">t</span>`, `${formats.reductionPercent(s.input.reductionPercent)} of baseline CO₂e / year`, "leaf")}${metric("Simple payback", `${payback}${s.paybackYears !== null ? '<span class="metric-unit">yrs</span>' : ""}`, s.paybackYears === null ? (s.annualBenefit <= 0 ? "No payback with a nonpositive yearly cash effect" : "No finite representable payback") : "Upfront cost ÷ yearly net cash effect", "clock")}</div><details class="table-panel report-details" data-disclosure="business-annual"${disclosureOpen("business-annual")}><summary>Annual business details</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Annual business comparison, horizontally scrollable"><table><thead><tr><th scope="col">Measure</th><th scope="col">Current operations</th><th scope="col">With investment</th></tr></thead><tbody><tr><td>Emissions · t CO₂e</td><td>${esc(tonnes(s.input.annualTonnes))}</td><td>${esc(tonnes(s.remainingTonnes))}</td></tr><tr><td>Carbon charge</td><td>${money(s.baselineCarbonCost)}</td><td>${money(s.futureCarbonCost)}</td></tr><tr><td>Operating cash surplus</td><td>${money(s.baselineProfit)}</td><td>${money(s.futureProfit)}</td></tr><tr><td>Operating cash margin</td><td>${pct(s.baselineMargin)}</td><td>${pct(s.futureMargin)}</td></tr><tr><td>Cumulative through year one</td><td>—</td><td class="${s.yearOneNetBenefit >= 0 ? "positive" : "negative"}">${signed(s.yearOneNetBenefit)}</td></tr></tbody></table></div></details>`;
}
function policyResults(s) {
  const max = Math.max(...s.households.map((h) => Math.abs(h.net))) || 1;
  return `<div class="metrics">${metric("Annual household dividend", cash(s.dividend), "Equal payment to each household", "wallet", true)}${metric("Modeled emissions cut", `${percentNumber(s.reductionRate * 100)}<span class="metric-unit">%</span>`, `${esc(tonnes(s.avoidedTonnes, 2))} t CO₂e / household / year`, "leaf")}${metric("Retained public funds", cash(s.publicFundsPerHousehold), "Per household / year", "people")}</div><section class="chart-panel"><div class="section-heading"><div><h2>Who receives more than they pay?</h2><p>Annual dividend minus carbon charge · USD per household · relative bar scale</p></div><span class="tag">${s.input.carbonPrice === 0 ? "No carbon charge" : s.winners + " of 5 groups ≥ $0"}</span></div><div class="policy-bars" role="img" aria-label="Net annual transfers by income group. Bar lengths scale to the largest absolute transfer in this scenario. Rounded values are in the table below; CSV preserves calculation precision.">${s.households.map((h) => `<div class="policy-bar-row"><span>${h.label}</span><div class="bar-track"><span class="bar ${h.net >= 0 ? "positive" : "negative"}" style="width:${(Math.abs(h.net) / max) * 48}%"></span></div><output class="${h.net >= 0 ? "positive" : "negative"}">${signed(h.net)}</output></div>`).join("")}</div><div class="bar-labels"><span>Net charge</span><span>Net dividend</span></div><p class="chart-interpretation">Collected revenue is balanced (amounts rounded): <strong>${money(s.averageTax)}</strong> per household becomes <strong>${money(s.dividend)}</strong> in dividends and <strong>${money(s.publicFundsPerHousehold)}</strong> in retained funds.</p><p class="policy-scope">Direct transfers only. Effects on prices, employment, abatement costs and welfare are excluded; retained funds have no modeled emissions benefit.</p></section><details class="table-panel report-details" data-disclosure="policy-table"${disclosureOpen("policy-table")}><summary>Five illustrative household groups</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Household charges and transfers, horizontally scrollable"><table class="policy-table"><thead><tr><th scope="col">Income group</th><th scope="col">Income / yr</th><th scope="col">Charge / yr</th><th scope="col">Net transfer / yr</th></tr></thead><tbody>${s.households.map((h) => `<tr><td>${h.label}</td><td>${money(h.income)}</td><td>${money(h.tax)}</td><td class="${h.net >= 0 ? "positive" : "negative"}">${signed(h.net)}</td></tr>`).join("")}</tbody></table></div></details>`;
}
function renderSaved() {
  rememberDisclosures();
  const saved = state.saved.filter((s) => s.mode === mode);
  $("#save-count").textContent = `${saved.length} / 3 saved`;
  $("#saved-content").innerHTML = saved.length
    ? `<div class="saved-grid">${saved
        .map((s) => {
          const r =
            mode === "business"
              ? calculateBusiness(s.input)
              : calculateScenario(s.input);
          return `<article class="saved-item"><h3>${esc(s.name)}</h3><p>${formats.carbonPrice(s.input.carbonPrice)}${mode === "business" ? ` · ${formats.reductionPercent(s.input.reductionPercent)} lower emissions` : ` · ${formats.rebateShare(s.input.rebateShare)} returned`}</p><div class="saved-number">${mode === "business" ? (r.netPresentValue === null ? "Not defined" : `${r.netPresentValue > 0 ? "+" : ""}${cash(r.netPresentValue)}`) : cash(r.dividend)}</div><p>${mode === "business" ? "net present value" : "annual household dividend"}</p>${mode === "business" ? `<p class="saved-timing">${s.input.horizonYears} years · ${inputNumber(s.input.discountRate)}% real rate</p><p class="saved-details">${cash(r.annualBenefit)} annual net cash effect<br>${r.paybackYears === null ? (r.annualBenefit <= 0 ? "No payback (nonpositive yearly effect)" : "No finite representable payback") : years(r.paybackYears) + " years simple payback"}</p>` : `<p class="saved-details">${pct(r.reductionRate * 100)} modeled emissions cut</p>`}<div class="saved-actions"><button type="button" data-load="${esc(s.id)}" aria-label="Load ${esc(s.name)}">Load</button><button type="button" data-remove="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">Remove</button></div></article>`;
        })
        .join("")}</div><div id="comparison-content"></div>`
    : '<p class="empty-saved">A useful comparison starts with one scenario. Adjust your assumptions, then select “Save scenario.”</p>';
  if (saved.length) renderComparison();
  else comparisonReferences[mode] = null;
  document.querySelectorAll("[data-load]").forEach((b) =>
    b.addEventListener("click", () => {
      const found = state.saved.find((s) => s.id === b.dataset.load);
      if (!found) return;
      persistScenario({ ...found.input });
      renderLab();
      $("#reset").focus();
      toast(`${found.name} loaded.`);
    }),
  );
  document.querySelectorAll("[data-remove]").forEach((b) =>
    b.addEventListener("click", () => {
      workspace.removeScenario(b.dataset.remove, mode);
      renderStorageNotice();
      renderSaved();
      $("#saved-title").focus();
      toast("Saved scenario removed.");
    }),
  );
  renderScenarioFiles();
}
function renderComparison() {
  rememberDisclosures();
  const saved = state.saved.filter((item) => item.mode === mode);
  if (saved.length < 2) {
    $("#comparison-content").innerHTML = '<p class="comparison-explanation">Save a second case to compare every assumption and the main outcomes, then export the comparison.</p>';
    comparisonReferences[mode] = saved[0]?.id ?? null;
    return;
  }
  if (!saved.some((item) => item.id === comparisonReferences[mode]))
    comparisonReferences[mode] = saved[0].id;
  const comparison = buildComparison(mode, saved, comparisonReferences[mode]);
  $("#comparison-content").innerHTML = comparisonMarkup(comparison, disclosureState.get(`${mode}-comparison-assumptions`));
  bindDisclosures();
  $("#comparison-reference").addEventListener("change", (event) => {
    const selected = state.saved.filter((item) => item.mode === mode)
      .find((_, index) => String(index) === event.target.value);
    if (!selected) return;
    comparisonReferences[mode] = selected.id;
    renderComparison();
    $("#comparison-reference").focus();
    toast("Comparison reference updated. Saved assumptions are unchanged.");
  });
  $("#download-comparison").addEventListener("click", () => {
    const records = state.saved.filter((item) => item.mode === mode);
    downloadCSV(comparisonToCSV(mode, records, comparisonReferences[mode]), "comparison");
    toast("Saved comparison CSV exported with inputs, differences, units, and app version.");
  });
}
function newScenarioId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function saveScenario() {
  const result = workspace.saveScenario(mode, state[mode], newScenarioId());
  renderStorageNotice();
  renderSaved();
  if (result.outcome === "full") {
    toast("Three scenarios saved. Remove one to save another.");
    return;
  }
  if (result.outcome === "duplicate") {
    toast("This scenario is already saved. Change an assumption to compare.");
    return;
  }
  toast(
    result.persisted
      ? "Scenario saved in this browser."
      : "Scenario kept for this session. Export or copy a link to keep it.",
  );
}
function renderScenarioFiles(focusPreview = false) {
  const button = $("#export-scenario-file");
  if (!button) return;
  button.disabled = state.saved.length === 0;
  $("#scenario-file-count").textContent = `${state.saved.length} saved ${state.saved.length === 1 ? "case" : "cases"} across both labs`;
  const preview = $("#scenario-file-preview");
  if (!pendingScenarioFile) {
    preview.innerHTML = "";
    return;
  }
  const focused = document.activeElement?.id;
  const openedCases = new Set([...document.querySelectorAll("details[data-file-case]")]
    .filter(detail => detail.open).map(detail => detail.dataset.fileCase));
  const plan = workspace.previewScenarioImport(pendingScenarioFile.data.scenarios);
  preview.innerHTML = scenarioFilePreview(pendingScenarioFile.data, pendingScenarioFile.name, plan, openedCases);
  $("#confirm-scenario-import").addEventListener("click", confirmScenarioImport);
  $("#cancel-scenario-import").addEventListener("click", cancelScenarioImport);
  if (focusPreview) $("#file-preview-heading").focus();
  else if (focused === "cancel-scenario-import") $("#cancel-scenario-import").focus();
  else if (focused === "confirm-scenario-import") {
    (plan.outcome === "ready" ? $("#confirm-scenario-import") : $("#file-preview-heading")).focus();
  }
  else if (/^file-case-summary-\d+$/.test(focused || "")) $(`#${focused}`)?.focus();
}
function exportScenarioFile() {
  try {
    const content = serializeScenarioFile(state.saved);
    downloadFile(content, "application/json;charset=utf-8", "carbon-commons-saved-scenarios.json");
    $("#scenario-file-error").textContent = "";
    $("#scenario-file-status").textContent = `Exported ${state.saved.length} saved ${state.saved.length === 1 ? "case" : "cases"} across both labs. The current unsaved form is not included.`;
  } catch (error) {
    $("#scenario-file-error").textContent = error.message;
  }
}
async function readScenarioFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const request = ++scenarioFileRequest;
  pendingScenarioFile = null;
  event.target.value = "";
  $("#scenario-file-error").textContent = "";
  $("#scenario-file-status").textContent = "Reading scenario file…";
  renderScenarioFiles();
  try {
    if (file.size > MAX_SCENARIO_FILE_BYTES) throw new Error("This file exceeds the 32 KiB scenario-file limit.");
    const bytes = await file.arrayBuffer();
    if (request !== scenarioFileRequest) return;
    if (bytes.byteLength > MAX_SCENARIO_FILE_BYTES) throw new Error("This file exceeds the 32 KiB scenario-file limit.");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const data = parseScenarioFile(text);
    pendingScenarioFile = { name: file.name, data };
    $("#scenario-file-status").textContent = "File validated. Review its cases, then choose whether to add them.";
    renderScenarioFiles(true);
  } catch (error) {
    if (request !== scenarioFileRequest) return;
    pendingScenarioFile = null;
    $("#scenario-file-status").textContent = "";
    $("#scenario-file-error").textContent = `File was not added. ${error.message}`;
    renderScenarioFiles();
  }
}
function cancelScenarioImport() {
  scenarioFileRequest++;
  pendingScenarioFile = null;
  $("#scenario-file-error").textContent = "";
  $("#scenario-file-status").textContent = "Import canceled. Saved cases are unchanged.";
  renderScenarioFiles();
  $("#scenario-file-input").focus();
}
function confirmScenarioImport() {
  if (!pendingScenarioFile) return;
  try {
    const result = workspace.importScenarios(pendingScenarioFile.data.scenarios, newScenarioId, mode);
    renderStorageNotice();
    if (result.outcome === "full") {
      $("#scenario-file-status").textContent = "Saved cases changed or there is not enough room. Review the current capacity before trying again.";
      renderSaved();
      $("#file-preview-heading").focus();
      return;
    }
    scenarioFileRequest++;
    pendingScenarioFile = null;
    $("#scenario-file-error").textContent = "";
    $("#scenario-file-status").textContent = result.outcome === "duplicate"
      ? "All of these assumptions are already saved. Existing cases were kept."
      : `Added ${result.added} saved ${result.added === 1 ? "case" : "cases"}; skipped ${result.skipped} matching ${result.skipped === 1 ? "case" : "cases"}. ${result.persisted ? "Saved in this browser." : "Kept for this session only. Export saved cases to keep a copy."}`;
    renderSaved();
    $("#scenario-files-heading").focus();
  } catch (error) {
    $("#scenario-file-error").textContent = `Cases were not added. ${error.message}`;
  }
}
function download() {
  const csv =
    mode === "business" ? businessToCSV(current) : scenarioToCSV(current);
  downloadCSV(csv, "scenario");
  toast("Scenario CSV exported with inputs and units.");
}
function downloadCSV(csv, kind) {
  downloadFile(csv, "text/csv;charset=utf-8", `carbon-commons-${mode}-${kind}.csv`);
}
function downloadReport() {
  const button = $("#download-report");
  if (!button || button.disabled || !["business", "policy"].includes(mode)) return;
  downloadFile(scenarioReportHTML(mode, current.input), "text/html;charset=utf-8",
    `carbon-commons-${mode}-report.html`);
  toast("Scenario report exported. Open it offline or print from your browser.");
}
function downloadFile(content, type, filename) {
  const url = URL.createObjectURL(
    new Blob([content], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function dismissShareFallback(restoreFocus = false) {
  const area = shareFallback;
  shareFallback = null;
  if (area) area.remove();
  if (restoreFocus) $("#share")?.focus();
}
async function share() {
  const request = ++shareRequest;
  const url = new URL(location.href);
  url.hash = buildHash(mode, state[mode]);
  url.search = "";
  dismissShareFallback();
  try {
    await navigator.clipboard.writeText(url.href);
    if (request === shareRequest)
      toast("Scenario link copied. It contains your current input values.");
  } catch {
    if (request !== shareRequest) return;
    const area = document.createElement("textarea");
    shareFallback = area;
    area.value = url.href;
    area.setAttribute("aria-label", "Scenario link");
    area.className = "share-fallback";
    document.body.append(area);
    area.focus();
    area.select();
    toast("Copy the selected scenario link, then press Escape.");
    area.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissShareFallback(true);
      }
    });
    area.addEventListener(
      "blur",
      () => {
        if (shareFallback === area) dismissShareFallback();
      },
      { once: true },
    );
  }
}
function renderContribute() {
  $("#app").innerHTML =
    `<div class="contribute-intro"><section class="contribute-hero"><span class="tag">Open source · MIT licensed</span><h2>Small contributions.<br>Useful climate conversations.</h2><p>Help make the economics of a lower-carbon economy easier to explore. Bring your business knowledge, research skills, or code.</p><a class="btn btn-primary" href="${REPO}" target="_blank" rel="noreferrer">Explore the repository</a></section><section class="roadmap-card"><h2>Choose a useful starting point</h2><div class="roadmap-step"><span class="step-marker">1</span><div><h3>Reproduce a scenario</h3><p>Try a preset, change an assumption, and export the numbers. Every formula is documented and tested.</p></div></div><div class="roadmap-step"><span class="step-marker">2</span><div><h3>Improve one thing</h3><p>Validate a business case, improve accessibility, or propose a sourced extension to the model.</p></div></div><div class="roadmap-step"><span class="step-marker">3</span><div><h3>Share your evidence</h3><p>Open a focused pull request with a reproducible example, your assumptions, and relevant tests.</p></div></div></section></div><section class="achievement-section"><h2>Three ways to make this better</h2><p>The project grows through useful work at the intersection of business, economics, and the environment.</p><div class="achievement-list"><article class="achievement-card"><span class="tag">Business</span><h3>Build a sourced case study</h3><p>Document a small-business transition with transparent costs, savings, emissions boundaries, and uncertainty.</p></article><article class="achievement-card"><span class="tag">Economics</span><h3>Test what drives the result</h3><p>Explore discounting, asset life, household incidence, or sensitivity. Explain where the simple model stops.</p></article><article class="achievement-card"><span class="tag">Environment</span><h3>Make emissions inputs stronger</h3><p>Propose a versioned emissions-factor dataset with sources, geographic scope, units, and licensing.</p></article></div></section><div class="below-lab"><div class="context-note"><h3>Contribute with confidence</h3><p><a href="${REPO}/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer">Read the contribution guide</a>, browse <a href="${REPO}/issues" target="_blank" rel="noreferrer">open issues</a>, or ask a substantive question in <a href="${REPO}/discussions" target="_blank" rel="noreferrer">Discussions</a>.</p></div><div class="context-note"><h3>A deliberately transparent model</h3><p>Presets use hypothetical data. You can inspect <a href="${REPO}/blob/main/docs/METHODOLOGY.md" target="_blank" rel="noreferrer">the formulas and sources</a> and run the same numerical checks locally.</p></div></div>`;
}
function route() {
  scenarioFileRequest++;
  pendingScenarioFile = null;
  rememberDisclosures();
  shareRequest++;
  dismissShareFallback();
  clearTimeout(toastTimer);
  $("#toast").textContent = "";
  $("#toast").classList.remove("show");
  clearTimeout(announcementTimer);
  $("#result-announcement").textContent = "";
  const parsed = parseHash(location.hash);
  mode = parsed.mode;
  if (parsed.input) {
    persistScenario(parsed.input);
  }
  if (location.hash.includes("?"))
    history.replaceState(
      null,
      "",
      `${location.pathname}${location.search}#${mode}`,
    );
  document.querySelectorAll("[data-route]").forEach((a) => {
    const selected = a.dataset.route === mode;
    a.classList.toggle("active", selected);
    if (selected) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("#page-title").innerHTML =
    mode === "business"
      ? "Explore a lower-carbon investment."
      : mode === "policy"
        ? "Understand the carbon-price trade-off."
        : "Build a more useful climate lab.";
  $("#hero-copy").innerHTML =
    mode === "business"
      ? 'Change the assumptions. See the costs, cash flows and emissions together.'
      : mode === "policy"
        ? 'Explore a carbon price and equal household rebates. See who pays and who receives.'
        : 'Improve the evidence, test an assumption, or make this open tool easier to use.';
  document.title = `Carbon Commons — ${mode === "business" ? "Business lab" : mode === "policy" ? "Policy lab" : "Build together"}`;
  if (mode === "contribute") renderContribute();
  else renderLab();
  if (parsed.error) toast(parsed.error);
}
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  $("#main").focus();
  $("#main").scrollIntoView();
});
window.addEventListener("storage", (event) => {
  if (event.storageArea && event.storageArea !== storage) return;
  if (event.key === STORAGE_KEY || event.key === null) {
    workspace.refresh(mode);
    if (mode !== "contribute") {
      renderStorageNotice();
      renderSaved();
    }
  }
});
window.addEventListener("hashchange", route);
route();
