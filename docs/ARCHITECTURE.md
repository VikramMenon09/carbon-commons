# Architecture and maintenance

Carbon Commons is a browser-local educational calculator. It has no account system, application backend, database server, or live emissions-data feed. The two domain models remain independent: a business investment does not use the household policy response equation.

## Follow one change through the application

1. `index.html` loads the app as an ES module. `app.js` reads the route and builds the selected lab from the current workspace.
2. `form.js` reads the native controls as a **draft**. It updates slider readouts immediately, associates invalid controls with the error message, and reports validity without saving anything.
3. An invalid draft leaves the last valid result visible with an explicit notice. Save, export, and share actions are disabled until the draft is valid.
4. A valid draft is checked by `business.js` or `model.js`, then committed through `workspace.js`. The app rerenders results from that valid input, not from partially edited text.
5. `format.js` controls display rounding, signs, units and the distinction between genuine zero and small nonzero values. It does not change model inputs or CSV precision.
6. CSV exporters recompute from validated inputs. Each file includes the release identifier from `version.js`, which must match `package.json`.
7. `comparison.js` validates and recomputes one lab's saved records independently of the working form. `comparison-view.js` escapes saved metadata and renders captioned, keyboard-scrollable tables. The controller holds the chosen reference and disclosure preferences per lab in memory; changing either does not write browser storage. Comparison CSVs also include `version.js` and recompute from inputs.
8. `business.js` passes its signed annual net cash effect and timing assumptions to the pure `investment.js` module. `investment-view.js` presents that ledger without recalculating it: three totals, discounted/undiscounted chart paths, and every annual row. A nonzero discounted value of either sign that underflows remains `null` through summaries, display and exports.
9. `sensitivity.js` reconstructs the current business inputs and calls the same engine at each fixed illustrative carbon price, adding the exact current price once. All other inputs stay fixed. `sensitivity-view.js` renders the trial summaries inside a disclosure. `break-even.js` also evaluates that unchanged engine within 0–200 USD/t CO2e, preserving negative/nonnegative bracketing evidence or an explicit reason no estimate is reported. Its export rebuilds all trials and break-even evidence from the report's input snapshot, includes every annual row, and is disabled with the other current-scenario actions while a draft is invalid. There are no new persisted inputs or changes to storage/link validation; see the [sensitivity contract](SENSITIVITY.md).
10. `scenario-file.js` validates bounded portable saved-case JSON without trusting saved results or supplying missing fields. `workspace.js` previews and atomically adds valid nonduplicate cases using fresh storage, while keeping both working inputs intact. `scenario-file-view.js` displays complete assumptions, units and capacity; `app.js` owns file decoding, stale-read cancellation and explicit confirmation. See the [file contract](SCENARIO_FILES.md). The existing storage schema/key, models and share links are unchanged.
11. `policy-sensitivity.js` independently calls the existing household engine at each illustrative price, including the exact current value. Its other three inputs stay fixed, while the model's realized response and taxable emissions can change with price. `policy-sensitivity-view.js` renders aggregate outcomes and all five net transfers inside one disclosure. The controller disables its separate CSV action during an invalid draft. Export rebuilds the trials from normalized inputs and retains synthetic source households, summary metrics, budget totals and every household ledger. See the [policy price contract](POLICY_SENSITIVITY.md).
12. `scenario-report.js` recomputes one business or policy case from its inputs and returns deterministic, self-contained HTML. Exact tables retain every numerical result and ledger row; fixed text supplies units, provenance and interpretation limits. Inline styles and system fonts support offline reading and printing without scripts or automatic network access. The controller exports only `current.input` and disables the report action during invalid drafts. A download does not write browser storage. See the [report contract](SCENARIO_REPORTS.md).

13. Version 1.11 adds the pure `investmentRecovery(result)` helper in `recovery.js`. It consumes a trusted business result and reads existing cumulative ledger balances without changing the model or return shape. The investment renderer uses it inside the existing disclosure. Business CSV and HTML exporters first recompute validated inputs, then include its two six-field records. No input, persistence, share-link or policy schema changes. See [recovery semantics and numerical limits](RECOVERY.md).

14. `investment-matrix.js` combines the business price grid with annual real rates and calls `calculateBusiness` for every pair. `investment-matrix-view.js` renders the resulting table and compares the two endpoint rates at the selected price. The dedicated CSV exporter regenerates all rows from the input snapshot. The matrix has no persisted state or link fields. See the [investment matrix guide](INVESTMENT_MATRIX.md).

15. `rebate-targeting.js` uses the policy model’s total dividends to compare four narrower eligibility rules with the universal case. Both use `netTransfer` in `model.js` for near-zero balances. The controller stores only the selected group count in tab memory. Changing it updates the live summary and table in place, preserving focus and the original scenario. The [comparison CSV](REBATE_TARGETING.md) rebuilds all five plans from the four inputs.

```mermaid
flowchart LR
    Inputs[Native inputs] --> Draft[Draft validation and readouts]
    Draft -->|valid| Models[Pure numerical models]
    Models --> Results[Formatted results]
    Draft -->|valid| Workspace[Working scenarios]
    Workspace --> Storage[Validated browser storage]
    Workspace --> Share[Scenario URL]
    Models --> CSV[Versioned CSV]
```

## State and ownership

`state.js` validates the complete version-1 storage shape and shared-link inputs. It returns valid records that can be recovered, a warning, and `requiresRecovery` if anything was unreadable, dropped, repaired, or unrecognized. Reading never writes a repaired payload back.

Version 1.3 adds two business inputs while retaining storage schema 1 and its key. Complete valid legacy seven-input records and links gain a five-year period and 0% discount rate in memory when **both** new fields are absent. This known compatibility upgrade needs no recovery warning. A partial upgrade, invalid input or unknown stored metadata keeps the existing recovery behavior. Public validation and newly created links require all nine fields. Reading legacy data alone never writes it; a later deliberate valid edit follows normal workspace persistence.

Version 1.10 broadens only the lower bound of the existing `annualSavings` field to −1 trillion. Positive values still mean savings; negative values mean added annual operating costs excluding carbon charges. The validator remains the authority for working inputs, storage, links and portable files. No field or schema is added, and valid older positive cases retain their calculations. Older app versions may reject negative cases. Reload or update every open tab before using negative cases or replacing browser data: a 1.9 tab can omit new negative-input cases from its recovered session, and its explicit **Replace browser data** action can discard them from shared storage. Reading alone never writes that recovered session back. The underlying `annualBenefit` and `presentValueBenefits` result keys remain for compatibility even when their values are negative.

`workspace.js` owns persistence decisions. The visible working scenario can remain stable while another tab updates browser storage. Before an ordinary write, it reads the latest valid stored snapshot and applies only the relevant lab or saved-card operation. Thus changing business revenue does not overwrite a newer policy scenario, and saving/removing a card does not blindly replace another tab's card list.

Unreadable data and failed writes stop automatic persistence. Further edits and saved cards remain in memory; the previous stored value is preserved. The recovery button explicitly replaces browser data with the valid current session, including any newer changes from another tab. Export or copy anything important before using it. A successful recovery clears the warning; a failed recovery keeps the session and a storage warning and returns focus to the recovery button. Another tab repairing storage does not automatically resume saving in a paused tab: its local work is retained until explicit recovery or reload.

This is browser storage, not a transactional collaboration system. Very close simultaneous writes can still use last-writer-wins behavior, especially for the same field. There is no cross-device sync. The app does not discard an active form in response to another tab's storage event.

## Presentation and navigation

The [interface guide](INTERFACE.md) describes the primary journey and progressively disclosed detail. `app.js` keeps disclosure choices in tab memory, separate from scenario storage. It captures those choices before replacing results or saved comparisons and restores them in the new markup. Invalid controls reveal every containing disclosure without moving typing focus. The results/assumptions shortcuts focus a named heading and scroll without changing the route.

- HTML interpolation of stored names and IDs is escaped. Numerical inputs are validated before rendering.
- All data tables expose named, focusable scroll regions. Mobile metric cards stack instead of shrinking critical result text; paired monetary inputs stack on narrow phones so their amounts remain readable.
- Invalid fields point to the explanatory error. The last valid results are explicitly marked until the draft is repaired.
- Imported slider values retain their original precision until changed. For an untouched `step="any"` range, draft reads, readouts and keyboard navigation use its finite, in-bounds exact import metadata: a browser's shortened native decimal must not replace it during a sibling edit. Native validity still governs whether the draft can be committed. The first arrow key moves in the requested direction to the next supported increment. Each slider also tracks its previous draft value so a native input change, including an accessibility value change, cannot reverse direction when snapped to the supported grid. The incoming value is captured before assigning a numeric step, which may sanitize the control immediately.
- Navigation cancels pending result announcements and clipboard fallback UI. A delayed clipboard failure cannot open a stale copy field on another route.
- A clipboard fallback has an accessible name; Escape closes it and returns focus to the copy action.
- Local font files retain the existing typography. `fonts/SOURCES.json` records the upstream URLs and hashes; the family-specific licenses travel with the files.

## Boundaries to preserve

Keep numerical models pure and free of DOM or storage access. Add new inputs to model validation, form controls, shared-link/state validation, exports, examples and tests together. Do not infer real country or company data from the hypothetical presets.

Calculate small deltas directly where subtraction of large near-equal totals would erase them. Do not use a fixed dollar floor to turn real gains/losses into zero. Use scale-aware tolerances for floating-point accounting identities, and keep exact zero/full-reduction endpoints explicit.

Do not convert invalid browser records into a silently persisted default session. Do not claim a successful save when storage rejected the write. A version change needs matching package and export metadata.

The local preview server is a development tool bound to loopback. It validates lexical and canonical paths so a public-directory symlink cannot expose a sibling private file. Public hosting serves only `dist/`; the development server is not an application backend.

## Verification

Run `npm test` and `npm run check` from the repository. Tests cover independently calculated model examples, numerical edge cases, CSV fidelity/version metadata, strict state validation, explicit storage recovery, multi-tab reconciliation and preview-server containment. The UI event tests use a small DOM port to exercise real handlers; they are not a layout or native-browser emulator.

For UI changes, also use the actual browser: edit an input to an invalid draft, move a slider, repair the input, save/load/remove a case, export CSV, copy a link, change labs, and navigate by keyboard. Check both 320px and 375px layouts, focusable horizontal tables, readable labels, and console errors. Verify remote and local deployment assets after release. These checks complement independent Claude review; neither model review nor passing unit tests replaces the browser pass.

For comparisons, save at least two cases, change the reference by keyboard, export with an invalid current draft, remove the reference, switch labs and reload. Check that only saved inputs appear in the CSV and that selecting a reference preserves focus and stored assumptions. See [comparison behavior and API](COMPARISONS.md).

For carbon-price sensitivity, check an exact off-grid current price, all six fixed prices, and the current-price marker. Open the disclosure, edit an assumption, then navigate between labs: its open state should persist without a storage write from the disclosure. An invalid draft keeps the last valid table and disables its export; a repaired draft produces a new complete CSV. Verify an interior break-even estimate, an investment covered at zero, no recovery by 200, zero modeled avoided emissions and undefined arithmetic; check that CSV evidence matches the valid inputs. Verify the zero-benefit and unrepresentable-PV cases, the keyboard-scrollable table at 320px/375px, and the standalone scenario and saved-comparison exports as well.

For scenario files, export cases from both labs and import them into a fresh browser. Confirm that preview/cancel does not write, every assumption is visible, confirmation retains drafts and existing cases, repeats are skipped, and insufficient space adds nothing. Exercise concurrent storage updates and recovery failures, invalid UTF-8/JSON/fields and the byte limit. Selecting a new file or changing routes must cancel a stale read. Check case-disclosure and confirmation focus after capacity refresh, exact downloaded inputs, and the 320px/375px layouts.

For [rebate coverage](REBATE_COVERAGE.md), open the policy disclosure, choose the middle group’s 87.5% share by keyboard and verify its net transfer is zero. Confirm the other inputs and saved copies are unchanged. Moving the slider down should produce 85%. Check zero price, thresholds over 100%, precision limits, invalid drafts, a shared fractional input, a damaged store and the dedicated CSV. Check that each control remains visible beside its household group at 320px.

For policy price comparisons, check the exact current marker in both tables, zero price, no response, the 40% response boundary and all/no rebates. An illustrative response of 40% gives average charges of USD 960 at price 100 and USD 640 at price 200, with other inputs at defaults: do not assume rising price always raises collections. Check disclosure retention, full CSV downloads, unchanged saved/shared inputs and narrow-screen keyboard scrolling. The policy form uses native ranges; controller tests also inject invalid drafts to verify the export guard, separately from normal browser slider interactions.

For reports, download from each lab, open the actual file offline and compare its complete exact-value tables with the valid inputs and independently worked results. Verify the invalid-draft guard, repair, loaded scenarios and route changes. Check no storage write from export, no automatic network requests, keyboard table access, 320px/375px reading and actual A4/Letter print PDFs. Long ledgers, large numbers, tiny values and undefined ratios must remain distinguishable and legible.
