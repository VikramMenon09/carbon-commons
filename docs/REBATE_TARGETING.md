# Who receives the rebate?

Suppose a policy returns the same share of carbon revenue but pays fewer households. How much does each household gain or lose in direct payments? Carbon Commons 1.14 compares four eligibility rules with the universal payment in the [Policy lab](https://vikrammenon09.github.io/carbon-commons/#policy).

## Try it

1. In the Policy lab, open **What if fewer households received the rebate?**
2. Choose how many groups receive the payment, starting with the lowest income. Each of the five synthetic households represents 20% of this example population. The preview starts at three groups.
3. Compare the **Universal net** and **Targeted net** columns. Both subtract the household’s annual charge. A positive change means a larger payment. A household can receive more money and still pay more than it receives.
4. Choose **Export rebate comparison CSV** to keep all four alternatives and the universal reference.

The selector changes the preview only. Save, share, the scenario CSV and the printable report retain the universal policy. The preview remembers the selection while you edit assumptions or switch labs in this tab. Reloading restores the three-group preview.

## A worked example

All figures are **hypothetical**, in illustrative USD for one year. The [five invented households](METHODOLOGY.md#what-the-model-represents) have baseline emissions of 6, 10, 14, 20 and 30 tonnes CO₂e. At the default household size of 2.5 people these total 80 tonnes. The assumed 10% response at $100 per tonne gives a 5% reduction at $50 per tonne, leaving 76 tonnes.

The five households together pay **$3,800**. Returning 75% creates a **$2,850** rebate budget and leaves **$950** in public funds. Paying all five equally gives each $570. Splitting the same budget among the lowest three groups gives each eligible household $950.

| Income group | Charge | Universal net | Targeted payment | Targeted net | Change |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lowest income | 285 | +285 | 950 | +665 | +380 |
| Lower middle | 475 | +95 | 950 | +475 | +380 |
| Middle income | 665 | −95 | 950 | +285 | +380 |
| Upper middle | 950 | −380 | 0 | −950 | −570 |
| Highest income | 1,425 | −855 | 0 | −1,425 | −570 |
| **Total for five households** | **3,800** | **−950** | **2,850** | **−950** | **0** |

Three households receive $380 more each. The other two receive $570 less each. Both amounts total $1,140. The sum of net transfers stays at −$950 because the same amount is retained as public funds.

## Calculation and evidence

Let `n` be the number of eligible groups. Households are ordered by increasing income. The reference uses the original dividend from [the policy model](METHODOLOGY.md#inputs-and-equations).

```text
budget = sum of the five original dividends
payment = budget / n for the first n groups, zero for the others
net transfer = payment − original carbon charge
net as a share of income (%) = 100 × net transfer / annual income
change = payment − original dividend
```

The five-group reference uses the original dividend directly. Changes use the payment difference so a small change survives even when two much larger net charges round to the same value. As in the original model, a difference between payment and charge within eight machine epsilons times the larger amount counts as a zero net transfer. The interface rounds for readability. The calculations use JavaScript numbers and can have small rounding differences.

`carbon-commons-policy-rebate-targeting.csv` includes the release, model scope, four policy inputs, unscaled emissions, annual totals, units and calculation rules. The 25 household rows are five **separate** plans with five rows each. Group by eligible count before summing. Count 5 is the universal reference. Eligibility, annual income, emissions after scaling and response, charges, payments, net amounts, income shares and changes are included. The exporter rebuilds the evidence from validated inputs.

- At zero price, every charge and payment is zero. Returning 0% at a positive price leaves each household paying its full charge.
- At a positive price, amounts too small for reliable comparison produce `precision_limit`. The check covers charges, a positive rebate fraction and dividend, retained funds below a 100% return, nonzero net-to-income ratios and the payment differences when a positive budget is redistributed. A required magnitude below 2⁻¹⁰²², including underflow to zero, withholds all four alternatives.
- At this limit, the CSV retains eligibility, assumptions and original model figures for inspection. Blank alternative result fields mean unavailable. Original figures near the limit can themselves be rounded or zero.

## Assumptions and sources

All households have equal weight, the same size and the same assumed emissions response. Eligibility depends only on income order. The example assumes full participation, no administrative cost and no change to behavior or emissions when the recipients change. It omits variation within groups, other taxes and benefits, abatement costs, price and wage effects, and the use of public funds. The results describe direct cash flows and cannot establish welfare effects or recommend a policy.

For background, OECD (2024), [OECD Employment Outlook 2024, chapter 5, section 5.4](https://www.oecd.org/en/publications/oecd-employment-outlook-2024_ac8b3538-en/full-report/component-9.html), discusses a universal lump-sum transfer and the limits of targeting analysis. The income cutoffs, amounts and response assumptions here are invented for this lab. No OECD data, parameters or figures were copied. The chapter and [OECD terms](https://www.oecd.org/en/about/terms-conditions.html) were checked on 30 December 2026.

For a local check, run `node --test test/rebate-targeting*.test.mjs test/ui.test.mjs`, then `npm test` and `npm run check`.
