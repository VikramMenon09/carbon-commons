import test from "node:test";
import assert from "node:assert/strict";
import { scenarioFilePreview } from "../dist/scenario-file-view.js";
import { BUSINESS_DEFAULTS } from "../dist/business.js";
import { DEFAULTS } from "../dist/model.js";
import { APP_VERSION } from "../dist/version.js";

const file = {
  appVersion: "1.6.0",
  scenarios: [
    { mode: "business", name: "Plant <one> & café", input: { ...BUSINESS_DEFAULTS, annualTonnes: 0.0000001, carbonPrice: 60.25 } },
    { mode: "policy", name: 'Household "two"', input: { ...DEFAULTS, response: 12.3456789012345 } },
  ],
};
const plan = { outcome: "ready", added: 2, skipped: 1, counts: { business: 2, policy: 1 }, capacity: { business: 2, policy: 3 } };

test("scenario-file preview exposes exact inputs with labels, units and version context", () => {
  const before = JSON.stringify({ file, plan });
  const html = scenarioFilePreview(file, "saved-cases.json", plan);
  assert.match(html, /2 new cases can be added\. 1 matching case will be skipped/);
  assert.match(html, /After adding: 2 business and 1 policy cases/);
  assert.match(html, new RegExp(`Results will use Carbon Commons ${APP_VERSION.replaceAll(".", "\\.")}`));
  assert.match(html, /hypothetical assumptions/);
  for (const record of file.scenarios) {
    for (const value of Object.values(record.input)) assert.ok(html.includes(String(value)));
  }
  for (const label of ["Annual revenue", "Annual operating costs", "Baseline emissions", "Carbon price",
    "Emissions reduction", "Upfront investment", "Annual operating change: savings (+) or added costs (-) excluding carbon charge", "Analysis period",
    "Annual real discount rate", "Revenue returned", "Assumed reduction at $100/t", "Average household size"])
    assert.ok(html.includes(label), label);
  for (const unit of ["constant USD / year", "tonnes CO2e / year", "constant USD / tonne CO2e",
    "% of baseline emissions", "constant USD, year 0", "years", "USD / tonne CO2e", "people"])
    assert.ok(html.includes(unit), unit);
  assert.match(html, /aria-labelledby="file-preview-heading"/);
  assert.match(html, /id="file-preview-heading" tabindex="-1"/);
  assert.doesNotMatch(html, /id="confirm-scenario-import" disabled/);
  assert.equal(JSON.stringify({ file, plan }), before);
});

test("a negative operating-change preview identifies added costs separately from carbon charges", () => {
  const signedFile = {
    ...file,
    scenarios: [{ mode: "business", name: "Recurring operating cost", input: { ...BUSINESS_DEFAULTS, annualSavings: -5000 } }],
  };
  const html = scenarioFilePreview(signedFile, "operating-cost.json", {
    outcome: "ready", added: 1, skipped: 0,
    counts: { business: 1, policy: 0 }, capacity: { business: 3, policy: 3 },
  });
  assert.ok(html.includes("<dt>Annual operating change: savings (+) or added costs (-) excluding carbon charge</dt><dd>-5000 <span>constant USD / year</span></dd>"));
  assert.doesNotMatch(html, /Annual operating savings/);
  assert.equal(signedFile.scenarios[0].input.annualSavings, -5000);
});

test("file metadata and case names cannot inject preview markup", () => {
  const html = scenarioFilePreview(file, '<img src=x onerror="attack()">.json', plan);
  assert.doesNotMatch(html, /<img|<one>|<script/);
  assert.match(html, /&lt;img src=x onerror=&quot;attack\(\)&quot;&gt;/);
  assert.match(html, /Plant &lt;one&gt; &amp; café/);
  assert.match(html, /Household &quot;two&quot;/);
});

test("full or duplicate plans cannot be confirmed and explain the preserved cases", () => {
  const full = scenarioFilePreview(file, "file.json", { ...plan, outcome: "full", capacity: { business: 0, policy: 1 } });
  assert.match(full, /Free slots: 0 business, 1 policy/);
  assert.match(full, /no partial import/);
  assert.match(full, /Adding this file would need room for/);
  assert.doesNotMatch(full, /After adding:/);
  assert.match(full, /id="confirm-scenario-import" disabled/);
  const duplicate = scenarioFilePreview(file, "file.json", { ...plan, outcome: "duplicate", added: 0, skipped: 2 });
  assert.match(duplicate, /Existing names and cases will be kept/);
  assert.match(duplicate, /Your library has/);
  assert.match(duplicate, /id="confirm-scenario-import" disabled/);
});

test("reviewed case disclosures retain their open state when capacity is refreshed", () => {
  const html = scenarioFilePreview(file, "file.json", plan, new Set(["1"]));
  assert.match(html, /data-file-case="0"><summary id="file-case-summary-0"/);
  assert.match(html, /data-file-case="1" open><summary id="file-case-summary-1"/);
});
