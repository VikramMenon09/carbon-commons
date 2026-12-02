# Verification record

## 1.5.0 carbon-price sensitivity — 1 December 2026

A worker implemented the pure sensitivity calculation and CSV export, then independently reviewed the lead's controller, interface and documentation integration. The six illustrative prices plus the exact current price reuse the existing business and investment engines. Eleven model, state, formatting and entry-point files remain byte-identical to 1.4.0; saved and shared assumptions retain their existing schema.

Executed checks: all 163 Node tests and syntax checks pass. An independent 1,200-digit Python Decimal oracle checks 50 scenarios, 329 price trials, 4,034 annual rows, 29,139 model quantities and 29,589 numeric CSV cells. It accounts for the existing binary64 annual-benefit boundary before independently computing discounted values. Chrome checks cover default and off-grid prices, invalid-draft recovery, saved cases, sharing, all three business exports, policy navigation, disclosure state, keyboard scrolling, 30-year ledgers, true zero, tiny negative and unrepresentable results. Desktop, 375px and 320px layouts are checked for page overflow and pinned price labels.

Actual Claude Opus 5.5 statically reviewed 31 full files, all 13 initially changed files, five screenshots and the verification evidence, with tools disabled. It found a CSS specificity defect that left the pinned current-price cell unshaded. The lead reproduced the conflicting computed backgrounds, corrected the selector, and added browser assertions for the highlighted opaque cell before and after horizontal scrolling. Explanatory notes now use 16px, narrow-screen instructions are explicit, and export documentation includes comparison and sensitivity. The final changes and updated screenshots are supplied for a bounded follow-up review; its returned verdict and scope are retained in the release receipt.

Claude did not execute tests or operate a browser. The browser pass uses Chrome and keyboard checks, not a complete screen-reader, Safari or Firefox matrix. Prices are hypothetical inputs, not observed data or forecasts. Exact-head CI and deployed assets are verified separately at publication.

## 1.4.0 simpler interface — 30 November 2026

This presentation and interaction release keeps the eight numerical, input, state and export modules byte-identical to verified 1.3.0. A design manager and a separate interface worker researched the current Anthropic homepage/research layout, implemented a warmer editorial presentation, and shortened the path from assumptions to results. Carbon Commons retains its own assets, local licensed fonts and identity.

Executed checks: all 137 tests and syntax checks pass. The lead independently exercised Chrome at 320px, 375px and 1280px, including the focus shortcuts, native disclosures, invalid hidden controls, view-state retention, timing-specific saved cards, comparison references, both CSVs, copied links, separate policy inputs, legacy links, 30-year and unrepresentable results, and damaged browser storage. No page-wide overflow or browser errors occurred. The first action at 375px moved from about 4,200px down the page to 1,800px; the View results shortcut provides direct access. Screenshots were inspected separately from numerical tests.

Actual Claude reviewed the initial changes and four screenshots, finding hidden policy scope and undersized explanatory notes. The scope note is now always visible and explanatory prose is 16px. Phone action widths and tiny-number wrapping were also refined. The final changes and screenshots are supplied for follow-up review; its returned scope, findings and verdict are retained in the release receipt. Static and screenshot review do not execute tests or establish native screen-reader behavior. This pass covers Chrome, with keyboard checks, rather than a complete assistive-technology or Safari/Firefox matrix. Exact-head CI and deployed assets are verified separately at publication.

## 1.3.0 investment timing — 30 November 2026

Two implementation workers handled the numerical model and legacy state compatibility separately. The lead integrated their changes, the timeline presentation, comparison/export extensions and documentation.

Actual Claude Opus 5.5 reviewed 26 supplied implementation, test and documentation files statically with tools disabled. It identified a stale comparison API count, rounded discount-rate labels and unclear fractional-year validation guidance. Those were corrected; the two code fixes have new regressions and the documentation count matches the existing 24-row tests. The lead also made large summary totals compact on phones and suppressed overlapping zero-axis labels. These final edits are included in a bounded follow-up review. Claude did not execute tests or inspect a browser.

Executed locally: all 131 tests and syntax checks pass. An independent Python Decimal calculation at 400-digit precision checked 336 scenarios against the JavaScript cash-flow model, including tiny rates and near-neutral signs. Actual Chrome checks covered the two-year worked example, whole-year keyboard stepping, fractional-rate labels/announcements, invalid drafts, all annual CSV rows, saved comparisons, reload, sharing and legacy storage/link compatibility. At 320px, 375px and 1280px the page has no horizontal overflow; the ledger scrolls by keyboard on phones and its disclosure responds to Enter. Tiny negative NPV, null discounted underflow and maximum 30-year values were exercised. Screenshots were inspected; large summary totals remain readable, while the ledger shows non-compact amounts and the CSV retains calculation precision.

This is a Chrome pass, not certification across screen readers, Safari or Firefox. Native reference-menu choices were exercised with browser automation; focus and keyboard navigation were checked separately. Exact-head CI and the public deployment are checked at publication and recorded in the release verification receipt outside the source tree.

## Saved comparisons, version 1.2.0

Checked on 28 November 2026. This release adds saved-case comparison tables, reference differences and comparison CSVs. The numerical business and policy models and version-1 storage schema are unchanged. A worker implemented and verified the pure comparison module and its fourteen focused tests; the lead integrated the interface and exercised the running application.

The actual Claude Code CLI (`claude-opus-5-5`, tools disabled, no session persistence) statically reviewed 27 source/test/documentation files, including every initially changed file and model, state, workspace, formatting, server and CI context. It did not run checks or browse sources. It identified a recovery regression: a stored name consisting of 80 spaces followed by a letter became blank when truncated, then failed the comparison's stricter validation. A controller test reproduced the exception. Checking blankness after truncation now repairs that name to `Saved scenario` while retaining the original stored payload and recovery warning. State and controller regressions cover the repair. Wording now correctly describes the policy matrix as the main outcomes; it is not every field of the underlying model.

Executed verification:

- **99 Node tests passed**, plus `npm run check` and Git whitespace checks. The 22 additional tests cover independent comparison arithmetic, reference changes, finite/null/extreme differences, full-precision CSVs and untrusted metadata, escaped accessible table markup, invalid-draft isolation, focus preservation, and repaired names. Existing single-scenario exports assert the shared release version instead of hard-coding the prior release.
- Real Chrome 158 journeys through `npm start`: save two/three cases, change reference, remove the reference, restore focus, load a case, export single and comparison CSVs, share and reopen a link, switch labs, and reload saved comparisons. Invalid current drafts leave saved comparisons exportable. Recovery-paused sessions compare and export without replacing damaged browser data.
- Both labs at **320px and 375px**: no page overflow, keyboard-scrollable comparison tables, usable reference and export controls. The policy lab was also checked at 1280px. Browser downloads were independently parsed with Python's CSV reader and the worked monetary examples checked using decimal arithmetic. No application console or page errors occurred in the completed journeys.
- Keyboard Tab/Shift+Tab navigation and reference focus restoration were verified. Installed Chrome's native select menu did not commit simulated arrow-key choices even in an isolated plain select, in headed and headless runs. Selection was therefore verified with Playwright's `selectOption` API, separately from keyboard focus. This is a concrete verification limit, not a certified full screen-reader or native menu workflow. The original desktop browser-control runtime was unavailable; testing used an isolated installed Chrome session.

The [comparison guide](COMPARISONS.md) records scope, examples, source links checked by the lead, CSV text-prefix handling, Unicode encoding and arithmetic limits. Source hashes and actual review responses are retained with the local release evidence. CI and deployment must be verified at the published revision separately from these local results.

## Earlier reliability pass, version 1.1.0

Checked on 22 November 2026 for the 1.1.0 reliability pass. The starting revision had 43 passing tests. This pass added regression coverage for reproduced numerical, persistence, interface and preview-server defects; 77 tests now pass locally.

## Independent Claude cross-check

The actual Claude Code CLI was used with tools disabled and no session persistence. Response metadata identified `claude-opus-5-5`. Exact source snapshots were supplied through standard input and recorded with hashes. Claude performed static review; it did not execute tests, drive a browser, validate external research or inspect font binaries.

The core review covered both numerical models, state validation, the shared version constant, the preview server and their tests. Its first pass identified unrecognized persisted fields being dropped without a recovery warning. That was fixed at every storage level and retested. The final core review found no remaining material reproducible defect in that scope. The reviewer also confirmed the directly calculated small emissions/charge deltas, bounded zero/full-reduction endpoints and versioned CSV rows. The font MIME additions to the server were reviewed in the later application pass.

The application review covered the controller, draft handling, formatting, workspace persistence, styles, HTML entry point, font CSS/source manifest, preview/syntax scripts, related tests, package configuration, README, architecture and methodology. It identified three concrete defects:

- Policy and saved-card text could still label a small nonzero reduction as zero. The results, details, comparison cards and announcement now preserve its meaning; a policy price of `0.000001` is covered by a regression.
- Failed recovery could replace the focused recovery button and leave focus on the document. The new button receives focus after failure; the test exercises the replacement.
- An off-step imported range could move in the wrong direction on its first arrow key. The real browser reproduced `50.1` becoming `50` after Right. The handler now moves to the next grid point in the requested direction, with unit and controller regressions.

The application follow-up review accepted the repaired scope with no material reproducible defects. It also flagged a possible native accessibility-input path around the keyboard repair. The lead reproduced that path through the browser accessibility API: an imported value of `50.1` changed to `52.1` was snapped backward to `50`. A general snapping repair now captures the incoming value before native step sanitization and tracks each slider’s prior draft value. New unit and controller regressions cover this path. A bounded follow-up review accepted this repair with no material reproducible defect. The lead verified the repaired native accessibility-API paths in the browser: `50.1` changed to `52.1` now becomes `55`, and `54.9` changed to `52.9` becomes `50`. This checks the value-change path, not a complete screen-reader workflow.

A further browser reproduction found that the old grid-membership tolerance labeled a price of `1e-8` as on-step. Native range sanitization silently made its control zero; editing an unrelated rebate then erased the imported price. Exact membership in the rounded supported grid now selects `step="any"` for every off-grid import, while ordinary decimal grid values such as household size `2.4` keep their normal step. Unit and rendered-markup regressions cover the distinction. A bounded static review accepted the membership repair with no material reproducible defect. The browser retest confirmed that price `1e-8` remains the native value with `step="any"` after editing the unrelated rebate. The review also noted that the stepping tolerance could skip the nearest grid point for near-grid imports; it was removed, with regressions for `50.000000001`, `49.999999999` and household `2.4000000000000004`. The final bounded static recheck accepted the stepping and narrow-phone field layout changes with no material reproducible defect.

The review also noted deliberate limits: recovery replaces the latest browser data rather than merging a paused session, including another tab’s changes. The notice and architecture document this explicitly. The local preview server is not hardened against a different local process changing symlinks between its containment check and read. Neither static review nor the DOM test port establishes native browser or assistive-technology behavior.

## Executed checks

- `npm test`: 77 tests passed, including independently calculated model examples, tiny numerical deltas, export fidelity/version metadata, strict saved-state validation, preservation of damaged storage, explicit recovery, fresh-read multi-tab writes, controller events and preview-server containment.
- Scratch-copy fault injection: three deliberate regressions (subtracting near-equal charges, trusting modified CSV result data, and bypassing the recovery write guard) each failed relevant assertions. Production source was untouched by this check.
- `npm run check`: all JavaScript modules in `dist/` and `scripts/` pass syntax checking.
- Real-browser success paths: both labs, save/load/remove, duplicate detection, the three-card limit, restored focus, CSV download contents and revision, share-link round-trip, existing saved cards and cross-tab preservation of the other lab’s inputs.
- Real-browser invalid-draft path: clear revenue, move price to 200, then repair revenue. Readout and accessible value follow the draft, results are marked as the last valid scenario and actions are disabled until valid; correction displays the expected annual benefit of $27K.
- Real-browser edge paths: imported price `50.1` followed by Right gives `55`; `46` followed by Left gives `45`; Home and End give 0 and 200. Tiny policy output displays `1.0e-7%`, less than 0.01 tonnes, a nonzero spoken reduction and correctly signed relative bars. Its downloaded CSV preserves the tiny input, percentage and transfers with revision `1.1.0`.
- Responsive checks at 320px and 375px: no page overflow; critical labels and actions are at least 14px; metric cards stack. The policy table scrolls by keyboard, and the narrow-screen chart legend has clear separation. Paired business fields now stack at 420px and below after a 320px browser check exposed clipping of the default revenue amount. The final browser retest at both 320px and 375px confirmed that default and maximum 13-digit amounts are fully readable without page overflow. A short pointer drag from an imported price produced the correct value without a persistent jump.
- Local font requests: all six WOFF2 files and both license files returned the expected bytes and MIME types with no console errors or warnings. Fonts use bundled files rather than remote Google Fonts requests.

The lead separately verifies the final deployment and GitHub Actions run. Those results must be checked at their actual published revision; local checks do not establish remote deployment success.

## Interpretation limits

The examples are synthetic. Simple payback omits discounting and asset life; operating cash surplus is not accounting net income. Household transfers omit wider welfare effects. See [methodology](METHODOLOGY.md).

Browser storage is not transactional or synchronized across devices. Closely simultaneous writes to the same scenario can still use last-writer-wins behavior. Native screen-reader announcements, iOS clipboard selection and a complete Firefox/Safari matrix have not been certified by this pass. The DOM port tests application event logic, not browser layout or native control behavior.

GitHub badges are verified from the account’s actual achievement details, separately from code tests and activity counts. A merged pull request or a local test cannot itself establish that GitHub awarded a badge.
