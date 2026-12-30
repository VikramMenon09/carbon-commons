# Carbon Commons

**Business decisions. Environmental outcomes. Transparent economics.**

Carbon Commons is a zero-dependency interactive lab for exploring carbon costs, emissions-reduction investments, and household rebates. It is an educational scenario tool with explicit assumptions, accessible charts, shareable scenarios, and reproducible CSV exports.

[Open the live lab](https://vikrammenon09.github.io/carbon-commons/) · [Contribute](CONTRIBUTING.md) · [Review record](docs/REVIEW.md)

## What you can do

- **Business lab:** enter revenue, operating costs, emissions, a carbon price, investment cost, and a signed yearly operating change: savings (+) or added costs (−), excluding carbon charges. Compare annual outcomes and simple payback, then choose a 1–30 year period and real discount rate to see net present value and every year's cash flow. See the [operating-change guide](docs/OPERATING_CHANGES.md) and [investment timeline guide](docs/INVESTMENT.md).
- **Explore carbon prices:** hold the other business assumptions fixed and compare six illustrative prices plus your exact current price. Estimate the carbon price at which discounted net cash flows cover the investment, with explicit out-of-range and undefined cases. Export the inputs, break-even evidence, outcomes and full annual ledger for every sampled trial. See the [price sensitivity guide](docs/SENSITIVITY.md).
- **Compare prices and discount rates** in the business lab to see where net present value changes sign. Find your current case in the table or export all 30–42 combinations with their assumptions. See the [worked investment matrix](docs/INVESTMENT_MATRIX.md).
- **Check upfront-cost recovery:** open the business cash-flow details to see the first year-end with a nonnegative cumulative balance, with and without discounting. CSV and offline reports retain the adjacent balances, missing-result distinctions and numerical limits. See the [recovery guide](docs/RECOVERY.md).
- **Policy lab:** vary a carbon price, revenue recycling, assumed emissions response, and household size. Compare direct charges and equal rebates across five synthetic income groups.
- **Find the rebate needed to cover a charge.** Try the exact share for each synthetic household group. See how much revenue would remain for public use, which shares exceed the budget and how to export all five results. Follow the [worked example](docs/REBATE_COVERAGE.md).
- **Compare who gets the rebate.** Keep the same budget and split it among the lowest one, two, three or four income groups. See how each household’s net transfer changes from an equal payment to all five. Export all 25 rows from the [rebate comparison](docs/REBATE_TARGETING.md).
- **Compare policy prices:** explore emissions, charges, rebates and each household group's net transfer at six illustrative prices plus your exact current price. Export the assumptions, household definitions, budget totals and every trial's full ledger. See the [policy price guide](docs/POLICY_SENSITIVITY.md).
- **Compare scenarios:** save three business and three policy cases in browser-local storage. With two or more cases, compare every assumption and the main modeled outcomes side by side, choose a reference for the differences, and export the whole comparison to one CSV. Reload individual cases or copy reproducible links. See the [comparison guide](docs/COMPARISONS.md).
- **Move saved cases between browsers:** export both labs' saved assumptions to JSON, review an imported file, and add valid cases as copies. Matching cases are skipped and insufficient space stops the entire addition. See the [scenario-file guide](docs/SCENARIO_FILES.md).
- **Keep a readable scenario report:** export the current business or policy case as a self-contained HTML file. Open it offline or print it with all assumptions, units, results and the complete annual or household ledger. See the [report guide](docs/SCENARIO_REPORTS.md).

All presets are hypothetical, in illustrative USD. The models are **not calibrated forecasts, accounting statements, or investment appraisals**. Read the [methodology](docs/METHODOLOGY.md) for every equation, omission, and primary source.

## Run locally

Requires Node.js 22 or newer. No installation or API key is needed.

```sh
git clone https://github.com/VikramMenon09/carbon-commons.git
cd carbon-commons
npm start
```

Open **http://127.0.0.1:4173**. To use another port, run `PORT=4174 npm start`.

```sh
npm test
npm run check
```

Tests exercise independently calculated examples, conservation of policy revenue, boundary conditions, numerical precision, CSV fidelity, shared links, and storage failures. Continuous integration runs the same checks for pull requests.

## How the project fits together

| Location                                            | Purpose                                                       |
| --------------------------------------------------- | ------------------------------------------------------------- |
| `dist/index.html`, `dist/styles.css`, `dist/app.js` | Responsive interface and charts                               |
| `dist/business.js`                                  | Business operating-cash-flow and emissions accounting         |
| `dist/investment.js`, `dist/investment-view.js`       | Discounted cash-flow ledger, timeline and investment summaries |
| `dist/recovery.js`                                  | Year-end upfront-cost recovery evidence from the existing ledger |
| `dist/sensitivity.js`, `dist/sensitivity-view.js`     | Fixed-assumption carbon-price trials, accessible table and complete CSV |
| `dist/investment-matrix.js`, `dist/investment-matrix-view.js` | Joint price and real-rate trials, signed NPV table and matrix CSV |
| `dist/break-even.js`                               | Bounded investment break-even estimates from the unchanged cash-flow model |
| `dist/model.js`                                     | Household carbon-charge and rebate accounting                 |
| `dist/policy-sensitivity.js`, `dist/policy-sensitivity-view.js` | Policy price trials, household transfer tables and full CSV evidence |
| `dist/rebate-coverage.js`, `dist/rebate-coverage-view.js` | Household rebate thresholds, feasible share controls and CSV evidence |
| `dist/rebate-targeting.js`, `dist/rebate-targeting-view.js` | Fixed-budget rebate alternatives and household comparison CSV |
| `dist/state.js`                                     | Validation of stored records and shareable scenarios          |
| `dist/workspace.js`                                 | Working scenarios, safe recovery, and browser-storage updates |
| `dist/scenario-file.js`, `dist/scenario-file-view.js` | Bounded saved-case files, explicit import previews and portable input snapshots |
| `dist/scenario-report.js`                           | Self-contained, printable reports recomputed from valid scenario inputs |
| `dist/comparison.js`, `dist/comparison-view.js`       | Recomputed saved-case comparisons, CSV evidence, and accessible tables |
| `dist/form.js`, `dist/format.js`                    | Draft input validation and consistent numerical presentation  |
| `dist/version.js`                                   | App release identifier included in CSV, saved-case JSON and HTML reports |
| `test/`                                             | Node's built-in test suite                                    |
| `docs/METHODOLOGY.md`                               | Formulas, units, examples, and limits                         |
| `scripts/serve.mjs`                                 | Local static preview                                          |

Read the [interface guide](docs/INTERFACE.md) for the simplified assumptions-to-results journey, and [the architecture and maintenance guide](docs/ARCHITECTURE.md) for the input, model, rendering and persistence boundaries.

Static hosting serves the `dist/` directory. All asset paths are relative, so the app also works beneath a repository path. The optional `.openai/hosting.json` binds the private Sites preview; forks should remove that file before creating their own Site.

## Data and privacy

The app sends no scenario data to a backend and requires no account. Saved scenarios stay in the current browser. A copied scenario URL includes its input values; share it only when you intend those inputs to be visible. CSVs include numerical assumptions and outputs; saved-case JSON files preserve names and inputs for reimport. HTML reports include the current scenario's inputs and results, with no scripts or automatic network requests; their labeled online links work when deliberately opened. Browser storage can be cleared or unavailable, so use exports for durable copies. File imports are processed in the browser and never automatically replace existing cases or the current form. If stored data is unreadable or partly invalid, the app keeps valid records in memory and pauses automatic saving. It preserves the original stored value until you explicitly choose to replace browser data with the current session. Unrelated changes from another tab are merged before ordinary writes; simultaneous changes to the same scenario can still replace one another.

The existing typefaces are served locally with the app under their upstream SIL Open Font Licenses; source URLs, hashes and licenses are in `dist/fonts/`. System fonts remain available as fallbacks. No external font requests, analytics, or tracking scripts are included.

## Development and attribution

Built with AI assistance from Codex, with an independent Claude review of calculations and implementation. AI-assisted work is credited accurately; model outputs remain subject to the documented assumptions and tests.

The project is maintained through focused pull requests. Contributions that improve economic interpretation, business examples, accessibility, or environmental data quality are welcome.

MIT licensed. Copyright 2026 Vikram Menon.
