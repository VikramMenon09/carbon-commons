# Household policy carbon-price sensitivity

This comparison asks how the existing synthetic household model changes across several carbon prices. Each row is an independent annual trial using the same five equally weighted household groups. It is not a forecast, a sequence of years, a probability distribution or a search for the best policy.

The trials use USD 0, 25, 50, 100, 150 and 200 per tonne CO2e, plus the exact current input price if it is not already in that grid. Prices are sorted numerically and deduplicated by exact numeric equality, without rounding or a tolerance. Exactly one row marks the current input price. A very small positive price remains a separate trial from zero even if some resulting arithmetic is too small for JavaScript to represent.

## What stays fixed

Only `carbonPrice` changes. The normalized `response`, `rebateShare` and `householdSize` inputs remain the same in every trial. The same synthetic incomes, original emissions baselines and equal household weights are used throughout. Household size scales every group's emissions by `householdSize / 2.5`; it does not scale incomes. Rebates are equal amounts per household, not per person.

Holding the **response parameter** fixed can still allow the realized reduction to vary. The existing model recomputes the reduction at each price:

```text
reductionRate = min(0.80, (response / 100) * (carbonPrice / 100))
afterEmissions_i = scaledBaselineEmissions_i * (1 - reductionRate)
charge_i = carbonPrice * afterEmissions_i
averageCharge = sum(charge_i) / 5
dividend = averageCharge * rebateShare / 100
netTransfer_i = dividend - charge_i
publicFundsPerHousehold = averageCharge - dividend
```

These equations summarize the existing [model and accounting boundaries](METHODOLOGY.md#inputs-and-equations). `dist/model.js` remains the calculation authority; this comparison calls `calculateScenario` for every price. It adds no demand estimate, welfare calculation, price recommendation or new response function. All emissions are annual tonnes CO2e. All money is illustrative annual USD, with no calendar-year, inflation or exchange-rate calibration. The carbon price has units USD per tonne CO2e.

## Independently worked example

Set `response` to 40, `rebateShare` to 75, `householdSize` to 2.5 and the current price to USD 125 per tonne CO2e. The original average baseline is `(6 + 10 + 14 + 20 + 30) / 5 = 16` tonnes per household per year. At price 125, the reduction is `0.40 * 1.25 = 0.50`, leaving 8 tonnes on average. The average charge is `8 * 125 = 1000`, the equal dividend is `1000 * 0.75 = 750`, and retained public funds are 250 per household.

| Synthetic group | Remaining tonnes CO2e/year | Annual charge · USD | Annual dividend · USD | Annual net transfer · USD |
| --- | ---: | ---: | ---: | ---: |
| Lowest income | 3 | 375 | 750 | 375 |
| Lower middle | 5 | 625 | 750 | 125 |
| Middle income | 7 | 875 | 750 | -125 |
| Upper middle | 10 | 1250 | 750 | -500 |
| Highest income | 15 | 1875 | 750 | -1125 |

Across these five representative households, charges sum to 5000, dividends to 3750, and retained funds to 1250. Net transfers sum to -1250. These are five-household totals, not population or national estimates.

With the same response, rebate share and household size, the aggregate price trials are:

| Price · USD/tCO2e | Assumed reduction | Average remaining tonnes/year | Average annual charge · USD | Equal annual dividend · USD | Annual retained funds per household · USD |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0% | 16 | 0 | 0 | 0 |
| 25 | 10% | 14.4 | 360 | 270 | 90 |
| 50 | 20% | 12.8 | 640 | 480 | 160 |
| 100 | 40% | 9.6 | 960 | 720 | 240 |
| 125 · current | 50% | 8 | 1000 | 750 | 250 |
| 150 | 60% | 6.4 | 960 | 720 | 240 |
| 200 | 80% | 3.2 | 640 | 480 | 160 |

The displayed arithmetic is worked in decimal numbers; binary floating-point outputs can differ in the last digits. A higher price can collect less revenue because the chosen response reduces the remaining taxable emissions. For example, the average charge falls from 960 at price 100 to 640 at price 200. This conditional accounting relationship does not establish a causal response, an optimal price or a complete economic outcome.

## JavaScript API

`dist/policy-sensitivity.js` is a zero-dependency browser-compatible ES module exporting:

- `POLICY_CARBON_PRICES`: the frozen array `[0, 25, 50, 100, 150, 200]`.
- `buildPolicyPriceSensitivity(input = {})`: validates through `calculateScenario`, then returns `{ input, prices, rows }`. `input` contains the four normalized model inputs. Each row is `{ carbonPrice, isCurrent, scenario }`, and `scenario` is a complete `calculateScenario` result at that trial price.
- `policySensitivityToCSV(report)`: rebuilds the comparison from `report.input` and exports the complete evidence as CSV. Edited `prices`, `rows`, calculated values or household labels are ignored. Editing valid input values intentionally produces a new comparison; invalid inputs are rejected.

Missing input fields use the existing model defaults. Inputs must be finite numbers within the existing ranges: price 0–200, rebate share 0–100, response 0–40, and household size 1–6. Numeric strings are not coerced. Unknown fields are ignored, matching `calculateScenario`. Explicit `undefined`, `null`, nonfinite numbers and out-of-range values are errors for known fields. The builder does not mutate the caller's inputs or fixed household records. Its normalized input and each trial's input and household records are separate snapshots, not shared mutable objects.

The model uses JavaScript binary64 numbers. Exact current-price identity means the accepted JavaScript number, not an arbitrary-precision decimal or a rounded screen label. Zero and negative zero are the same numeric price. Derived quantities retain the existing model's precision limits and neutral-transfer tolerance. Underflow can make an outcome zero even when the current price is positive; the comparison does not alter that existing behavior.

## Complete CSV evidence

The CSV contains the app version, original normalized inputs, fixed grid and current-price identity, annual units, synthetic-data declaration and interpretation limits. It preserves all five original household identifiers, labels, incomes, unscaled emissions baselines at 2.5 people and equal weights. Those reference baselines are distinguished from each trial's household-size-adjusted baseline emissions.

Every trial includes all aggregate outputs and all five-household totals, including the budget residual. Every household ledger includes income, scaled baseline emissions, remaining and avoided emissions, annual charge, dividend, net transfer and net transfer as a percentage of income. The current marker appears with the trial evidence so an off-grid current input remains identifiable.

Numbers use JavaScript's `String` round-trip representation, including scientific notation for tiny values. Screen rounding is not used in the export. CSV records use CRLF line endings, and fields containing commas, quotes or line breaks are quoted with embedded quotes doubled. Metadata and household labels come from the implementation's fixed text; the exporter does not trust edited result labels. A CSV is reproducible accounting evidence, not a signed or authenticated research record.

## Interpretation and verification

At a positive price, `winners` counts the synthetic groups with nonnegative direct net transfers under the model's relative numerical tolerance; it is zero at price zero. This count does not measure welfare. A 100% rebate returns all collected revenue equally and leaves zero retained funds. For any rebate share, total charges equal total dividends plus retained funds within floating-point precision. Total net household transfers equal the negative of retained funds within the same precision limit.

The model omits abatement costs, consumption substitution beyond its chosen response, price and wage changes, administrative costs, within-group variation, public spending benefits, environmental damages and broader economic effects. Holding these omissions fixed across prices does not make them immaterial. The trial grid and synthetic household records have no empirical probability or national representativeness claim.

Run `node --test test/policy-sensitivity.test.mjs` for the comparison and CSV tests, then `npm test` and `npm run check` for project integration. Verification should include an independently worked example, complete household and budget identities, exact off-grid/tiny current markers, unchanged model source, strict input behavior, isolated snapshots and recomputation of exports. Numeric comparisons use scale-aware tolerances; a tolerance used to assess arithmetic must never merge distinct trial prices.
