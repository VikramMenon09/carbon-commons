# Investment timing in the business lab

Version 1.3.0 adds a discounted cash-flow timeline to the existing hypothetical business calculation. Choose an **Analysis period** of 1–30 whole years and an **Annual real discount rate** of 0–100%. Defaults are five years and 0%; these preserve the previous five-year illustration and are not suggested investment assumptions.

The selected period assumes the annual net cash effect continues for that many years. It does not verify asset life, future savings, added operating costs or policy. Since version 1.10, the existing `annualSavings` input accepts signed operating changes: positive means savings and negative means added yearly costs, excluding carbon charges. See [signed operating changes](OPERATING_CHANGES.md). Values are illustrative constant USD, without a price-year calibration; the real discount rate excludes general inflation. The model does not escalate prices or convert nominal cash flows. The annual emissions, carbon charges, cash surpluses, margins and simple payback remain unchanged when timing inputs change.

## Timing and equations

Let `I` be the upfront investment, `B` the signed annual operating change plus avoided carbon charge, `N` the selected years and `r = discountRate / 100`.

```text
Year 0: cashFlow = −I; discountFactor = 1; presentValue = −I
Years t = 1..N: cashFlow = B
discountFactor_t = (1 + r)^(-t)
presentValue_t = B × discountFactor_t
presentValueBenefits = sum(presentValue_t for t = 1..N)
netPresentValue = presentValueBenefits − I
undiscountedNetBenefit = N × B − I
cumulativeCashFlow_t = t × B − I
cumulativePresentValue_t = sum(presentValue_j for j = 1..t) − I
```

Investment occurs today, once. Every recurring net cash flow, positive or negative, occurs at each **year end**, including year one. At 0% the discounted and undiscounted values coincide. Simple payback divides investment by annual net cash effect only when that effect is positive and ignores discounting; it is undefined for zero or negative annual effects, including with zero investment; it is not a discounted payback or an IRR calculation.

For an independently worked example, set carbon price to zero, annual savings to 60, upfront investment to 100 and the period to two years. A deliberately extreme 100% rate gives discounted benefits of 30 and 15: total present value 45, net present value −55, and undiscounted net cash flow 20. At 0%, benefits total 120 and net present value is 20. Neither rate is a recommendation. At the standard business defaults, five benefits of 15,750 total 78,750 at 0%, leaving 28,750 after the 50,000 investment.

## Read, save and export

The main summary shows net present value and its timing assumptions. The supporting detail includes present value of year-end net cash flows and undiscounted net cash flow. The API key `presentValueBenefits` is retained for compatibility and can be negative. The solid chart line is cumulative present value; the dashed line is cumulative undiscounted cash flow. Open **Review cash flow by year** to see the two supporting totals, chart and table, including year zero and every selected year. This detail starts closed; its scroll region and chart can receive keyboard focus on narrow screens. The primary NPV and chosen period/rate remain visible.

Open **Explore carbon prices** to see a [bounded break-even estimate](BREAK_EVEN.md) for these same timing assumptions. It asks what constant price would cover the upfront investment, while holding all other inputs fixed.

Both timing inputs travel with saved cases and scenario links. Complete older seven-input business records and links open at five years and 0% when neither timing input is present. Reading does not replace browser data. Reload older open tabs before using them to replace browser data: a tab running 1.2.0 does not understand the timing fields and its explicit replacement action would discard them. An incomplete or invalid new record remains invalid; valid legacy compatibility does not waive ordinary recovery rules for damaged records.

**Export CSV** recomputes the current valid scenario and includes all nine inputs, annual results, three investment summaries and the entire six-column ledger. **Export comparison CSV** includes each saved case's inputs and summary differences; export a case separately for its annual rows. On-screen rounding does not affect CSV calculation precision.

## Numerical contract

Version 1.11 adds [upfront-cost recovery summaries](RECOVERY.md) inside the same cash-flow disclosure and in the current business CSV and offline report. They identify the first nonnegative year-end balance in this ledger, with and without discounting. They preserve separate no-outlay, not-reached and unrepresentable states and do not change the ledger, simple-payback ratio or model return shape.

`calculateBusiness` returns the existing annual results plus `presentValueBenefits`, `netPresentValue`, `undiscountedNetBenefit` and `cashFlows`. Each ledger row has `year`, `cashFlow`, `discountFactor`, `presentValue`, `cumulativeCashFlow` and `cumulativePresentValue`. There are `N + 1` rows, beginning at zero. The two timing inputs are validated with the rest of the business inputs; fractions are rejected for years and numeric strings are not coerced.

At zero rate, totals use direct multiplication. At positive rates, stable logarithmic discount factors and summation reduce floating-point error. Near a neutral result, discount losses are calculated separately so a genuinely small negative NPV is not erased by subtracting two rounded large totals. As a result, an accurately retained small NPV can differ from subtracting the separately rounded exported totals. Accounting identities should be checked with a scale-aware tolerance.

If a nonzero annual present value of either sign becomes too small for JavaScript to represent, that row's present value and dependent cumulative present values, total present value of year-end net cash flows and NPV are `null` (displayed/exported as **Not defined**). Undiscounted values and the annual model remain available. Exact zero net cash effects remain zero, rather than being treated as missing. No fixed monetary floor suppresses small positive or negative values; finite precision still limits calculations.

## Scope and source

A positive modeled NPV does not establish that an investment is suitable. No inflation, salvage value, replacement costs, construction delay, financing, income taxes, grants, changing benefits or probability distribution is included. Unentered costs are absent. This is a transparent accounting illustration, not a full investment appraisal or an assessment of regulatory compliance.

The year-end present-value formula and uniform annual summation follow Figure 3-1 (printed page 25) of Joshua Kneifel and David Webb's [NIST Handbook 135e2025, *Life Cycle Costing Manual for the Federal Energy Management Program*](https://doi.org/10.6028/NIST.HB.135e2025). Section 3.3.1 (printed page 33) explains pairing constant-dollar flows with a real discount rate. The August 2025 edition was checked on 30 November 2026. This project uses those general arithmetic conventions only; it does not implement the handbook's federal methodology or adopt a federal rate. No source dataset, rate table or example is redistributed; all project scenarios are hypothetical.
