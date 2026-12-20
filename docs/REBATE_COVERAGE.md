# How much carbon revenue would cover each household’s charge?

Open the [Policy lab](https://vikrammenon09.github.io/carbon-commons/#policy) and expand **What rebate covers each group’s charge?**. Each row asks how much revenue would need to be returned equally for that group’s rebate to match its annual charge. All five households are synthetic and equally weighted. All amounts are illustrative USD per household for one year.

## A worked example

Use the default price of $50 per tonne CO₂e, 75% returned, a 10% response at $100 and an average household size of 2.5 people. The common emissions reduction is 5%. The average charge is $760, so each household receives $570 and $190 per household remains for public use.

The middle-income household starts at 14 tonnes CO₂e. Its charge is 14 × 0.95 × $50 = $665. The current rebate leaves it $95 short. To close the gap, select **Use 87.5%**. Every household now receives $665, and the amount retained falls to $95 per household. The charge itself stays the same.

| Synthetic group | Charge | Current net at 75% | Share needed | Public funds at that share |
| --- | ---: | ---: | ---: | ---: |
| Lowest income | $285 | +$285 | 37.5% | $475 |
| Lower middle | $475 | +$95 | 62.5% | $285 |
| Middle income | $665 | −$95 | 87.5% | $95 |
| Upper middle | $950 | −$380 | 125% | Over budget |
| Highest income | $1,425 | −$855 | 187.5% | Over budget |

Each row describes a separate revenue split. The last column gives the funds retained **per household** at that split. Adding across rows has no budget interpretation. At 100% the dividend equals the average charge of $760. That still leaves the upper-middle group $190 short and the highest-income group $665 short.

## Why the percentages stay fixed

Let `bᵢ` be a household’s original annual tonnes at the default size. The baseline average is (6 + 10 + 14 + 20 + 30) / 5 = 16 tonnes. Let `k` combine the price, size and modeled response. The [policy model](METHODOLOGY.md#inputs-and-equations) uses one common factor for all households.

```text
k = carbon price × (household size / 2.5) × (1 − reduction rate)
charge for i = k × bᵢ
average charge = k × 16
equal rebate = average charge × share / 100
required share for i = 100 × bᵢ / 16       when k > 0
retained funds at that share = average charge − equal rebate
```

With a positive price, the allowed household size and response make `k` positive. It cancels from the ratio of each charge to the average charge. A different price, response or household size can change every dollar amount without changing these percentages. Different group-specific responses, weights, sizes or exemptions could change that result. At price zero all charges and rebates are zero at every share, so there is no unique threshold.

## Try a share and keep the evidence

- Opening the table or exporting it leaves the scenario untouched. **Use** changes the current share for all groups and follows the same browser storage rules as a form edit. Previously saved copies are preserved. Save the initial case first if you want a side-by-side comparison.
- The exact half-point share remains active while you edit other assumptions, save, share or reload. Use the arrow keys on the revenue slider to return to the ordinary five-point grid. From 87.5%, one step down gives 85% and one up gives 90%.
- **Export rebate thresholds CSV** creates `carbon-commons-policy-rebate-coverage.csv` with the release version, scope, all four inputs, unscaled tonnes, current charge and net transfer, required share, retained funds and reason codes. The existing scenario and sensitivity files keep their own formats.
- The slider label, coverage summary, price comparison and CSV preserve the stored share at JavaScript’s numeric precision, including values just above or below a threshold. The interface rounds monetary amounts for display. The model normalizes tiny differences around a tie using its [relative tolerance](METHODOLOGY.md#inputs-and-equations). The applied button matches the actual input share exactly. A displayed zero net transfer alone does not identify the exact share.

| Threshold status | Required share | Retained funds status |
| --- | --- | --- |
| `reachable` | Within 0–100% | `available` when the trial verifies, otherwise `precision_limit` |
| `above_limit` | Greater than 100%, shown for context | `above_limit` |
| `no_charge` | Blank at a zero price | `no_charge` |

A blank monetary cell always has a reason in the next column. At a positive price the percentage still follows from the baselines even when dollar calculations approach the limits of binary64. The tool withholds the trial amount and apply button when the average charge is below 2⁻¹⁰²², a positive retained amount rounds to zero, or the model fails to reproduce a neutral transfer. Very small current transfers may themselves round or underflow.

## Scope and sources

These calculations describe direct charges and equal household payments only. They exclude abatement costs, wider price and wage effects, public spending benefits, within-group variation and environmental damages. The percentages are consequences of the five invented baselines. They cannot identify an optimal policy or establish household welfare effects.

Section 5.4 of [OECD Employment Outlook 2024, chapter 5](https://www.oecd.org/en/publications/oecd-employment-outlook-2024_ac8b3538-en/full-report/component-9.html) explores how returning different shares of carbon revenue affects households. This lab uses one equal payment per synthetic household. The chapter provides background only. No OECD data, figures or model parameters are reproduced. We checked the chapter and [OECD website terms](https://www.oecd.org/en/about/terms-conditions.html) on 20 December 2026.

## Developer checks

`buildRebateCoverage(input)` delegates validation and current cash flows to `calculateScenario`. It uses the frozen unscaled baselines for the share calculation, then runs each feasible trial with only `rebateShare` changed. `rebateCoverageToCSV(report)` rebuilds from the input snapshot and ignores edited results. The controller preserves the selected value with the existing off-grid range mechanism.

```sh
node --test test/rebate-coverage.test.mjs test/rebate-coverage-view.test.mjs test/ui.test.mjs
npm test
npm run check
```
