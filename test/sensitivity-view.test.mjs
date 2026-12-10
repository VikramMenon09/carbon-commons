import test from "node:test";
import assert from "node:assert/strict";
import { buildCarbonPriceSensitivity } from "../dist/sensitivity.js";
import { sensitivityMarkup } from "../dist/sensitivity-view.js";

test("price sensitivity shows all trials with current identity, units and keyboard access", () => {
  const report = buildCarbonPriceSensitivity({
    annualTonnes: 10, reductionPercent: 20, annualSavings: 10,
    investment: 100, horizonYears: 2, discountRate: 100, carbonPrice: 25,
  });
  const html = sensitivityMarkup(report);
  assert.match(html, /data-disclosure="business-sensitivity"><summary>/);
  assert.match(html, /6 illustrative prices/);
  assert.equal((html.match(/scope="row"/g) || []).length, 6);
  assert.equal((html.match(/scope="col"/g) || []).length, 4);
  assert.equal((html.match(/Current price/g) || []).length, 1);
  assert.match(html, /class="current-price-row"><th scope="row">25</);
  assert.match(html, /<td>\$60<\/td><td class="negative">−\$55<\/td>/);
  assert.match(html, /over 2 years at a 100% annual real rate/);
  assert.match(html, /tabindex="0" role="region" aria-label="Carbon price sensitivity, horizontally scrollable"/);
  assert.match(html, /USD \/ t CO₂e/);
  assert.match(html, /Only the carbon price changes/);
  assert.match(html, /hypothetical examples, not forecasts/);
  assert.match(html, /id="download-sensitivity"/);
  assert.match(sensitivityMarkup(report, true), /data-disclosure="business-sensitivity" open>/);
});

test("off-grid and subnormal current prices retain exact tokens in a unique row", () => {
  for (const carbonPrice of [50.12345678912345, Number.MIN_VALUE]) {
    const html = sensitivityMarkup(buildCarbonPriceSensitivity({ carbonPrice }));
    assert.match(html, /7 illustrative prices/);
    assert.equal((html.match(/Current price/g) || []).length, 1);
    assert.ok(html.includes(`<th scope="row">${String(carbonPrice)}<span class="current-price-label">Current price`));
    assert.doesNotMatch(html, /NaN|Infinity|undefined/);
  }
});

test("undefined NPVs stay distinct from zero while every price remains visible", () => {
  const missing = sensitivityMarkup(buildCarbonPriceSensitivity({
    annualTonnes: 0, annualSavings: Number.MIN_VALUE, investment: 0,
    discountRate: 100, horizonYears: 2,
  }));
  assert.equal((missing.match(/<td class="">Not defined<\/td>/g) || []).length, 6);
  assert.equal((missing.match(/scope="row"/g) || []).length, 6);
  const zero = sensitivityMarkup(buildCarbonPriceSensitivity({
    annualTonnes: 0, annualSavings: 0, investment: 0, horizonYears: 2,
  }));
  assert.equal((zero.match(/<td class="">\$0<\/td>/g) || []).length, 6);
  assert.equal((zero.match(/<td>Not defined<\/td>/g) || []).length, 6);
});

test("tiny negative investment outcomes keep their sign and tiny positive payback stays nonzero", () => {
  const html = sensitivityMarkup(buildCarbonPriceSensitivity({
    annualTonnes: 0, annualSavings: 100, investment: 100,
    horizonYears: 1, discountRate: 1e-15,
  }));
  assert.equal((html.match(/class="negative">−\$1\.0e-15</g) || []).length, 6);
  const quick = sensitivityMarkup(buildCarbonPriceSensitivity({
    annualTonnes: 0, annualSavings: 1000, investment: 1,
  }));
  assert.equal((quick.match(/<td>&lt;0\.1<\/td>/g) || []).length, 6);
});

test("break-even summary explains the independently worked discounted price without adding trials", () => {
  const html = sensitivityMarkup(buildCarbonPriceSensitivity({annualTonnes: 10,
    reductionPercent: 20, annualSavings: 10, investment: 100,
    horizonYears: 2, discountRate: 100}));
  assert.match(html, /aria-labelledby="break-even-title"/);
  assert.match(html, /What price covers the investment\?/);
  assert.match(html, /About \$61\.67 \/ t CO₂e/);
  assert.match(html, /displayed estimate is rounded/);
  assert.match(html, /not a forecast or investment recommendation/);
  assert.equal((html.match(/scope="row"/g) || []).length, 6);
});

test("break-even summary distinguishes no required price, no response, unsupported and undefined outcomes", () => {
  for (const [input, text] of [
    [{}, /Already covered at \$0/],
    [{annualTonnes: 0, annualSavings: 0, investment: 100}, /Price cannot close the gap/],
    [{investment: 1e12}, /Not reached by \$200 \/ t CO₂e/],
    [{annualSavings: Number.MIN_VALUE, investment: 0, discountRate: 100}, /Break-even price not defined/],
  ]) assert.match(sensitivityMarkup(buildCarbonPriceSensitivity(input)), text);
  const tiny = sensitivityMarkup(buildCarbonPriceSensitivity({annualTonnes: 1,
    reductionPercent: 100, annualSavings: 0, investment: 1e-12,
    horizonYears: 1, discountRate: 0}));
  assert.match(tiny, /About \$1\.00e-12/);
  assert.doesNotMatch(tiny, /About \$0(?:\s|\.00)/);
});

test("added operating costs show losses and the supported upper-end recovery price", () => {
  const html = sensitivityMarkup(buildCarbonPriceSensitivity({ annualSavings: -5000 }));
  assert.match(html, /Annual net cash effect/);
  assert.match(html, /simple payback lacks a positive yearly net cash effect, or a calculated value is not finitely representable/);
  assert.match(html, /emissions and operating change, stay fixed/);
  assert.match(html, /About \$200 \/ t CO₂e/);
  assert.match(html, /<th scope="row">0<\/th><td>-\$5,000<\/td>/);
  assert.match(html, /<td>-\$1,250<\/td><td class="negative">−\$56,250<\/td><td>Not defined<\/td>/);
  assert.match(html, /<th scope="row">200<\/th><td>\$10,000<\/td><td class="">\$0<\/td><td>5<\/td>/);
});


test("no-response loss explains negative NPV even with zero initial investment", () => {
  const html = sensitivityMarkup(buildCarbonPriceSensitivity({
    annualSavings: -60, annualTonnes: 0, investment: 0,
  }));
  assert.match(html, /Price cannot close the gap/);
  assert.match(html, /yearly operating change leaves modeled NPV negative/);
});
