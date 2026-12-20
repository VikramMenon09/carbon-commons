# Compare saved scenarios

Carbon Commons compares hypothetical cases within the business lab or within the policy lab. It does not compare the two models with each other, rank investments, or infer causal effects. All dollar amounts remain illustrative USD without a calendar-year calibration.

## Use the comparison

1. Set the assumptions and select **Save scenario**.
2. Change an assumption and save a second case. The comparison appears below the saved cards. Each lab holds at most three cases.
3. Choose a **Reference scenario**. The outcome and assumption tables show each case's value and its difference from that reference. The reference's own column is marked explicitly.
4. Select **Export comparison CSV** to download all compared inputs, the displayed outcome metrics, differences, units, reference identity, and app version.

The comparison uses saved cases only. An unsaved or invalid current form does not change it. The ordinary **Export CSV** button still exports the current valid single scenario. Saved comparisons remain exportable while browser saving is paused; these cases can be kept in memory for the session without replacing damaged stored data.

Use **Back up or import saved cases** to move those saved assumptions between browsers in a [scenario JSON file](SCENARIO_FILES.md). It exports both labs' saved cases and reviews imports before adding copies; a comparison CSV is a report and cannot be imported. Comparison reference choices remain local view preferences and are not part of the file.

Choosing a reference does not change or save assumptions. The choice stays in this tab while switching labs. Reloading selects the first saved case again. Removing the reference selects the first remaining case; with fewer than two cases the tables disappear until another case is saved. Both tables can be reached with the keyboard and scrolled horizontally on a narrow screen. The assumption table starts collapsed and opens with **Compare every assumption**. Its open/closed choice stays in this tab through edits, reference changes and lab switches.

## Read the differences

For each numerical row:

```text
change = case value − reference value
```

Positive and negative signs indicate direction, not whether a case is preferable. If several assumptions differ, the outcome difference combines those changes; it does not isolate any one input's effect. The calculation recomputes both cases from their complete inputs using the existing [model equations and limits](METHODOLOGY.md).

Percentage rows use **percentage points**, not relative percentage growth. A rebate share changing from 75% to 100% differs by 25 percentage points. Units on all other differences match the row's value unit. The interface rounds most values for readability. The rebate share keeps its full precision so you can distinguish an imported value from an exact [rebate threshold](REBATE_COVERAGE.md). The CSV preserves JavaScript's round-trip number representation. A genuinely small nonzero difference is not intentionally normalized to zero; floating-point precision still limits calculations.

“Not defined” is retained when a model ratio is undefined or cannot be represented as a finite number. A difference is also not defined if either input value is not defined or their subtraction overflows. It is never replaced by zero. For example, zero or negative annual net cash effect gives no finite simple payback; zero revenue gives no operating cash margin.

Since 1.3.0, business comparisons include each case's analysis period, real discount rate, present value of year-end net cash flows, net present value and undiscounted net cash flow. A nonzero discounted amount of either sign below the numerical range remains not defined, including its dependent totals and differences. Interpret investment results over compatible periods and rates: changing either changes the question. The comparison CSV includes these summaries and all assumptions; use the single-case CSV for the full annual ledger. See [timing conventions and examples](INVESTMENT.md).

### Independently worked business example

Keep the default annual revenue of 1,000,000, operating costs of 800,000, emissions of 250 tonnes CO2e, carbon price of 50 per tonne, emissions reduction of 30%, and upfront investment of 50,000. Save one case with annual operating savings of 12,000 and another with 18,000.

Both avoid 75 tonnes and 3,750 of carbon charges each year. Annual cash benefits are therefore 15,750 and 21,750: the second case differs by +6,000. Simple paybacks are 50,000 / 15,750 and 50,000 / 21,750 years. Choosing the second case as reference changes the first case's benefit difference to −6,000; no inputs change.

Version 1.10 also compares signed operating changes. With all other defaults fixed, a case with `annualSavings = -5000` has annual net cash effect −1250, NPV −56250 and undefined simple payback. The original +12000 case has NPV 28750; its NPV difference from the added-cost reference is +85000. Neither case is ranked as a recommended investment.

### Independently worked policy example

Keep the default carbon price of 50, response of 10%, and household size of 2.5. Average post-response emissions are 15.2 tonnes, so the average charge is 760. Raising only the rebate share from 75% to 100% changes the equal household dividend from 570 to 760 (+190), and retained funds from 190 to zero (−190). Each group's net transfer increases by 190. Emissions and charges are unchanged because the model's assumed emissions response depends on price, not the rebate share.

## CSV and JavaScript contract

`dist/comparison.js` exports:

```js
buildComparison(mode, records, referenceId)
comparisonToCSV(mode, records, referenceId)
```

Each record has `id`, `name`, `mode` and complete `input` fields, as in saved browser records. Accept one to three records of one mode (`business` or `policy`), with distinct nonblank IDs and nonblank names of at most 80 JavaScript code units. Missing inputs, invalid model values, mixed modes, duplicate IDs, or an unknown explicit reference throw. An omitted reference uses the first record. The browser offers the comparison when at least two records exist.

The result has ordered `cases` containing copied validated inputs, `referenceId`, a zero-based `referenceIndex`, and `rows`. Rows provide a stable `key`, `label`, `kind` (`input` or `output`), `format`, `unit`, `deltaUnit`, `values`, and `deltas`. Number arrays follow case order and contain finite numbers or `null`. Inputs are never mutated; caller-supplied result fields are ignored. The business matrix contains all nine assumptions and all fifteen single-scenario summary metrics (the annual ledger is in the single-case CSV only). The policy matrix contains all four assumptions, eight aggregate results, and the five household net transfers. It is not a second export of every household field; complete inputs and the app version identify the model needed to reproduce them.

The CSV exporter takes saved records and recomputes the matrix instead of trusting editable result rows. Metadata records the reference as a stable case ordinal and maps each ordinal to its ID and name. Structural headers use `Case 1`, `Case 2`, and `Case 3`; saved names never become formulas or structural field names. Metadata text has a literal `Name: ` or `ID: ` prefix, and CSV quoting escapes commas, double quotes and embedded newlines. Parsers recovering names or IDs should remove exactly that documented prefix, not trim arbitrary content. Browser downloads use UTF-8; isolated, invalid UTF-16 surrogate code units in hand-edited names or IDs become replacement characters during encoding. Ordinary Unicode text is preserved. Numeric cells retain full calculation precision and use `Not defined` for null values. Line endings are CRLF, including after the last row.

This explicit text-prefix policy is the project's mitigation for formula-like saved metadata. It does not promise safe behavior after arbitrary edits or transformations in every spreadsheet program. The [OWASP CSV injection guidance](https://community.owasp.org/attacks/CSV_Injection) explains the risk of untrusted formula-leading text and the limitations of escaping alone. The captioned tables with row and column scopes follow the [W3C WAI two-header table guidance](https://www.w3.org/WAI/tutorials/tables/two-headers/). Both sources were checked on 28 November 2026; neither supplies numerical scenario assumptions or validates the economics.
