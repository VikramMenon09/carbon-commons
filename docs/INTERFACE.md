# A simpler lab interface

Carbon Commons 1.4 keeps the verified models and all existing inputs while giving the first visit a shorter path from assumptions to results.

## Start with the decision

Choose **Business lab** or **Policy lab**, then try one of the clearly labeled hypothetical examples. In the business lab, the main controls are upfront investment, signed yearly operating change, baseline emissions, assumed reduction and carbon price. **Period and discount rate** exposes the timing inputs; its closed summary still shows the chosen years and real rate. **Business context** holds revenue and operating costs, which affect the operating cash surplus and margins but not the investment's incremental benefit.

In the policy lab, price and the share returned to households stay in the main form. **Response and household size** holds the additional assumptions and summarizes their current values. The policy calculation remains separate from the business model.

Open **What rebate covers each group’s charge?** in the policy results to [try a rebate threshold](REBATE_COVERAGE.md). Use Tab and Enter to apply an exact share to the working scenario. The result keeps focus on that share, even when it falls between slider steps. The same controls appear beside their income groups in the narrow layout. Opening the detail or exporting its CSV leaves the working scenario unchanged. An invalid draft disables the buttons until repaired.

**View results** moves focus to the result heading. **Edit assumptions** returns to the form heading. These shortcuts do not alter the inputs or route, and they remain available when a draft is invalid. The result notice then makes clear that the numbers still describe the last valid scenario.

Open **What if fewer households received the rebate?** to [compare the same budget across eligibility rules](REBATE_TARGETING.md). With the selector focused, choose one to four groups starting at the lowest income. The payment summary and table update without changing the scenario or moving focus. On narrow screens each household’s universal net, targeted net and change stay together with visible labels. **Export rebate comparison CSV** includes all four alternatives and the universal reference.

## Results first, evidence on demand

The single Save scenario / Export CSV / Export report / Copy scenario link toolbar sits above the report. It stays close to the result heading regardless of the number of years. It is not a sticky overlay and does not cover fields or keyboard focus.

The **Yearly operating change** field states its sign convention beside the control: net savings (+) or added costs (−), excluding carbon charges. Its negative values flow through the same saved-case, share, comparison and export actions. An out-of-range value remains an invalid draft; last valid results stay visible and current-case save, share and export actions remain disabled.

The business result leads with NPV and its period/rate. Annual net cash effect, emissions avoided and simple payback remain visible below it. **Review cash flow by year** opens the other investment totals, chart and complete year-zero-through-final-year ledger. **Annual business details** opens the operating comparison. **Explore carbon prices**, added in version 1.5, holds the other assumptions fixed and marks the current price among the illustrative trials. Version 1.7 adds a [break-even summary](BREAK_EVEN.md) within that disclosure, with an approximate price or a clear explanation of why none is reported. Its separate CSV includes the full numerical evidence and every sampled trial's annual ledger; see the [price sensitivity guide](SENSITIVITY.md). The policy table and complete saved-comparison assumptions use similar named disclosures. These evidence sections start closed; the saved comparison's outcome table remains immediately available.

Opening detail changes only the view. Every row remains part of the model result and the same full-precision CSV. Large totals use compact display labels where needed; exports retain calculation precision. The hypothetical-input label, model limits, undefined-NPV explanation, invalid-draft notice and storage-recovery notice remain visible without opening an evidence section.

Version 1.8 adds **Explore carbon prices** to the policy lab. Its first table compares annual average emissions, charges, equal rebates and retained funds; its second compares each synthetic group's net transfer. Both mark the exact current price, retain sticky price labels and expose named keyboard-scrollable regions. The separate **Export policy sensitivity CSV** includes every input, source household, budget total and household row. The response assumption stays fixed, but its modeled effect can change with price, so the tax base and rebate can fall as price rises. The panel starts closed and states the limits of the synthetic calculation; see the [policy price guide](POLICY_SENSITIVITY.md).

Disclosure choices stay in this tab while editing, loading, resetting, switching labs or choosing another saved reference. Reloading begins with the simple view again. These choices do not write browser scenario storage. If validation finds an invalid control inside a closed group, every containing disclosure opens without moving the user's typing focus.

**Export report** downloads the current valid case as a readable HTML document. It opens offline with its assumptions, model version, units, interpretation limits and complete results. Use the browser's Print command to print or save a PDF. Exact table values preserve calculation precision; undefined values are labeled explicitly. The action is disabled with the other current-scenario exports while a draft is invalid. Exporting a report does not save a case or change the form. See the [report guide](SCENARIO_REPORTS.md).

Saved business cards include their NPV, years and real rate as well as annual net cash effect and simple payback. Cases that differ only in timing are therefore distinguishable before opening the full comparison.

In the business lab, **Compare prices and discount rates** shows year-zero NPV for each pair of assumptions. The selected cell has a border and a visible **Current** label. The scroll region accepts keyboard focus and keeps the rate labels in view. Try 7.25% and a carbon price of $65 to add both a row and a column. **Export matrix CSV** saves this table separately. See [reading the matrix](INVESTMENT_MATRIX.md).

## Presentation and accessibility

The warm neutral canvas, dark text, editorial headings, fine rules and restrained controls are inspired by the [Anthropic homepage](https://www.anthropic.com/) and [research page](https://www.anthropic.com/research), inspected on 30 November 2026. Carbon Commons retains its own brand, existing licensed local fonts, copy and assets. No third-party page artwork, font files or brand marks were copied.

Native inputs, buttons and `details`/`summary` controls keep keyboard behavior. Tables retain captions, row/column headers and named, focusable horizontal scroll regions. Navigation keeps current-page semantics, a skip link, result announcements and focus restoration. Body copy and explanatory notes use at least 16px; controls, chart labels and table labels remain at least 14px. No new tracking, accounts, application backend or dependencies are introduced.

## Maintenance checks

When changing the interface, exercise both labs at 320px, 375px and a desktop width. Check the two focus shortcuts, invalid values in collapsed input groups, disclosure retention after live edits and reference changes, all save/load/remove actions, scenario/comparison/sensitivity CSVs and copied links. Check a 30-year ledger, large and tiny values, undefined PV, an exact off-grid current price, existing shared links and damaged browser storage. Confirm that the first action toolbar stays above the report and no page-wide horizontal overflow appears. The UI event tests cover state and handler behavior; real-browser checks are still needed for native controls, keyboard navigation and layout.
