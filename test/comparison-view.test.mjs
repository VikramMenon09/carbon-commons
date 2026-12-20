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

test("zero-investment comparisons distinguish nonpositive cash effects from a defined zero payback", () => {
  const html = comparisonMarkup(buildComparison("business", [
    record("loss", { ...BUSINESS_DEFAULTS, investment: 0, annualSavings: -5000 }),
    record("zero", { ...BUSINESS_DEFAULTS, investment: 0, annualSavings: -3750 }),
    record("gain", { ...BUSINESS_DEFAULTS, investment: 0, annualSavings: -1000 }),
  ]));
  const displayedRow = (label) => {
    const row = html.match(new RegExp(`<tr><th scope="row">${label}<span[\\s\\S]*?</tr>`))?.[0];
    assert.ok(row, `Missing comparison row: ${label}`);
    return [...row.matchAll(/<span class="comparison-value">([^<]*)<\/span>/g)].map(([, value]) => value);
  };
  assert.deepEqual(displayedRow("Annual net cash effect"), ["-1,250", "0", "2,750"]);
  assert.deepEqual(displayedRow("Simple payback"), ["Not defined", "Not defined", "0"]);
  assert.match(html, /Simple payback is “Not defined” when the annual net cash effect is zero or negative, even with zero upfront cost\./);
  assert.match(html, /“Not defined” also marks ratios, nonzero discounted amounts or differences that cannot be represented as finite numbers\./);
  assert.match(html, /A difference involving an undefined source value also stays “Not defined”\./);
});

test("policy percentage differences are labeled in percentage points", () => {
  const html = comparisonMarkup(buildComparison("policy", [
    record("a", DEFAULTS, "Shared", "policy"),
    record("b", { ...DEFAULTS, rebateShare: 100 }, "Full", "policy"),
  ]));
  assert.match(html, /Change: \+25 percentage points/);
  assert.match(html, /relative growth rates/);
  assert.doesNotMatch(html, /Compare investment results/);
  assert.ok(html.includes('<p class="comparison-explanation">Values are rounded for display; CSV retains calculation precision, inputs, units, and the app version. “Not defined” means a source ratio, discounted amount or difference cannot be represented as a finite number. Percentage changes here are differences in percentage points, not relative growth rates.</p>'));
  assert.doesNotMatch(html, /Simple payback is “Not defined”/);
  assert.equal((html.match(/scope="row"/g) || []).length, 17);
});


test("saving a rebate threshold alongside its neighbors keeps all three shares distinct", () => {
  const shares = [87.49999999999999, 87.5, 87.50000000000001];
  const comparison = buildComparison("policy", shares.map((rebateShare, index) =>
    record(String(index), { ...DEFAULTS, rebateShare }, `Case ${index}`, "policy")
  ));
  const html = comparisonMarkup(comparison, true);
  const row = html.split("<tr>").find((part) => part.includes("Revenue returned to households"));
  const cells = [...row.matchAll(/<span class="comparison-value">([^<]*)<\/span>/g)];
  assert.deepEqual(cells.map(([, value]) => value), shares.map(String));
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
