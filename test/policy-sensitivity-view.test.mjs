import test from "node:test";
import assert from "node:assert/strict";
import { buildPolicyPriceSensitivity } from "../dist/policy-sensitivity.js";
import { policySensitivityMarkup } from "../dist/policy-sensitivity-view.js";

test("policy trials show independently worked outcomes and complete household transfers", () => {
  const report = buildPolicyPriceSensitivity({ carbonPrice: 125, response: 40 });
  const html = policySensitivityMarkup(report);
  assert.match(html, /data-disclosure="policy-sensitivity"><summary>/);
  assert.match(html, /7 illustrative prices/);
  assert.equal((html.match(/Current price/g) || []).length, 2, "One current marker per table");
  assert.equal((html.match(/scope="row"/g) || []).length, 14);
  assert.match(html, /125 <span class="current-price-label">Current price<\/span><\/th><td>8<\/td><td>\$1,000<\/td><td>\$750<\/td><td>\$250<\/td>/);
  assert.match(html, /<td class="positive">\+\$375<\/td>/);
  assert.match(html, /<td class="negative">−\$1,125<\/td>/);
  assert.equal((html.match(/<caption>/g) || []).length, 2);
  assert.equal((html.match(/tabindex="0" role="region"/g) || []).length, 2);
  assert.match(html, /aria-describedby="policy-sensitivity-context"/);
  assert.match(html, /aria-describedby="policy-transfer-context"/);
  assert.match(html, /75% of revenue returned · 40% assumed reduction at \$100\/t · 2.5 people/);
  assert.match(html, /A smaller tax base can lower/);
  assert.match(html, /hypothetical examples, not forecasts/);
  assert.match(html, /omit abatement costs and wider welfare effects/);
  assert.match(policySensitivityMarkup(report, true), /data-disclosure="policy-sensitivity" open>/);
});

test("policy views retain exact off-grid and tiny current prices and genuine zero", () => {
  for (const carbonPrice of [50.12345678912345, Number.MIN_VALUE]) {
    const html = policySensitivityMarkup(buildPolicyPriceSensitivity({ carbonPrice }));
    assert.equal(html.split(`<th scope="row">${String(carbonPrice)} <span`).length - 1, 2);
    assert.match(html, /7 illustrative prices/);
    assert.doesNotMatch(html, /NaN|Infinity|undefined/);
  }
  const zero = policySensitivityMarkup(buildPolicyPriceSensitivity({ carbonPrice: 0, rebateShare: 0 }));
  assert.match(zero, /6 illustrative prices/);
  assert.equal((zero.match(/<td class="">\$0<\/td>/g) || []).length, 5);
});

test("household labels are escaped at the presentation boundary", () => {
  const report = buildPolicyPriceSensitivity();
  report.rows[0].scenario.households[0].label = '<img src=x onerror="alert(1)">';
  const html = policySensitivityMarkup(report);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
});
