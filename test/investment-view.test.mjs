import test from "node:test";
import assert from "node:assert/strict";
import { calculateBusiness } from "../dist/business.js";
import { investmentMarkup } from "../dist/investment-view.js";

test("investment view presents the independently worked two-year ledger with timing and units", () => {
  const html = investmentMarkup(calculateBusiness({
    carbonPrice: 0, annualSavings: 60, investment: 100, horizonYears: 2, discountRate: 100,
  }));
  assert.match(html, /data-investment-result="npv">−\$55</);
  assert.match(html, /data-investment-result="pv">\$45</);
  assert.match(html, /data-investment-result="undiscounted">\+\$20</);
  assert.equal((html.match(/scope="row"/g) || []).length, 3);
  assert.equal((html.match(/scope="col"/g) || []).length, 6);
  assert.match(html, /<td>0\.5<\/td><td>\+\$30<\/td>/);
  assert.match(html, /<td>0\.25<\/td><td>\+\$15<\/td>/);
  assert.match(html, /constant USD/);
  assert.match(html, /year end/);
  assert.match(html, /not a verified asset life/);
  assert.match(html, /aria-labelledby="investment-chart-title investment-chart-desc"/);
  assert.equal((html.match(/tabindex="0" role="region"/g) || []).length, 2);
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test("zero rate identifies coincident curves and every selected year remains available", () => {
  for (const horizonYears of [1, 5, 30]) {
    const html = investmentMarkup(calculateBusiness({ horizonYears, discountRate: 0 }));
    assert.equal((html.match(/scope="row"/g) || []).length, horizonYears + 1);
    assert.match(html, /At 0%, the lines coincide/);
    const paths = [...html.matchAll(/<path d="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(paths.length, 2);
    assert.equal(paths[0], paths[1]);
  }
});

test("undefined discounted values do not erase the annual ledger or produce invalid chart coordinates", () => {
  const html = investmentMarkup(calculateBusiness({
    carbonPrice: 0, annualSavings: Number.MIN_VALUE, investment: 0, discountRate: 100, horizonYears: 30,
  }));
  assert.match(html, /data-investment-result="npv">Not defined</);
  assert.match(html, /too small for this calculation to represent/);
  assert.equal((html.match(/scope="row"/g) || []).length, 31);
  assert.match(html, /4\.9e-324/);
  assert.doesNotMatch(html, /NaN|Infinity|undefined/);
});

test("a tiny negative NPV remains visibly negative and extremes produce finite chart paths", () => {
  const tiny = investmentMarkup(calculateBusiness({
    carbonPrice: 0, annualSavings: 100, investment: 100, horizonYears: 1, discountRate: 1e-15,
  }));
  assert.match(tiny, /data-investment-result="npv">−\$1\.0e-15</);
  for (const input of [
    { carbonPrice: 0, annualSavings: 0, investment: 0 },
    { annualSavings: 1e12, annualTonnes: 1e9, carbonPrice: 200, reductionPercent: 100, investment: 1e12, horizonYears: 30, discountRate: 100 },
    { carbonPrice: 0, annualSavings: 0, investment: Number.MIN_VALUE },
  ]) assert.doesNotMatch(investmentMarkup(calculateBusiness(input)), /NaN|Infinity|undefined/);
});


test("large summary amounts stay readable while ledger retains the full amount", () => {
  const html = investmentMarkup(calculateBusiness({ carbonPrice: 0, annualSavings: 1e12, investment: 1e12, horizonYears: 30 }));
  assert.match(html, /data-investment-result="npv">\+\$29T</);
  assert.doesNotMatch(html, /<text[^>]*>\$0<\/text>/);
  assert.match(html, /<text[^>]*>−\$1T<\/text>/);
  assert.match(html, /data-investment-result="pv">\$30T</);
  assert.match(html, /<td>\+\$29,000,000,000,000<\/td>/);
});


test("fractional rate labels and chart descriptions retain entered precision", () => {
  for (const discountRate of [0.25, 7.125]) {
    const html = investmentMarkup(calculateBusiness({ discountRate }));
    assert.ok(html.includes(`${discountRate}% annual real discount rate`));
    assert.ok(html.includes(`applies a ${discountRate}% annual real discount rate`));
  }
});


test("investment detail starts collapsed without hiding the chosen assumptions or undefined explanation", () => {
  const result = calculateBusiness({ horizonYears: 30, discountRate: 5 });
  const closed = investmentMarkup(result);
  assert.match(closed, /data-disclosure="business-cashflow"><summary>/);
  assert.ok(closed.indexOf('data-investment-result="npv"') < closed.indexOf('<details'));
  assert.ok(closed.indexOf('30-year analysis · 5% annual real discount rate') < closed.indexOf('<details'));
  assert.equal((closed.match(/scope="row"/g) || []).length, 31);
  assert.match(investmentMarkup(result, true), /data-disclosure="business-cashflow" open>/);
  const missing = investmentMarkup(calculateBusiness({ carbonPrice: 0, annualSavings: Number.MIN_VALUE, discountRate: 100 }));
  assert.ok(missing.indexOf('too small for this calculation to represent') < missing.indexOf('<details'));
});

test("recurring operating losses remain signed in the summary, ledger and chart", () => {
  const html = investmentMarkup(calculateBusiness({
    carbonPrice: 0, annualSavings: -60, investment: 100, horizonYears: 2, discountRate: 100,
  }), true);
  assert.match(html, /data-investment-result="npv">−\$145</);
  assert.match(html, /data-investment-result="pv">-\$45</);
  assert.match(html, /data-investment-result="undiscounted">−\$220</);
  assert.match(html, /<td>−\$60<\/td><td>0\.5<\/td><td>−\$30<\/td>/);
  assert.match(html, /<td>−\$60<\/td><td>0\.25<\/td><td>−\$15<\/td>/);
  assert.match(html, /Present value of year-end net cash flows/);
  assert.match(html, /net cash flows occur at each year end/);
  assert.doesNotMatch(html, /NaN|Infinity|undefined/);
  const paths = [...html.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]);
  assert.equal(paths.length, 2);
  assert.notEqual(paths[0], paths[1]);
});

test("negative discounted underflow is explained without erasing the undiscounted loss", () => {
  const html = investmentMarkup(calculateBusiness({
    carbonPrice: 0, annualSavings: -Number.MIN_VALUE, investment: 0,
    discountRate: 100, horizonYears: 2,
  }));
  assert.match(html, /data-investment-result="npv">Not defined</);
  assert.match(html, /A nonzero discounted amount is too small/);
  assert.match(html, /−\$4\.9e-324/);
  assert.doesNotMatch(html, /NaN|Infinity|undefined|A positive discounted/);
});
