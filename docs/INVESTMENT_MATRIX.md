# When does an investment's net present value change sign?

Open the [business lab](https://vikrammenon09.github.io/carbon-commons/#business) and expand **Compare prices and discount rates**. At the default price of $50 per tonne CO₂e, the five-year net present value (NPV) is positive at a 15% annual real discount rate and negative at 20%. In the 20% row, moving to the $100 column makes it positive again. These are hypothetical scenarios in constant USD.

| Annual real rate | $0 per tonne CO₂e | $50 per tonne CO₂e | $100 per tonne CO₂e |
| ---: | ---: | ---: | ---: |
| 0% | $10,000.00 | $28,750.00 | $47,500.00 |
| 15% | −$9,774.14 | $2,796.44 | $15,367.02 |
| 20% | −$14,112.65 | −$2,897.86 | $8,316.94 |

Each cell above shows NPV in year-zero USD, rounded to cents. A positive value means that discounted net cash flows exceed the upfront investment. Zero means they match at calculation precision. A negative value means they fall short. In the app, **Current** marks the exact combination used by the main business result.

## Reproduce the comparison

The default case assumes 250 tonnes CO₂e per year, a 30% reduction, $12,000 in yearly operating savings and $50,000 spent at year zero. The annual avoided charge at $50 per tonne is `250 × 0.30 × $50 = $3,750`. That gives $15,750 in net cash flow at each of five year ends. With no discounting, `5 × $15,750 − $50,000 = $28,750`. At 20%, the same five payments have a present value of about $47,102.14. Subtract the upfront cost once to get −$2,897.86.

For each price `p` in USD per tonne CO₂e and rate `r` (annual percent divided by 100), the [business model](../dist/business.js) and [cash-flow ledger](../dist/investment.js) evaluate

```text
annual net cash flow = signed operating change + avoided tonnes per year × p
NPV = sum(annual net cash flow / (1 + r)^t for t = 1..years) − upfront investment
```

To check the sign boundary, try 20 tonnes per year, a 50% reduction, **−$50** in yearly operating change (an added cost), $150 upfront, two years and a deliberately extreme 100% rate. At $25 per tonne, the annual net cash flow is $200. The discounted payments are $100 and $50, so NPV is exactly zero. At $0 per tonne, the annual change is −$50 and NPV is −$187.50. No avoided emissions means the result is the same across a row. Annual revenue and operating cost affect the wider business comparison but cancel in this incremental calculation.

## Which pairs appear?

- Columns use $0, $25, $50, $100, $150 and $200 per tonne CO₂e. Rows use 0%, 5%, 10%, 15% and 20% annual real rates.
- Each axis also includes its current value once, in ascending numerical order. This yields 30, 35, 36 or 42 pairs. Enter a 7.25% rate and set the price to $65 to see 42. The sentence above the table compares the lowest and highest included rates at the current price.
- Only those two inputs vary. The other seven inputs stay fixed. Each trial holds its price, real rate and annual cash flow constant over the selected 1–30 years. These samples have no probability weights. A sign change between cells leaves the precise crossing unresolved. Use [Explore carbon prices](SENSITIVITY.md) to estimate a break-even price at one selected rate.

## Export and precision

**Export matrix CSV** downloads `carbon-commons-business-investment-matrix.csv`. The preamble includes the app version, timing, currency, scope, fixed grids and all nine original normalized inputs. After the `Investment matrix` line, read the header and one record per pair in ascending rate then price order. Each record includes the rate in percent, price per tonne, a current-pair flag, annual net cash effect, present value of the year-end cash flows, NPV and its sign. The flag is true exactly once. The separate [price sensitivity CSV](SENSITIVITY.md) includes full annual ledgers at the current rate.

The table rounds money for readability. CSV numbers retain JavaScript calculation precision. The sign uses the unrounded NPV. To preserve small differences, the model calculates NPV separately. For example, a $100 investment and a single $100 payment discounted at `1e-16` percent give an exported present value of $100 and NPV of `−1e-16` USD. Subtracting the two $100 amounts would erase that difference.

Binary floating-point arithmetic can leave a tiny residual near a balance, and the last digits of discounted values can differ across runtimes. Treat changes at that scale with caution. If a nonzero discounted cash flow underflows to zero, its total present value, NPV and sign read **Not defined**. The annual amount remains available.

Editing an input redraws the table once all inputs are valid. An invalid draft keeps the last valid results visible and disables the matrix download. Opening or exporting the table leaves the saved cases and shared-link format unchanged.

## Sources and limits

The price and rate grids are illustrative choices by this project, with no observed region, date, recommended rate or price-year calibration. The model omits inflation, financing, income taxes, replacement costs and salvage value. It supplies no forecasts or investment recommendations.

The [investment guide](INVESTMENT.md) explains the timing convention. Figure 3-1 and section 3.3.1 of Kneifel and Webb's [NIST Handbook 135e2025](https://doi.org/10.6028/NIST.HB.135e2025) describe year-end discounting and the use of real discount rates with constant dollars (checked 29 December 2026). This project uses the general arithmetic only. All examples are original, with no NIST data, rate tables or handbook content redistributed.
