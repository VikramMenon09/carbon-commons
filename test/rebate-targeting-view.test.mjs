import test from "node:test";
import assert from "node:assert/strict";
import { buildRebateTargeting } from "../dist/rebate-targeting.js";
import { rebateTargetingMarkup, targetingSummary } from "../dist/rebate-targeting-view.js";

test("the preview compares all five household transfers with a fixed annual budget", () => {
  const report = buildRebateTargeting();
  const original = structuredClone(report);
  const html = rebateTargetingMarkup(report);
  assert.match(html, /data-disclosure="rebate-targeting">/);
  assert.match(html, /five synthetic households, \$2,850 goes to rebates and \$950 stays in public funds/);
  assert.match(html, /<label for="targeting-count">/);
  assert.match(html, /<option value="3" selected>3 groups \(lowest 60%\)/);
  assert.equal((html.match(/<option /g) ?? []).length, 4);
  assert.match(html, /role="status" aria-atomic="true">Each eligible household receives \$950, up from \$570/);
  assert.match(html, /<caption>Net transfers · illustrative USD per household per year/);
  assert.equal((html.match(/scope="row"/g) ?? []).length, 5);
  assert.equal((html.match(/scope="col"/g) ?? []).length, 4);
  assert.equal((html.match(/aria-hidden="true">Targeted net/g) ?? []).length, 5);
  assert.equal((html.match(/>Eligible</g) ?? []).length, 3);
  assert.equal((html.match(/>Ineligible</g) ?? []).length, 2);
  const middle = html.split('<th role="rowheader" scope="row">Middle income')[1].split("</tr>")[0];
  assert.match(middle, /−\$95<[\s\S]*\+\$285<[\s\S]*\+\$380</);
  assert.match(html, /Includes the universal case and all four alternatives/);
  assert.deepEqual(report, original);
});

test("small eligible payments remain distinct and household text stays escaped", () => {
  const report = buildRebateTargeting({ carbonPrice: 0.125, rebateShare: 50, response: 0 });
  const plan = report.plans[3];
  assert.match(targetingSummary(report, plan), /\$1\.25, up from \$1\./);
  const small = buildRebateTargeting({ carbonPrice: 1 / 512, rebateShare: 50, response: 0 });
  assert.match(targetingSummary(small, small.plans[3]), /\$0\.02, up from \$0\.016\./);
  plan.rows[0].label = "<script>alert(1)</script>";
  const html = rebateTargetingMarkup(report, 4, true);
  assert.match(html, /data-disclosure="rebate-targeting" open/);
  assert.match(html, /value="4" selected>4 groups \(lowest 80%\)/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|NaN|undefined|null/);
});

test("zero price, retained revenue and precision limits have different explanations", () => {
  const zero = rebateTargetingMarkup(buildRebateTargeting({ carbonPrice: 0 }));
  assert.match(zero, /no charges or rebates/);
  assert.match(zero, /id="targeting-count"/);
  const retained = rebateTargetingMarkup(buildRebateTargeting({ rebateShare: 0 }));
  assert.match(retained, /each household pays its full charge/);
  assert.match(retained, /−\$285/);
  for (const html of [zero, retained]) {
    assert.doesNotMatch(html, /up from|Precision limit/);
    assert.equal((html.match(/Change<\/span>\$0<\/td>/g) ?? []).length, 5);
  }
  const tiny = rebateTargetingMarkup(buildRebateTargeting({ carbonPrice: Number.MIN_VALUE }));
  assert.match(tiny, /Precision limit/);
  assert.match(tiny, /id="download-rebate-targeting"/);
  assert.doesNotMatch(tiny, /<table|<select|receives \$0|no charges or rebates|undefined|null|NaN/);
});
