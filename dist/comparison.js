/** Pure comparisons of saved assumptions; no storage, DOM or caller outputs. */
import { calculateBusiness } from "./business.js";
import { calculateScenario, HOUSEHOLDS } from "./model.js";
import { validateInput } from "./state.js";
import { APP_VERSION } from "./version.js";

const BUSINESS_INPUTS = [
  ["revenue", "Annual revenue", "USD/year", "money"],
  [
    "operatingCost",
    "Annual operating cost before carbon charge",
    "USD/year",
    "money",
  ],
  ["annualTonnes", "Baseline emissions", "tonnes CO2e/year", "tonnes"],
  ["carbonPrice", "Carbon price", "USD/tonne CO2e", "money"],
  ["reductionPercent", "Assumed emissions reduction", "percent", "percent"],
  ["investment", "Upfront investment", "USD", "money"],
  [
    "annualSavings",
    "Annual operating change: savings (+) or added costs (-) excluding carbon charge",
    "USD/year",
    "money",
  ],
  ["horizonYears", "Analysis period", "years", "number"],
  ["discountRate", "Annual real discount rate", "percent", "percent"],
];

const BUSINESS_OUTPUTS = [
  ["baselineCarbonCost", "Baseline carbon charge", "USD/year", "money"],
  ["remainingTonnes", "Scenario emissions", "tonnes CO2e/year", "tonnes"],
  ["avoidedTonnes", "Avoided emissions", "tonnes CO2e/year", "tonnes"],
  ["futureCarbonCost", "Scenario carbon charge", "USD/year", "money"],
  ["avoidedCarbonCost", "Avoided carbon charge", "USD/year", "money"],
  [
    "baselineProfit",
    "Baseline operating cash surplus before income tax",
    "USD/year",
    "money",
  ],
  [
    "futureProfit",
    "Scenario operating cash surplus before income tax",
    "USD/year",
    "money",
  ],
  ["annualBenefit", "Annual net cash effect", "USD/year", "money"],
  ["paybackYears", "Simple payback", "years", "years"],
  [
    "yearOneNetBenefit",
    "Year-one incremental cash flow after investment",
    "USD",
    "money",
  ],
  ["baselineMargin", "Baseline operating cash margin", "percent", "percent"],
  ["futureMargin", "Scenario operating cash margin", "percent", "percent"],
  ["presentValueBenefits", "Present value of year-end net cash flows", "USD at year zero", "money"],
  ["netPresentValue", "Net present value over selected period", "USD at year zero", "money"],
  ["undiscountedNetBenefit", "Undiscounted net cash flow over selected period", "USD", "money"],
];

const POLICY_INPUTS = [
  ["carbonPrice", "Carbon price", "USD/tonne CO2e", "money"],
  ["rebateShare", "Revenue returned to households", "percent", "percent"],
  [
    "response",
    "Assumed reduction at USD 100 per tonne CO2e",
    "percent",
    "percent",
  ],
  ["householdSize", "Household size", "people/household", "number"],
];

const POLICY_OUTPUTS = [
  [
    "baselineTonnes",
    "Average baseline emissions",
    "tonnes CO2e/household/year",
    "tonnes",
  ],
  [
    "afterTonnes",
    "Average scenario emissions",
    "tonnes CO2e/household/year",
    "tonnes",
  ],
  [
    "avoidedTonnes",
    "Average avoided emissions",
    "tonnes CO2e/household/year",
    "tonnes",
  ],
  ["reductionPercent", "Modeled emissions reduction", "percent", "percent"],
  ["averageTax", "Average carbon charge", "USD/household/year", "money"],
  ["dividend", "Equal household dividend", "USD/household/year", "money"],
  [
    "publicFundsPerHousehold",
    "Retained public funds per household",
    "USD/household/year",
    "money",
  ],
  [
    "winners",
    "Groups with non-negative net transfer at a positive price",
    "groups",
    "number",
  ],
];

function savedText(value, label) {
  if (typeof value !== "string" || !value.trim() || value.length > 80) {
    throw new TypeError(
      `${label} must be nonblank text of at most 80 characters.`,
    );
  }
  return value;
}

function finiteValue(value) {
  // Models use null for undefined ratios. Never turn an absent/nonfinite value
  // into zero, and keep the minimum representable nonzero number intact.
  return typeof value === "number" && Number.isFinite(value)
    ? value === 0
      ? 0
      : value
    : null;
}

function makeRow(kind, definition, rawValues, referenceIndex) {
  const [key, label, unit, format] = definition;
  const values = rawValues.map(finiteValue);
  const reference = values[referenceIndex];
  return {
    key: kind === "input" ? `input.${key}` : key,
    label,
    unit,
    deltaUnit: format === "percent" ? "percentage points" : unit,
    kind,
    format,
    values,
    deltas: values.map((value) =>
      value === null || reference === null
        ? null
        : finiteValue(value - reference),
    ),
  };
}

/**
 * Compare 1–3 complete saved records of one mode in supplied order.
 * The reference index is zero-based. Omitted/undefined reference selects the
 * first record. Cases contain independent copies of the validated assumptions.
 * Every delta is case minus reference, in deltaUnit (not a relative percent).
 * A null value/delta has no finite representable result; no epsilon is applied.
 */
export function buildComparison(mode, records, referenceId) {
  if (mode !== "business" && mode !== "policy") {
    throw new TypeError("Comparison mode must be business or policy.");
  }
  if (!Array.isArray(records) || records.length < 1 || records.length > 3) {
    throw new RangeError("Compare between one and three saved scenarios.");
  }
  const seen = new Set();
  const cases = [];
  for (const record of records) {
    if (
      !record ||
      typeof record !== "object" ||
      Array.isArray(record) ||
      !["id", "name", "mode", "input"].every((key) =>
        Object.hasOwn(record, key),
      ) ||
      record.mode !== mode
    ) {
      throw new TypeError(
        "Every saved scenario must have the comparison mode.",
      );
    }
    const id = savedText(record.id, "Saved scenario ID");
    const name = savedText(record.name, "Saved scenario name");
    if (seen.has(id)) throw new TypeError("Saved scenario IDs must be unique.");
    seen.add(id);
    cases.push({ id, name, input: validateInput(mode, record.input) });
  }
  const selected = referenceId === undefined ? cases[0].id : referenceId;
  const referenceIndex = cases.findIndex(({ id }) => id === selected);
  if (referenceIndex < 0) {
    throw new TypeError(
      "Reference ID must identify one of the compared scenarios.",
    );
  }
  const calculate = mode === "business" ? calculateBusiness : calculateScenario;
  const results = cases.map(({ input }) => calculate(input));
  const inputs = mode === "business" ? BUSINESS_INPUTS : POLICY_INPUTS;
  const outputs = mode === "business" ? BUSINESS_OUTPUTS : POLICY_OUTPUTS;
  const rows = inputs.map((definition) =>
    makeRow(
      "input",
      definition,
      results.map((result) => result.input[definition[0]]),
      referenceIndex,
    ),
  );
  rows.push(
    ...outputs.map((definition) =>
      makeRow(
        "output",
        definition,
        results.map((result) =>
          mode === "policy" && definition[0] === "reductionPercent"
            ? result.reductionRate * 100
            : result[definition[0]],
        ),
        referenceIndex,
      ),
    ),
  );
  if (mode === "policy") {
    for (const household of HOUSEHOLDS) {
      rows.push(
        makeRow(
          "output",
          [
            `households.${household.id}.net`,
            `${household.label}: net transfer`,
            "USD/household/year",
            "money",
          ],
          results.map(
            (result) =>
              result.households.find(({ id }) => id === household.id).net,
          ),
          referenceIndex,
        ),
      );
    }
  }
  return { mode, referenceId: selected, referenceIndex, cases, rows };
}

function csvCell(value) {
  const text = value === null ? "Not defined" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Recompute from saved inputs; never accept an editable comparison result.
 * Structural labels use ordinals. Arbitrary names/IDs occur only in prefixed,
 * correctly quoted cells: remove exactly "Name: " or "ID: " to recover them.
 * Prefixing is a project spreadsheet-formula mitigation, not a universal
 * sanitizer for every spreadsheet or import workflow. Numbers use String's
 * round-trip representation, not the UI's display rounding.
 */
export function comparisonToCSV(mode, records, referenceId) {
  const comparison = buildComparison(mode, records, referenceId);
  const caseLabel = (index) => `Case ${index + 1}`;
  const lines = [
    ["Carbon Commons saved scenario comparison"],
    ["App version", APP_VERSION],
    ["Mode", comparison.mode],
    [
      "Scope",
      "Hypothetical comparative accounting; not causal effects, welfare analysis, a forecast or investment advice",
    ],
    [
      "Model scope",
      mode === "business"
        ? "Operating cash flow before income tax at constant user-entered assumptions"
        : "Five equally weighted synthetic household groups; not observed data",
    ],
    ["Period", mode === "business"
      ? "Annual operating metrics plus each case's selected investment horizon; signed year-end net cash flows and investment at year zero"
      : "One year; no calendar-year calibration"],
    ["Currency", mode === "business" ? "Illustrative constant USD; no calendar-year calibration or exchange-rate adjustment" : "Illustrative USD; no inflation or exchange-rate adjustment"],
    ...(mode === "business" ? [
      ["Investment assumptions", "User-chosen real rates; constant signed year-end net cash flows; no inflation; salvage value; replacement costs; financing or income taxes; no recommendation"],
      ["Operating change", "Positive annualSavings means savings; negative means added recurring costs; both exclude carbon charges. Annual net cash effect adds avoided carbon charges and can be negative"],
    ] : []),
    [
      "Difference",
      "Case value minus reference value; percent differences are percentage points",
    ],
    [
      "Not defined",
      mode === "business"
        ? "Simple payback needs a positive annual net cash effect; a source ratio, nonzero discounted amount or difference may have no finite representable value"
        : "A source ratio, discounted amount or difference has no finite representable value",
    ],
    [
      "Saved text encoding",
      "Names start with Name: and IDs with ID:; remove that prefix and one following space to recover the saved text",
    ],
    ["Reference case", caseLabel(comparison.referenceIndex)],
    [],
    ["Case", "Saved name", "Saved ID"],
    ...comparison.cases.map(({ id, name }, index) => [
      caseLabel(index),
      `Name: ${name}`,
      `ID: ${id}`,
    ]),
    [],
    [
      "Key",
      "Metric",
      "Kind",
      "Unit",
      "Change unit",
      ...comparison.cases.flatMap((_, index) => [
        `${caseLabel(index)} value`,
        `${caseLabel(index)} change`,
      ]),
    ],
    ...comparison.rows.map((row) => [
      row.key,
      row.label,
      row.kind,
      row.unit,
      row.deltaUnit,
      ...row.values.flatMap((value, index) => [value, row.deltas[index]]),
    ]),
  ];
  return `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
