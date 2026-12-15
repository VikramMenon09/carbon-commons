# Upfront-cost recovery at year ends

Version 1.11.0 adds a recovery summary inside **Review cash flow by year** in the business lab. It identifies the first year-end with a nonnegative cumulative balance, once using discounted cash flows and once without discounting. It reads the existing ledger without changing the financial model, inputs, saved-case schema, URLs or assumptions. There are no new controls to configure.

For a positive upfront investment `I`, the two searches inspect years 1 through the selected horizon `N`:

```text
undiscounted balance at year t = t × annual net cash effect − I
discounted balance at year t = sum of present values through t − I
recovery year = first t whose ledger balance is nonnegative
```

The investment occurs at year zero and cash flows arrive only at year ends. A recovery year is therefore a whole year, with no interpolation. The existing **Simple payback** ratio remains separate: dividing 100 by 60 gives about 1.67 years, while two discrete year-end flows of 60 first cover 100 at the end of year 2. Neither output establishes suitability or ranks investments.

## Worked hypothetical examples

Set carbon price to zero, yearly operating savings to 60, upfront investment to 100 and the analysis period to two years. At 0% discounting, balances are −100 today, −40 at year 1 and +20 at year 2. Both summaries report year 2. At an illustrative 100% real rate, discounted balances are −100, −70 and −55, so discounted recovery is not reached within two years; undiscounted recovery remains year 2. These rates and values are invented teaching examples, not recommended inputs.

At the default inputs and 0% rate, annual net cash effect is 15,750. Year 3 has a balance of −2,750 and year 4 has +13,000. Both summaries report year 4, while the existing simple-payback ratio is about 3.17 years. Added operating costs can make the annual effect negative; those losses remain negative throughout the ledger.

## Four distinct outcomes

| Status in exports | On screen | Meaning |
| --- | --- | --- |
| `recovered` | End of year t | A first nonnegative year-end balance was found at year t. The preceding year and both balances are retained. |
| `not_recovered` | Not reached | All required balances are defined and negative through the selected period. This makes no claim about later years. |
| `no_upfront_cost` | No upfront cost | The upfront investment is zero, so there is no outlay to recover. This takes precedence even when later net cash flows are negative or unrepresentable. |
| `not_defined` | Not defined | A required cumulative balance became unrepresentable before any recovery could be established. This is not a zero balance or a conclusion that recovery cannot occur. |

An earlier identified crossing remains reported if a later discounted amount underflows. In that case the final balance is still **Not defined**. The summary does not invent later balances or treat a crossing as proof of continuing recovery outside the modeled period.

## Precision and evidence

The search compares the unrounded binary64 values in the existing ledger. Exact stored zero counts as covered; no monetary floor or epsilon replaces a small negative balance with zero. Display rounding does not drive classification. Near zero, floating-point rounding can change the reported year. For example, an upfront cost of 100 and one year of 127 at 27% has a mathematical discounted balance of zero, but the existing calculation retains about −1.42e−14 and reports no crossing. This feature deliberately reports the ledger's numerical result, not a proof of an exact mathematical threshold.

`investmentRecovery(result)` is an internal trusted-result helper, like the ledger renderer. Pass a fresh `calculateBusiness` result; it is not a validator for arbitrary imported reports. It returns `discounted` and `undiscounted`, each with exactly `status`, `year`, `previousYear`, `previousBalance`, `balance` and `finalBalance`. Crossing fields are `null` unless recovered. The final balance always retains the last ledger value, including zero, negative values or `null`. Inputs and ledger rows are not modified.

**Export CSV** and **Export report** recompute the current valid inputs before deriving recovery. Both retain all six fields for each basis. Discounted balances use illustrative constant USD at year zero; undiscounted balances use illustrative constant USD. The CSV section precedes the existing six-column annual ledger, which still ends the file. The offline HTML report adds a separate captioned table and interpretation. **Not reported** marks absent crossing fields; **Not defined** marks an unrepresentable final balance. Original inputs and every annual row remain available. Saved comparisons and price-sensitivity reports retain their existing summaries and formats; load a saved case and export it individually for recovery evidence.

## Source and scope

Joshua Kneifel and David Webb's [NIST Handbook 135e2025](https://doi.org/10.6028/NIST.HB.135e2025), sections 6.4–6.4.1 (printed pages 86–88), describes cumulative recovery, discounting and an integer-year criterion, and explains why payback alone cannot select or rank alternatives. Those pages and the [NIST reuse statement](https://www.nist.gov/open/license) were reviewed on December 14, 2026. This project applies the general convention to its existing hypothetical year-end model; it does not implement FEMP appraisal requirements or adopt a federal rate. No source dataset, example, illustration or software is redistributed. NIST has not endorsed this tool.

The [investment guide](INVESTMENT.md) documents the existing constant-dollar/real-rate convention, unrepresentable amounts and omitted inflation, financing, income taxes, replacements, terminal value and changing annual flows. Unentered costs remain absent. Recovery does not measure emissions effectiveness or establish regulatory compliance.
