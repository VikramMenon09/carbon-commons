import test from "node:test";
import assert from "node:assert/strict";
import { buildRebateCoverage } from "../dist/rebate-coverage.js";
import { rebateCoverageMarkup } from "../dist/rebate-coverage-view.js";

test("each feasible rebate is a button and theoretical over-budget shares remain visible", () => {
  const report = buildRebateCoverage();
  const before = structuredClone(report);
  const html = rebateCoverageMarkup(report);
  assert.match(html, /data-disclosure="rebate-coverage">/);
  assert.match(html, /75% returned · \$190 retained per household/);
  assert.match(html, /Five synthetic groups · illustrative USD per household per year/);
  assert.match(html, /aria-label="Use 87.5% for Middle income"/);
  assert.match(html, /−\$95/);
  assert.match(html, /125%<span class="coverage-limit">Above 100%/);
  assert.match(html, /187\.5%<span class="coverage-limit">Above 100%/);
  assert.equal((html.match(/role="rowheader"/g) ?? []).length, 5);
  assert.equal((html.match(/class="coverage-mobile" aria-hidden="true">Required share</g) ?? []).length, 5);
  assert.equal((html.match(/>Over budget</g) ?? []).length, 2);
  assert.equal((html.match(/id="apply-rebate-/g) ?? []).length, 3);
  assert.doesNotMatch(html, /apply-rebate-q[45]/);
  assert.deepEqual(report, before);
});

test("the applied share uses exact identity even just below a model tie", () => {
  const exact = rebateCoverageMarkup(buildRebateCoverage({ rebateShare: 87.5 }), true);
  assert.match(exact, /data-disclosure="rebate-coverage" open/);
  assert.match(exact, /aria-disabled="true">Using 87.5%/);
  assert.match(exact, /87.5% returned · \$95 retained/);
  const below = rebateCoverageMarkup(buildRebateCoverage({ rebateShare: 87.49999999999999 }));
  assert.match(below, /87.49999999999999% returned/);
  assert.doesNotMatch(below, /aria-disabled="true"/);
});

test("zero charges and unrepresentable monetary evidence have distinct explanations and no controls", () => {
  const zero = rebateCoverageMarkup(buildRebateCoverage({ carbonPrice: 0 }));
  assert.match(zero, /No carbon charge/);
  assert.doesNotMatch(zero, /apply-rebate-|Above 100%|Precision limit|NaN|null/);
  const tiny = rebateCoverageMarkup(buildRebateCoverage({ carbonPrice: Number.MIN_VALUE }));
  assert.match(tiny, /87.5%/);
  assert.match(tiny, /Precision limit/);
  assert.doesNotMatch(tiny, /apply-rebate-|No carbon charge|NaN|null/);
  assert.match(tiny, /download-rebate-coverage/);
});

test("labels are literal text in table headings and control names", () => {
  const report = buildRebateCoverage();
  report.rows[0].label = '"><svg onload="alert(1)">';
  const html = rebateCoverageMarkup(report);
  assert.doesNotMatch(html, /<svg/);
  assert.match(html, /&quot;&gt;&lt;svg/);
});
