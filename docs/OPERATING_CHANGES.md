# Operating savings and added costs

An emissions-reduction investment can have additional recurring operating costs. Version 1.10 lets the business lab represent that possibility with the existing `annualSavings` input, labeled **Yearly operating change** in the interface:

- A positive value means net operating savings in illustrative constant USD/year.
- A negative value means added operating costs in the same units.
- Zero means no operating-cost change apart from the separately calculated carbon charge.

The accepted range is −1 trillion through +1 trillion, with finite numeric inputs only. The unchanged default is +12000. Enter the net recurring effect of the costs and savings you intend to include, and **exclude avoided carbon charges**. The app adds the avoided charge separately; including it in the operating change would count it twice. Upfront investment stays a separate year-zero outlay.

No business input is an observed company value or an engineering benchmark. Examples below are invented to make the arithmetic reproducible. A lower emissions quantity does not establish a financial gain or a suitable investment.

## Signed cash flows

The formulas keep their existing API field names:

```text
annualBenefit = annualSavings + avoidedTonnes × carbonPrice
futureProfit = revenue − operatingCost + annualSavings − futureCarbonCost
cashFlow_0 = −investment
cashFlow_t = annualBenefit, for years 1 through the selected horizon
presentValue_t = cashFlow_t / (1 + real discount rate)^t
netPresentValue = sum(presentValue_t), including year zero
```

`annualBenefit` is shown as **Annual net cash effect** and can be positive, zero or negative. `futureProfit` still means operating cash surplus before income tax, not accounting net income. `presentValueBenefits` remains the API key for the present value of all year-end net cash flows; that total can be negative too. Neither the ledger nor its chart turns a loss into zero or an absolute value.

Simple payback is `investment / annualBenefit` only when the annual net effect is positive and the ratio is representable. Zero or negative annual effects give **Not defined**, including when investment is zero. This does not mean a negative cash-flow stream has a zero-year payback. NPV and the annual ledger remain available whenever the arithmetic is representable.

## Worked added-cost example

Keep the original defaults except set yearly operating change to **−5000**. The project still avoids 75 tonnes CO2e/year. At carbon price 50, it avoids a carbon charge of 3750/year, so the annual net cash effect is `−5000 + 3750 = −1250`. Five end-of-year flows at a 0% rate have total present value −6250. After the 50000 upfront investment, NPV is **−56250**. Simple payback is undefined.

Holding everything except carbon price fixed gives:

| Carbon price, USD/t CO2e | Annual net cash effect, USD/year | Five-year NPV at 0%, USD |
| --- | ---: | ---: |
| 50 | −1250 | −56250 |
| 100 | 2500 | −37500 |
| 200 | 10000 | 0 |

The bounded break-even calculation reaches the upper supported price of 200 in this example. Its retained adjacent evaluation below that price is negative. This is numerical evidence for the specified scenario, not a recommended price or a claim about real costs or policy.

For a separate discounting example, use investment 100, yearly operating change −60, carbon price 0, two years and a deliberately extreme 100% real rate. Year-end flows are −60 and −60. Their present values are −30 and −15, so the total present value of those flows is −45, NPV is **−145**, and undiscounted net cash flow is **−220**. Cumulative present values are −100, −130 and −145. Neither the rate nor the costs are recommendations.

## Saved cases and exported evidence

Signed values travel through working browser state, saved cases, comparisons, scenario links, portable JSON files, current-scenario CSV, price-sensitivity CSV, comparison CSV and offline HTML reports. Each export states the sign convention and retains the accepted numerical value. Exporters recompute from validated inputs rather than trusting supplied results. An invalid visible draft still disables current-scenario save, share and export actions; saved comparisons retain their separate scope.

The storage key, nine business-input keys and schema versions remain unchanged. Valid positive-savings cases keep their numerical results. Older app versions may reject a scenario with a negative operating change. **Reload or update every open Carbon Commons tab before using negative cases or replacing browser data.** A tab still running 1.9 can omit new negative-input cases from its recovered session; its **Replace browser data** action can then discard those cases from shared browser storage. Reading alone does not replace stored data. File `appVersion` metadata identifies an implementation and does not make an older client understand the expanded input range.

JavaScript uses finite-precision binary64 numbers. A nonzero discounted flow of either sign that underflows is shown as **Not defined**, along with dependent cumulative present values and PV totals. Genuine zero remains zero. Very small or large representable values may use scientific notation. This preserves the distinction between zero and unavailable numerical evidence; it does not imply practical measurement precision.

The [investment guide](INVESTMENT.md) gives the timing conventions and source references. The [methodology](METHODOLOGY.md) retains the other assumptions and exclusions: constant annual inputs, illustrative constant USD, no inflation, financing, income taxes, replacements or terminal value. The signed extension adds no dataset, new empirical estimate or investment recommendation.
