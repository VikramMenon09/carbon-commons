# Investment break-even carbon price

Version 1.7.0 adds **What price covers the investment?** inside the business lab's existing **Explore carbon prices** disclosure. It asks whether discounted year-end net cash flows cover the upfront investment within the supported 0–200 illustrative USD/t CO2e range. Only carbon price varies. The other eight normalized business inputs stay fixed, including avoided emissions, signed operating change, analysis period and real discount rate.

The estimate is hypothetical. It is not an observed market price, forecast, recommended carbon price, investment recommendation or a complete appraisal. No new data, rates or policy assumptions are introduced. The [investment guide](INVESTMENT.md) retains all timing and omission details: one investment at year zero, constant signed year-end net cash flows, no inflation, financing, income taxes, replacements or salvage value.

## Read the result

| Result | Meaning |
| --- | --- |
| Already covered at $0 | The operating change alone produces a nonnegative modeled NPV at zero carbon price. This is not necessarily equality with the upfront investment. |
| About $… / t CO2e | A numerical negative/nonnegative NPV boundary was found inside the supported range. The displayed price is rounded; it is an approximate estimate, not an exact mathematical root. |
| Not reached by $200 / t CO2e | NPV is still negative at 200. No higher price is inferred or offered as an input. |
| Price cannot close the gap | Modeled avoided emissions are zero, so changing price contributes no modeled cash benefit. The yearly operating change leaves modeled NPV negative over the selected period and real discount rate. |
| Break-even price not defined | A required evaluation was undefined, or the bounded search did not complete. No estimate is invented. Available evidence remains in the export. |

The result updates with valid edits, saved-case loads and shared links. An invalid draft keeps the previous valid results with the app's existing notice and disables sensitivity export. There are no additional form inputs, saved fields, URL parameters or storage migrations. The disclosure's existing keyboard behavior and tab-local open state are preserved.

**Export sensitivity CSV** includes the status, reason, supported range, method, probe count, and price/annual-benefit/NPV evidence for the current input, both endpoints and any completed bracket or undefined evaluation. The already-covered case uses a separate `Zero-price evidence (already nonnegative)` label: its NPV may be positive rather than exactly zero. All nine original inputs and the existing sampled trials' full annual ledgers remain. Bracket points have summary evidence rather than extra sampled-trial ledgers. Every result is rebuilt from validated inputs when exporting; edited report outputs are ignored. Numeric cells retain JavaScript's round-trip representation and `null` is exported as `Not defined`.

## Arithmetic and independent examples

Let `A` be modeled annual avoided tonnes, `S` signed annual operating change excluding carbon charges, `I` upfront investment and `D = sum((1 + r)^(-t), t = 1..N)` for the selected period and real rate. In real arithmetic:

```text
NPV(p) = (S + A × p) × D − I
p* = (I / D − S) / A, when A > 0
```

This equation explains the boundary. The implementation evaluates the existing business engine instead of substituting this direct formula, so its signs and numerical limitations agree with the rest of the app. It does not extrapolate a price outside 0–200 or represent a negative calculated root as a required positive price.

- **An exact simple case:** avoid 5 tonnes/year, save $0/year, invest $100, choose two years at 0%. `D = 2`, so NPV is `10p − 100`; the boundary is $10/t. The numerical evidence reports a negative NPV immediately below 10 and zero at 10.
- **Discounted case:** avoid 2 tonnes/year, save $10/year, invest $100, choose two years at 100%. `D = 1/2 + 1/4 = 3/4`, so NPV is `1.5p − 92.5`; the real-arithmetic root is `185/3`, approximately $61.6667/t. NPV is −$92.5 at zero and $207.5 at 200. The UI shows about $61.67/t.
- **Outside the range:** change only the preceding investment to $1,000. NPV at 200 is −$692.5, so no supported price covers the investment.
- **Price has no effect:** with zero avoided tonnes, $10 annual savings, $100 investment and two years at 0%, NPV stays −$80 at every price.
- **Already covered:** the standard app defaults have $12,000 annual savings and a $50,000 investment over five years at 0%. Savings alone leave a $10,000 NPV at zero carbon price.

These are deliberately hypothetical arithmetic examples, not recommended inputs.

## API and numerical limits

`buildCarbonPriceBreakEven(input = {})` in `dist/break-even.js` normalizes through `calculateBusiness`. Missing fields use the existing defaults; invalid values throw. It returns independent snapshots with:

- `input`, `range: {min: 0, max: 200}`, `status`, and a machine-readable `reason`;
- `current`, `lowerEndpoint` and `upperEndpoint` evidence, each with `carbonPrice`, `annualBenefit` and `netPresentValue`;
- `below` and `threshold` evidence for a completed adjacent sign-change bracket; `threshold` is the zero-price point for `already_nonnegative` and otherwise absent unless a threshold was found;
- `undefinedPoint` when a required evaluation is undefined, and `searchProbes` (at most 63 interior evaluations).

Statuses are `already_nonnegative`, `threshold`, `not_reached`, `no_response` and `undefined`. Zero-price nonnegative NPV takes precedence. Undefined lower/upper endpoints prevent searching; an undefined current-price result is retained separately and does not veto other defined trials. Any undefined interior probe stops the search without assigning it a sign or publishing an incomplete bracket.

The search bisects ordered nonnegative binary64 price encodings, rather than rounded decimal midpoints. Each completed bracket contains adjacent representable prices: `below` has strictly negative modeled NPV and `threshold` has nonnegative modeled NPV. No epsilon changes an NPV's sign, and a small positive price is never formatted as zero. The algorithm is bounded even for subnormal prices or a boundary immediately below 200.

The real-arithmetic model is nondecreasing in price, but floating-point rounding and the existing compensated calculations limit interpretation. An adjacent numerical sign change is not a proof of a global minimum or an exact real-arithmetic root. In near-neutral cases, rounding of annual benefits can move the numerical boundary relative to the analytic root. For example, with savings and investment both $100, one avoided tonne, one year and a 1e-16% discount rate, the real-arithmetic price is around 1e-16; the existing engine's retained negative sign at zero changes near 7.1054e-15 when rounded annual benefits first increase. The CSV preserves that evidence instead of replacing the negative sign with zero. Zero modeled avoided emissions can also reflect underflow of an extremely small positive physical reduction. None of these values is evidence of practical measurement precision.

## Sources and reuse

The underlying present-value conventions remain those documented in [INVESTMENT.md](INVESTMENT.md), based on Joshua Kneifel and David Webb's [NIST Handbook 135e2025](https://nvlpubs.nist.gov/nistpubs/hb/2025/NIST.HB.135e2025.pdf), Figure 3-1 and section 3.3.1. The break-even equation above is derived directly from this project's stated constant-benefit model. The numerical representation and DataView operations follow [ECMA-262, sections 6.1.6.1 and 25.3](https://262.ecma-international.org/16.0/), inspected 3 December 2026. These references support the arithmetic and language behavior, not any scenario assumptions. No source code, charts, source datasets or rate tables are redistributed; explanations and examples are original to this project under its MIT license.
