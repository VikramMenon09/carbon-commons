# Carbon-price sensitivity

Version 1.5.0 adds **Explore carbon prices** to the business lab. It compares the existing business calculation at 0, 25, 50, 100, 150 and 200 illustrative USD per tonne CO2e. The exact current price is included once, in numerical order. A current price already on the grid produces six rows; any other valid price produces seven.

Only carbon price changes. Revenue, operating cost, baseline emissions, assumed emissions reduction, upfront investment, signed annual operating change, analysis period and real discount rate remain fixed at the current valid inputs. Emissions do not respond to the trial price in this business model. The household policy model is separate.

These sample prices are hypothetical, with no country, calendar year, observed market or probability distribution attached. They are not price forecasts or recommended assumptions. A positive NPV at one trial does not establish investment suitability. The table samples outcomes. Version 1.7.0 adds a separate [investment break-even estimate](BREAK_EVEN.md) above it, using the same assumptions and model. Neither feature optimizes a policy or verifies a complete investment appraisal.

## Use the comparison

Open **Explore carbon prices** below the annual business details. The table marks the current price and shows annual net cash effect, net present value over the selected period and simple payback. Prices retain their full JavaScript calculation tokens; other displayed amounts use the app's existing readable rounding. The table has a named keyboard-focusable scroll region for narrow screens. Price labels stay fixed on the left during horizontal scrolling; the period, rate and currency remain visible above the table.

The section starts closed. Its open state stays in the current tab through valid edits, reset, saved-case loads and lab navigation; opening it does not change browser storage. A valid input edit recomputes the trials. With an invalid draft, the previous valid results remain visible with the existing notice, and **Export sensitivity CSV** is disabled until all inputs are valid. Saved-case comparison exports retain their existing independent behavior.

**Export sensitivity CSV** creates `carbon-commons-business-price-sensitivity.csv`. It includes the app release, hypothetical scope and units, all nine current inputs, the sampling rule, break-even status and numerical evidence, every sampled trial's annual and investment summaries, and the complete year-zero-through-final-year ledger for every price. It uses calculation precision, rather than display rounding. Exporting does not save or replace a scenario.

Existing saved scenarios and links contain the same nine inputs. Loading one reconstructs its sensitivity report; there is no new stored setting, sample-price field or link migration. The original scenario CSV and saved-comparison CSV remain available.

## Arithmetic and worked examples

Every trial calls the existing business and investment engines. Let `A` be annual avoided tonnes, `S` signed annual operating change excluding carbon charges, `p` the trial carbon price, `I` upfront investment, `N` analysis years and `r` the entered real rate divided by 100:

```text
annualBenefit(p) = S + A × p
netPresentValue(p) = sum(annualBenefit(p) / (1 + r)^t, t = 1..N) − I
simplePayback(p) = I / annualBenefit(p), when annualBenefit(p) > 0 and the ratio is representable
```

The [investment guide](INVESTMENT.md) gives the timing, source and numerical conventions. Signed net cash flows occur at each year end, investment occurs once at year zero, and the price stays constant within each trial. Simple payback ignores discounting. All existing omissions, including financing, income taxes, replacement costs and salvage value, remain in effect.

At the default inputs, avoided emissions are 75 tonnes per year and operating savings are USD 12,000 per year. Over five years at 0%, NPV is USD 10,000 at a zero carbon price, USD 28,750 at the current price of USD 50/tonne, and USD 85,000 at USD 200/tonne. These differences come only from the avoided carbon charge.

For a separate hand-worked example, use baseline emissions 10 tonnes/year, reduction 20%, savings USD 10/year, investment USD 100, two years and a deliberately extreme 100% real rate. Avoided emissions are 2 tonnes/year. The two discount factors are 1/2 and 1/4, so present value of benefits is three quarters of annual benefit:

| Price · USD/t CO2e | Annual benefit · USD/year | NPV · USD at year zero |
| ---: | ---: | ---: |
| 0 | 10 | -92.5 |
| 25 | 60 | -55 |
| 50 | 110 | -17.5 |
| 100 | 210 | 57.5 |
| 150 | 310 | 132.5 |
| 200 | 410 | 207.5 |

A current price of 60.25 adds a seventh row with annual benefit 130.5 and NPV -2.125. The displayed NPV rounds to -2; the CSV retains -2.125. None of these example inputs is a recommended assumption.

With `annualSavings = -5000` and the other defaults unchanged, the six price trials retain the added cost. Annual net cash effect is −1250 at price 50, 2500 at 100 and 10000 at 200. Over five years at 0%, their NPVs are −56250, −37500 and 0. These are invented accounting examples, not estimated costs. See [signed operating changes](OPERATING_CHANGES.md).

## API and numerical behavior

`buildCarbonPriceSensitivity(input = {})` validates and normalizes through `calculateBusiness`, including its existing defaults for omitted fields. It returns `{ input, prices, rows, breakEven }`; each row contains `{ carbonPrice, isCurrent, scenario }`, where `scenario` is the full business result with its annual ledger. Exactly one row is current. `breakEven` contains the separately bounded analysis described in the [break-even contract](BREAK_EVEN.md); it does not add a row to the fixed price grid. The exported `FIXED_CARBON_PRICES` array is frozen; report arrays and input snapshots are independent copies. Caller inputs and model defaults are not changed.

`sensitivityToCSV(report)` requires an input object and reconstructs the report solely from that object. Modified result rows, labels, prices, break-even results or ledgers cannot change its output. Invalid input values still fail normal business validation; a partial input object retains the same defaults as the underlying model. CSV uses standard quoting, CRLF line endings and `String(number)` values. Undefined values are the explicit text `Not defined`.

Zero remains distinct from a small nonzero value. A nonzero discounted cash flow of either sign that underflows in the existing engine leaves its dependent PV and NPV values undefined; its trial and annual ledger are retained. An undefined payback also remains undefined. Exact current-price deduplication uses numerical equality, with no tolerance or rounding. Different nearby prices can have the same displayed or calculated outcome because the model uses finite-precision numbers; the input tokens still remain distinct.
