# Offline scenario reports

Use **Export report** in either lab to download the current valid scenario as a self-contained HTML document. Open the downloaded file in a browser, then use the browser's **Print** command to print it or save a PDF. The report includes every assumption and modeled result for that one scenario. It does not require a saved case.

Business files are named `carbon-commons-business-report.html`; policy files are named `carbon-commons-policy-report.html`. Repeated exports of the same accepted inputs with the same app version produce the same HTML. There is no timestamp, custom title, saved-case name or local case identifier. Exporting a report does not save a case or change browser storage.

An invalid draft keeps the last valid results visible in the app but disables this current-scenario export. Repair the input before downloading a report. Saved-case JSON, comparison CSVs and price-comparison CSVs remain separate exports with their existing scopes.

## Reading, printing and sharing

The downloaded report uses inline styling and system fonts. It contains no scripts, images, external stylesheets, font downloads, forms, embedded active data or automatically requested network resources. It opens directly from a `file://` location while offline. Its content security policy permits inline styling and otherwise disallows resource loads, base-URL changes and form submissions.

The two links marked **online** lead to the canonical live lab and its methodology. The lab link contains the report's normalized inputs in a scenario fragment so the scenario can be reproduced. Following either link needs a network connection; neither is required for reading or printing. Sharing the report shares all of its assumptions and outputs, including the values in that link.

Tables have captions and row headers, and their named regions can receive keyboard focus for horizontal scrolling on narrow screens. In print, tables fit the available page width, long exact values wrap, headers repeat across pages and scroll containers expand to reveal their contents. Use A4 or US Letter in the browser's print settings. Pagination and browser-supplied headers or footers depend on the browser and print settings; the report does not run a print script.

The document's app version identifies the implementation that generated it. It is not a signature, proof of origin, dataset date or calibration. HTML is a readable snapshot; use saved-case JSON when you need to import saved assumptions into the app.

## Complete numerical evidence

Data tables use JavaScript's `String` representation of every accepted numeric value, including scientific notation. This preserves the accepted binary64 number for round trips; it does not preserve an originally typed decimal token or supply arbitrary decimal precision. No display rounding is applied to these tables. Zero is shown as `0`. A model value of `null` is shown as **Not defined** and is never replaced by zero.

### Business report

The report contains all nine normalized inputs:

| Input | Unit | Accepted range |
| --- | --- | --- |
| `revenue` | Illustrative constant USD/year | 0–1 trillion |
| `operatingCost` | Illustrative constant USD/year before the carbon charge | 0–1 trillion |
| `annualTonnes` | Tonnes CO2e/year | 0–1 billion |
| `carbonPrice` | USD per tonne CO2e | 0–200 |
| `reductionPercent` | Percent | 0–100 |
| `investment` | Illustrative constant USD at year zero | 0–1 trillion |
| `annualSavings` | Illustrative constant USD/year, excluding avoided carbon charges | 0–1 trillion |
| `horizonYears` | Whole years | 1–30 |
| `discountRate` | Annual real percent | 0–100 |

The outcome table retains all 15 scalar results: `baselineCarbonCost`, `remainingTonnes`, `avoidedTonnes`, `futureCarbonCost`, `avoidedCarbonCost`, `baselineProfit`, `futureProfit`, `annualBenefit`, `paybackYears`, `yearOneNetBenefit`, `baselineMargin`, `futureMargin`, `presentValueBenefits`, `netPresentValue` and `undiscountedNetBenefit`.

The full ledger includes year zero and every year through `horizonYears`, with six columns: `year`, `cashFlow`, `discountFactor`, `presentValue`, `cumulativeCashFlow` and `cumulativePresentValue`. The upfront investment occurs at year zero; constant annual benefits occur at each year end. Annual operating cash surplus excludes the upfront investment and is before income tax. Present values are in constant USD at year zero. Simple payback and discounted net present value retain their different definitions.

**Independently worked example:** set investment to USD 100, annual operating savings to USD 60, carbon price to zero, the period to two years and the annual real discount rate to 100%. The year-zero cash flow and present value are `-100`. The two year-end cash flows are `60` each, discounted by `0.5` and `0.25` to `30` and `15`. Present value of benefits is `45`, net present value is `-55`, and undiscounted net cash flow is `20`. The cumulative present values are `-100`, `-70` and `-55`.

`Not defined` can reflect a missing finite ratio, such as payback when benefit is zero or margins when revenue is zero, or a nonzero result beyond representable numerical precision. If a positive discounted benefit is too small to represent, the relevant present-value rows and dependent present-value totals remain undefined. The report preserves the [investment model's numerical behavior](INVESTMENT.md).

### Policy report

The four inputs retain the existing limits: `carbonPrice` is 0–200 USD per tonne CO2e, `rebateShare` is 0–100%, `response` is 0–40% assumed reduction at USD 100 per tonne, and `householdSize` is 1–6 people.

The summary table includes all eight outputs: `reductionRate` as the model's fraction, average `baselineTonnes`, `afterTonnes`, `avoidedTonnes`, `averageTax`, `dividend`, `publicFundsPerHousehold` and `winners`. The last field counts synthetic groups with nonnegative direct net transfers at a positive price; it is zero at zero price and is not a welfare measure.

The budget table includes all nine totals across exactly five representative households: `householdCount`, `baselineTonnes`, `afterTonnes`, `avoidedTonnes`, `tax`, `dividends`, `publicFunds`, `netHouseholds` and `budgetBalance`. These totals are not population or national estimates.

The source-definition table preserves each synthetic household's `id`, `label`, annual `income` and original `baselineTonnes` at 2.5 people. These unscaled definitions remain distinct from the size-adjusted scenario values. Color is presentation metadata, not a numeric model assumption.

Each of the five household sections includes `id`, `label`, `income`, size-adjusted `baselineTonnes`, `afterTonnes`, `avoidedTonnes`, `tax`, `dividend`, `net` and `netShareIncome`. Emissions are annual tonnes CO2e, cash flows are illustrative annual constant USD, and `netShareIncome` is a percentage. Household size scales emissions only; incomes remain fixed. Every group has the same assumed percentage response and receives the same rebate per household, not per person.

**Default example:** the average remaining emissions are 15.2 tonnes, annual charge is USD 760, equal rebate is USD 570 and retained public funds are USD 190 per household. All five source definitions and household ledgers appear in the report, including the lowest-income household's charge of USD 285 and net transfer of USD 285.

**Additional worked example:** at price 125, response 40, rebate share 75 and household size 2.5, the reduction fraction is `0.5`. Average remaining emissions are `8`, annual charge is `1000`, rebate is `750` and retained funds are `250`. Household charges are `375`, `625`, `875`, `1250` and `1875`; net transfers are `375`, `125`, `-125`, `-500` and `-1125`. Total charges are `5000`, dividends `3750`, retained funds `1250` and net household transfers `-1250`. Exact exported binary64 values can differ from hand-worked decimal arithmetic in their final digits.

## JavaScript API and safety boundary

`dist/scenario-report.js` exports `scenarioReportHTML(mode, input = {})`. It accepts only `"business"` and `"policy"`, returns a complete HTML string, and rejects unknown modes. It calls `calculateBusiness` or `calculateScenario` directly, so missing fields use that model's defaults and known fields retain the existing validation. Known input fields must be finite numbers in bounds; numeric strings, explicit `undefined` or `null`, nonfinite values and fractional business horizons are rejected. An omitted or `undefined` input argument uses defaults; an explicit invalid object type is rejected by the model.

The exporter recomputes from the supplied inputs and never accepts supplied outputs, household labels, report titles or saved-case names. Unknown input properties are ignored under the existing model contract. Caller inputs and the fixed household definitions are not mutated. No second arithmetic engine, new numerical range, persistence field or saved-link schema is introduced.

The live-lab link is constructed only from a fixed canonical URL and `buildHash(mode, normalizedInput)`. The methodology destination is fixed. Every interpolated value and link is HTML-escaped. No caller-provided value can become markup or choose an external destination. The static report carries no executable export code.

## Scope and verification

Both reports describe hypothetical educational scenarios. They contain no measured emissions dataset, forecast, empirical response estimate, welfare analysis or investment advice. Money is illustrative constant USD without calendar-year or exchange-rate calibration. The policy report is one annual accounting scenario. The business report assumes constant annual benefits over the chosen period and excludes inflation, salvage value, replacements, financing and income taxes. The existing [methodology and omissions](METHODOLOGY.md) apply in full.

Run `node --test test/scenario-report.test.mjs` for the report contract, then `npm test` and `npm run check` for integration. Checks include independently worked business and policy examples, every field and ledger row, undefined versus zero values, tiny and long numbers, 30-year reports, unchanged limits, invalid types, ignored hostile extra properties, deterministic HTML and the absence of automatic network resources. Independent HTML parsing checks full cell coverage and hand-calculated values separately from the implementation's model calls.

Actual-browser verification complements those checks: download each report from a valid current scenario, confirm invalid drafts cannot export, open the file while offline, inspect keyboard access and a 320px viewport, and inspect A4 and US Letter print previews for complete, readable tables. Test the maximum business horizon and long exact values as well as ordinary examples. Printing must preserve content without relying on color or background graphics.
