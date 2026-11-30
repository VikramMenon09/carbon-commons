import test from "node:test";
import assert from "node:assert/strict";
import { buildComparison } from "../dist/comparison.js";
import { comparisonMarkup } from "../dist/comparison-view.js";
import { BUSINESS_DEFAULTS } from "../dist/business.js";
import { DEFAULTS } from "../dist/model.js";

const record = (id, input = BUSINESS_DEFAULTS, name = id, mode = "business") => ({ id, name, mode, input: { ...input } });

test("comparison labels remain text and tables identify each row, column and reference", () => {
  const html = comparisonMarkup(buildComparison("business", [
    record('a" autofocus="true', BUSINESS_DEFAULTS, '<img src=x onerror="bad()">'),
    record("b", { ...BUSINESS_DEFAULTS, annualSavings: 18000 }, "O'Brien & Co."),
  ]));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('value="a" autofocus='));
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt;/);
  assert.match(html, /O&#39;Brien &amp; Co\./);
  assert.equal((html.match(/<caption>/g) || []).length, 2);
  assert.equal((html.match(/scope="row"/g) || []).length, 24);
  assert.equal((html.match(/scope="col"/g) || []).length, 6);
  assert.equal((html.match(/tabindex="0" role="region"/g) || []).length, 2);
  assert.match(html, /Reference scenario/);
  assert.match(html, /Unsaved edits are excluded/);
});

test("undefined ratios and tiny negative differences are not presented as finite zero", () => {
  const html = comparisonMarkup(buildComparison("business", [
    record("a", { ...BUSINESS_DEFAULTS, annualTonnes: 0, annualSavings: 1e-12 }),
    record("b", { ...BUSINESS_DEFAULTS, annualTonnes: 0, annualSavings: 0 }),
  ]));
  assert.match(html, /Change: −1\.00e-12/);
  assert.match(html, /Not defined/);
  assert.ok(!html.includes("Change: −0<"));
  assert.ok(!html.includes("Infinity"));
});

test("policy percentage differences are labeled in percentage points", () => {
  const html = comparisonMarkup(buildComparison("policy", [
    record("a", DEFAULTS, "Shared", "policy"),
    record("b", { ...DEFAULTS, rebateShare: 100 }, "Full", "policy"),
  ]));
  assert.match(html, /Change: \+25 percentage points/);
  assert.match(html, /relative growth rates/);
  assert.doesNotMatch(html, /Compare investment results/);
  assert.equal((html.match(/scope="row"/g) || []).length, 17);
});


test("comparison assumption visibility is a view preference and never removes evidence", () => {
  const comparison = buildComparison("business", [record("base"), record("alternative", { ...BUSINESS_DEFAULTS, horizonYears: 10 })]);
  const closed = comparisonMarkup(comparison);
  const open = comparisonMarkup(comparison, true);
  assert.match(closed, /data-disclosure="business-comparison-assumptions"><summary>/);
  assert.match(open, /data-disclosure="business-comparison-assumptions" open>/);
  assert.equal((closed.match(/scope="row"/g) || []).length, 24);
  assert.equal(open.replace('data-disclosure="business-comparison-assumptions" open', 'data-disclosure="business-comparison-assumptions"'), closed);
});
