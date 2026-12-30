import test from "node:test";
import assert from "node:assert/strict";
import { BUSINESS_DEFAULTS, calculateBusiness } from "../dist/business.js";
import { APP_VERSION } from "../dist/version.js";
import {
  FIXED_DISCOUNT_RATES,
  buildInvestmentMatrix,
  investmentMatrixToCSV,
  npvSign,
} from "../dist/investment-matrix.js";

const WORKED = Object.freeze({
  annualTonnes: 20, reductionPercent: 50, annualSavings: -50,
  investment: 150, horizonYears: 2, carbonPrice: 25, discountRate: 100,
});

function currentCells(report) {
  return report.rows.flatMap(({ cells }) => cells.filter((cell) => cell.isCurrent));
}

test("default matrix uses each grid point once with independent normalized inputs", () => {
  assert.ok(Object.isFrozen(FIXED_DISCOUNT_RATES));
  const report = buildInvestmentMatrix();
  assert.deepEqual(report.input, BUSINESS_DEFAULTS);
  assert.notEqual(report.input, BUSINESS_DEFAULTS);
  assert.deepEqual(report.prices, [0, 25, 50, 100, 150, 200]);
  assert.deepEqual(report.rates, [0, 5, 10, 15, 20]);
  assert.equal(report.rows.length, 5);
  assert.ok(report.rows.every(({ cells }) => cells.length === 6));
  assert.deepEqual(currentCells(report), [{
    carbonPrice: 50, isCurrent: true, annualBenefit: 15750,
    presentValueBenefits: 78750, netPresentValue: 28750,
  }]);
});

test("the default case matches the guide's nine discounted amounts to the cent", () => {
  const { rows } = buildInvestmentMatrix();
  // Five end-of-year payments of 12,000, 15,750 or 19,500 USD, less 50,000 upfront.
  for (const [rate, expected] of [
    [0, ["10000.00", "28750.00", "47500.00"]],
    [15, ["-9774.14", "2796.44", "15367.02"]],
    [20, ["-14112.65", "-2897.86", "8316.94"]],
  ]) {
    const { cells } = rows.find((row) => row.discountRate === rate);
    const amounts = [0, 50, 100].map((price) =>
      cells.find((cell) => cell.carbonPrice === price).netPresentValue.toFixed(2));
    assert.deepEqual(amounts, expected, `Guide row at ${rate}%`);
  }
});

test("every worked cell discounts two year-end flows and subtracts the investment once", () => {
  // Avoid 10 tonnes and pay 50 USD/year more. The PV factors are d + d²
  // with first-year factors 1, 20/21, 10/11, 20/23, 5/6 and 1/2.
  const benefits = [-50, 200, 450, 950, 1450, 1950];
  const factors = [2, 820 / 441, 210 / 121, 860 / 529, 55 / 36, 3 / 4];
  const report = buildInvestmentMatrix(WORKED);
  assert.deepEqual(report.rates, [0, 5, 10, 15, 20, 100]);
  report.rows.forEach(({ cells }, i) => {
    cells.forEach((cell, j) => {
      const pv = benefits[j] * factors[i];
      assert.equal(cell.annualBenefit, benefits[j]);
      assert.ok(Math.abs(cell.presentValueBenefits - pv) < 1e-12);
      assert.ok(Math.abs(cell.netPresentValue - (pv - 150)) < 1e-12);
    });
  });
  assert.deepEqual(currentCells(report), [{
    carbonPrice: 25, isCurrent: true, annualBenefit: 200,
    presentValueBenefits: 150, netPresentValue: 0,
  }]);
  assert.equal(report.rows.at(-1).cells[0].netPresentValue, -187.5);
});

test("the exact current pair survives adjacent grid values, ties and numeric limits", () => {
  const adjacent = { carbonPrice: 49.99999999999999, discountRate: 5.000000000000001 };
  const report = buildInvestmentMatrix(adjacent);
  assert.deepEqual(report.prices, [0, 25, adjacent.carbonPrice, 50, 100, 150, 200]);
  assert.deepEqual(report.rates, [0, 5, adjacent.discountRate, 10, 15, 20]);
  for (const input of [
    adjacent, WORKED, { carbonPrice: 1.25, discountRate: 0 },
    { annualTonnes: 0, annualSavings: 0, investment: 0, carbonPrice: 0, discountRate: 0 },
    { annualTonnes: 1e9, reductionPercent: 100, annualSavings: -1e12, investment: 1e12,
      carbonPrice: 200, discountRate: 100, horizonYears: 30 },
  ]) {
    const matrix = buildInvestmentMatrix(input);
    assert.equal(currentCells(matrix).length, 1);
    assert.deepEqual(matrix.rows.map((row) => row.discountRate), matrix.rates);
    for (const { discountRate, cells } of matrix.rows) {
      assert.deepEqual(cells.map((cell) => cell.carbonPrice), matrix.prices);
      for (const cell of cells) {
        const { carbonPrice } = cell;
        const trial = calculateBusiness({ ...input, discountRate, carbonPrice });
        assert.equal(cell.isCurrent, discountRate === input.discountRate && carbonPrice === input.carbonPrice);
        assert.equal(cell.annualBenefit, trial.annualBenefit);
        assert.equal(cell.presentValueBenefits, trial.presentValueBenefits);
        assert.equal(cell.netPresentValue, trial.netPresentValue);
      }
    }
  }
});

test("zero, tiny signed values and undefined present values remain distinct", () => {
  const input = { annualTonnes: 0, annualSavings: 100, investment: 100, horizonYears: 1 };
  const tiny = buildInvestmentMatrix({ ...input, discountRate: 1e-16 });
  assert.equal(npvSign(tiny.rows[0].cells[0].netPresentValue), "Zero");
  const [current] = currentCells(tiny);
  assert.equal(current.presentValueBenefits, 100);
  assert.equal(current.netPresentValue, -1e-16);
  const csv = investmentMatrixToCSV(tiny);
  assert.match(csv, /Precision,The model calculates NPV separately/);
  assert.ok(csv.includes("\r\n1e-16,50,true,100,100,-1e-16,Negative\r\n"));

  const underflow = buildInvestmentMatrix({
    ...input, annualSavings: Number.MIN_VALUE, investment: 0, discountRate: 100,
  });
  assert.equal(npvSign(underflow.rows[0].cells[0].netPresentValue), "Positive");
  const [unavailable] = currentCells(underflow);
  assert.equal(unavailable.presentValueBenefits, null);
  assert.equal(unavailable.netPresentValue, null);
  assert.ok(investmentMatrixToCSV(underflow).includes(
    "\r\n100,50,true,5e-324,Not defined,Not defined,Not defined\r\n",
  ));
});

test("CSV preserves the seven held inputs, both current values and all trial amounts", () => {
  const report = buildInvestmentMatrix({
    ...WORKED, revenue: 1234, operatingCost: 987, carbonPrice: 49.99999999999999,
    discountRate: 5.000000000000001,
  });
  const csv = investmentMatrixToCSV(report);
  assert.ok(csv.endsWith("\r\n"));
  assert.doesNotMatch(csv.replaceAll("\r\n", ""), /[\r\n]/);
  assert.match(csv, /Hypothetical/);
  assert.match(csv, /Prices and rates are illustrative\. No price or discount rate is recommended\./);
  const lines = csv.slice(0, -2).split("\r\n");
  assert.ok(lines.includes(`App version,${APP_VERSION}`));
  assert.ok(lines.includes('Fixed price grid (USD/tonne CO2e),"0, 25, 50, 100, 150, 200"'));
  const start = lines.indexOf("Original normalized inputs") + 1;
  assert.deepEqual(lines.slice(start, start + 9), [
    "Annual revenue (USD/year),1234",
    "Annual operating cost before carbon charge (USD/year),987",
    "Baseline emissions (tonnes CO2e/year),20",
    "Current input carbon price (USD/tonne CO2e),49.99999999999999",
    "Assumed emissions reduction (percent),50",
    "Upfront investment (USD),150",
    '"Annual operating change excluding carbon charge (USD/year, positive savings or negative added cost)",-50',
    "Analysis period (years),2",
    "Current input annual real discount rate (percent),5.000000000000001",
  ]);
  const header = lines.indexOf("Investment matrix") + 1;
  assert.deepEqual(lines[header].split(","), [
    "Annual real discount rate (percent)", "Carbon price (USD/tonne CO2e)", "Current input pair",
    "Annual net cash effect (USD/year)", "Present value of year-end net cash flows (USD at year zero)",
    "Net present value over selected period (USD at year zero)", "NPV sign",
  ]);
  assert.equal(lines.length - header - 1, 42);
  let index = header + 1;
  for (const { discountRate, cells } of report.rows) {
    for (const cell of cells) {
      assert.deepEqual(lines[index++].split(","), [
        discountRate, cell.carbonPrice, cell.isCurrent, cell.annualBenefit,
        cell.presentValueBenefits, cell.netPresentValue, cell.netPresentValue > 0 ? "Positive" : "Negative",
      ].map(String));
    }
  }
  assert.ok(investmentMatrixToCSV({ input: WORKED }).includes("\r\n100,25,true,200,150,0,Zero\r\n"));
});

test("CSV ignores tampered values and labels, but revalidates the supplied inputs", () => {
  const report = buildInvestmentMatrix(WORKED);
  const expected = investmentMatrixToCSV(report);
  report.rows[0].cells[0].netPresentValue = "=1+2";
  report.input.label = "\r\n@extra";
  report.prices.length = 0;
  report.rates.push(99);
  assert.equal(investmentMatrixToCSV(report), expected);
  report.input.annualSavings = -75;
  assert.equal(investmentMatrixToCSV(report), investmentMatrixToCSV({ input: { ...WORKED, annualSavings: -75 } }));
  for (const invalid of [null, [], "text", { discountRate: NaN }, { annualSavings: "=1+2" },
    { carbonPrice: 201 }, { discountRate: -1 }, { discountRate: 101 }, { horizonYears: 1.5 }]) {
    assert.throws(() => buildInvestmentMatrix(invalid));
    assert.throws(() => investmentMatrixToCSV({ input: invalid }));
  }
  for (const invalid of [undefined, null, {}, [], { input: undefined }]) {
    assert.throws(() => investmentMatrixToCSV(invalid), TypeError);
  }
});
