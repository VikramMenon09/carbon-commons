import test from "node:test";
import assert from "node:assert/strict";
import { buildInvestmentMatrix } from "../dist/investment-matrix.js";
import { investmentMatrixMarkup } from "../dist/investment-matrix-view.js";

const view = (input, open) => investmentMatrixMarkup(buildInvestmentMatrix(input), open);

test("the collapsed matrix names the axes, period and units and marks just one current NPV", () => {
  const html = view();
  assert.match(html, /data-disclosure="investment-matrix">/);
  assert.match(html, /6 carbon prices × 5 annual real rates/);
  assert.match(html, /Prices and rates are illustrative\. No price or discount rate is recommended\./);
  assert.match(html, /role="region" tabindex="0" aria-label="Investment matrix[^"]+" aria-describedby="matrix-context"/);
  assert.match(html, /id="matrix-context">NPV over 5 years · constant USD at year zero/);
  assert.match(html, /<caption[^>]*>[^<]*annual real discount rate and carbon price/);
  assert.equal(html.match(/scope="col"/g).length, 7);
  assert.equal(html.match(/scope="row"/g).length, 5);
  assert.equal(html.match(/<td /g).length, 30);
  assert.equal(html.match(/aria-current="true"/g).length, 1);
  assert.match(html, /class="positive" aria-current="true">\s*\+\$28,750<span[^>]*>Current/);
  assert.match(html, /class="negative">\s*−\$2,898/);
  assert.match(html, /<strong>\+\$28,750<\/strong> at 0% and <strong>−\$2,898<\/strong> at 20%/);
  assert.doesNotMatch(html, /Not defined|NaN|Infinity/);
  assert.match(html, /id="download-investment-matrix" class="btn" type="button"/);
});

test("neighboring inputs remain distinct in both headers and the current price readout", () => {
  const html = view({ discountRate: 5.000000000000001, carbonPrice: 49.99999999999999, horizonYears: 1 }, true);
  assert.match(html, /data-disclosure="investment-matrix" open>/);
  assert.match(html, /At \$49\.99999999999999 per tonne CO₂e/);
  assert.match(html, /class="matrix-axis">\$49\.99999999999999</);
  assert.match(html, /class="matrix-axis">5\.000000000000001%/);
  assert.match(html, /NPV over 1 year ·/);
  assert.equal(html.match(/<td /g).length, 42);
  assert.equal(html.match(/aria-current="true"/g).length, 1);
});

test("extreme rates, neutral results and small signed cash flows keep their meaning", () => {
  const input = { annualTonnes: 0, horizonYears: 1, investment: 0, discountRate: 100 };
  const unavailable = view({ ...input, annualSavings: Number.MIN_VALUE });
  assert.match(unavailable, /<strong>Not defined<\/strong> at 100%/);
  assert.match(unavailable, /aria-current="true">\s*Not defined<span/);
  assert.match(unavailable, /too small to represent/);
  assert.doesNotMatch(unavailable, /NaN|Infinity/);
  assert.match(view({ ...input, annualSavings: 0 }), /class="" aria-current="true">\s*\$0<span/);
  assert.match(view({ ...input, annualSavings: -0.000002 }), /aria-current="true">\s*−\$1\.0e-6<span/);
  assert.match(view({ ...input, annualSavings: 0.000002 }), /aria-current="true">\s*\+\$1\.0e-6<span/);
});
