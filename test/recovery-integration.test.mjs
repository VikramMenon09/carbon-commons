import test from "node:test";
import assert from "node:assert/strict";
import { calculateBusiness, businessToCSV } from "../dist/business.js";
import { investmentMarkup } from "../dist/investment-view.js";
import { scenarioReportHTML } from "../dist/scenario-report.js";

const worked = { carbonPrice: 0, annualSavings: 60, investment: 100, horizonYears: 2, discountRate: 100 };
const recoveryRows = (csv) => {
  const lines = csv.trimEnd().split("\r\n");
  const start = lines.findIndex((line) => line.startsWith("Basis,Balance unit,Status,"));
  assert.ok(start >= 0);
  return lines.slice(start + 1, start + 3).map((line) => line.split(","));
};

test("recovery display distinguishes discounted and undiscounted year-end crossings", () => {
  const html = investmentMarkup(calculateBusiness(worked));
  assert.match(html, /recovery-discounted" data-recovery-status="not_recovered">Not reached/);
  assert.match(html, /within the selected 2-year period\. Final balance: −\$55/);
  assert.match(html, /recovery-undiscounted" data-recovery-status="recovered">End of year 2/);
  assert.match(html, /Balance moves from −\$40 at year 1 to \+\$20 at year 2/);
  assert.match(html, /does not interpolate a fractional payback time/);
  assert.ok(html.indexOf('data-disclosure="business-cashflow"') < html.indexOf("Upfront cost recovery"));
  assert.doesNotMatch(html, /data-disclosure="business-cashflow" open/);
  const defaults = investmentMarkup(calculateBusiness());
  assert.equal((defaults.match(/>End of year 4</g) || []).length, 2);
  assert.match(defaults, /−\$2,750 at year 3 to \+\$13,000 at year 4/);
});

test("business CSV retains exact crossing evidence and recomputes tampered results", () => {
  const result = calculateBusiness(worked);
  const csv = businessToCSV(result);
  assert.deepEqual(recoveryRows(csv), [
    ["discounted", "USD at year zero", "not_recovered", "Not reported", "Not reported", "Not reported", "Not reported", "-55"],
    ["undiscounted", "USD", "recovered", "2", "1", "-40", "20", "20"],
  ]);
  result.cashFlows = [];
  result.netPresentValue = 10000;
  result.recovery = { discounted: { year: 0 } };
  assert.equal(businessToCSV(result), csv);
});

test("offline report includes crossing evidence and preserves the complete original ledger", () => {
  const html = scenarioReportHTML("business", worked);
  const recovery = html.match(/<table id="business-recovery"[^>]*>([\s\S]*?)<\/table>/)[1];
  assert.match(recovery, /Recovery status<\/th><td>not_recovered<\/td><td>recovered<\/td>/);
  assert.match(recovery, /Recovery year — year end<\/th><td>Not reported<\/td><td>2<\/td>/);
  assert.match(recovery, /Previous cumulative balance<\/th><td>Not reported<\/td><td>-40<\/td>/);
  assert.match(recovery, /Cumulative balance at recovery<\/th><td>Not reported<\/td><td>20<\/td>/);
  assert.match(recovery, /Final cumulative balance<\/th><td>-55<\/td><td>20<\/td>/);
  assert.match(html, /<th scope="row">2<\/th><td>60<\/td><td>0.25<\/td><td>15<\/td><td>20<\/td><td>-55<\/td>/);
  assert.match(html, /not a claim about later years/);
  assert.doesNotMatch(scenarioReportHTML("policy"), /business-recovery|Upfront cost recovery/);
});

test("zero outlay stays distinct from recovery even when recurring costs lose money", () => {
  const input = { ...worked, investment: 0, annualSavings: -60 };
  const html = investmentMarkup(calculateBusiness(input));
  assert.equal((html.match(/data-recovery-status="no_upfront_cost">No upfront cost/g) || []).length, 2);
  assert.match(html, /Future net cash flows can still be negative/);
  assert.deepEqual(recoveryRows(businessToCSV(calculateBusiness(input))), [
    ["discounted", "USD at year zero", "no_upfront_cost", "Not reported", "Not reported", "Not reported", "Not reported", "-45"],
    ["undiscounted", "USD", "no_upfront_cost", "Not reported", "Not reported", "Not reported", "Not reported", "-120"],
  ]);
});

test("undefined discounted recovery is distinct from zero and undiscounted recovery", () => {
  const input = { ...worked, investment: Number.MIN_VALUE, annualSavings: Number.MIN_VALUE };
  const result = calculateBusiness(input);
  const html = investmentMarkup(result);
  assert.match(html, /recovery-discounted" data-recovery-status="not_defined">Not defined/);
  assert.match(html, /recovery-undiscounted" data-recovery-status="recovered">End of year 1/);
  assert.deepEqual(recoveryRows(businessToCSV(result)), [
    ["discounted", "USD at year zero", "not_defined", "Not reported", "Not reported", "Not reported", "Not reported", "Not defined"],
    ["undiscounted", "USD", "recovered", "1", "0", "-5e-324", "0", "5e-324"],
  ]);
  const report = scenarioReportHTML("business", input);
  assert.match(report, /Recovery status<\/th><td>not_defined<\/td><td>recovered<\/td>/);
  assert.match(report, /Final cumulative balance<\/th><td>Not defined<\/td><td>5e-324<\/td>/);
});

test("an earlier crossing remains exported when a later discounted value underflows", () => {
  const input = { ...worked, investment: Number.MIN_VALUE, annualSavings: 2 * Number.MIN_VALUE };
  const markup = investmentMarkup(calculateBusiness(input));
  assert.match(markup, /recovery-discounted" data-recovery-status="recovered">End of year 1/);
  assert.match(markup, /data-investment-result="npv">Not defined/);
  assert.deepEqual(recoveryRows(businessToCSV(calculateBusiness(input)))[0],
    ["discounted", "USD at year zero", "recovered", "1", "0", "-5e-324", "0", "Not defined"]);
  assert.match(scenarioReportHTML("business", input), /crossing identified before a later unrepresentable balance remains reported/);
});
