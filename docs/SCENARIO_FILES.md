# Portable saved scenarios

Version 1.6.0 adds JSON files for moving saved cases between browsers or keeping an editable copy of their assumptions. Open **Back up or import saved cases** below the saved comparisons in either lab.

## Export and import

1. Save the cases you want to keep. **Export saved cases (JSON)** downloads all saved business and policy cases together. The button is unavailable when no cases are saved.
2. In another browser, choose that JSON file. Selection validates and previews it without changing saved cases or the current form. Expand each case to review every numerical assumption and unit.
3. Read the number of new and matching cases, available space, names, lab and file version. Choose **Add N saved cases** (with the displayed count) to confirm, or **Cancel import** to leave the library unchanged.

The file contains saved cases only. Unsaved form edits, an invalid draft, comparison references, open disclosures and computed outputs are not included. Existing CSV exports remain reports; they are not inputs to this importer. JSON files contain the saved names and numerical assumptions, so share them only when you intend those inputs to be visible. File processing stays in the browser.

Imports add copies with new local identifiers. They never replace an existing saved case or switch the working scenario. Both labs keep their current inputs, including an invalid visible draft. Load an imported saved card separately when you want to use it as the working scenario.

A case with the same lab and identical numerical inputs as an existing or earlier incoming case is skipped, even if its name differs. The existing case and name win. All supplied duplicates are counted. Each lab holds at most three cases. If the complete set of new cases cannot fit in either lab, **none** is added; remove unneeded cases and try again. The preview reports projected totals and current free slots. Space and duplicates are checked again at confirmation, so another tab cannot silently consume a slot based on an old preview.

Canceling an import does not modify storage. Selecting another file invalidates an earlier pending read. Changing labs, loading a saved case, choosing a preset or resetting the form clears the staged import. A late file-read completion cannot reopen it on another route. Capacity refreshes preserve open case details and keyboard focus within the preview.

## Browser storage and recovery

Confirming reads the newest valid browser snapshot, merges only the saved-case addition, and preserves the other tab's current scenario values in storage. Both working inputs in the importing tab stay unchanged. This follows the existing storage model: localStorage is not transactional collaboration, and very close simultaneous writes can still use last-writer-wins behavior.

If storage is already unreadable, becomes unreadable, or rejects the write, the complete imported batch remains available in the current session. The prior stored value is preserved and the app explicitly reports that the cases are session-only. **Export saved cases (JSON)** can keep those in-memory cases. The existing **Replace browser data with this session** recovery action remains a separate, deliberate choice; importing does not perform recovery automatically. A duplicate-only or over-capacity import writes nothing.

## File format

Files use UTF-8 JSON, at most **32,768 bytes (32 KiB)**. The browser checks the file size before reading and decodes UTF-8 with errors treated as failures. The parser then applies the byte limit to its text input. The filename and MIME type are picker hints, not validation evidence.

```json
{
  "format": "carbon-commons-scenarios",
  "schemaVersion": 1,
  "appVersion": "1.6.0",
  "scenarios": [
    {
      "mode": "business",
      "name": "Illustrative two-year investment",
      "input": {
        "revenue": 1000,
        "operatingCost": 100,
        "annualTonnes": 10,
        "carbonPrice": 60.25,
        "reductionPercent": 20,
        "investment": 100,
        "annualSavings": 10,
        "horizonYears": 2,
        "discountRate": 100
      }
    }
  ]
}
```

This example is invented. Its annual cash benefit is `10 + 10 × 20% × 60.25 = 130.5` constant USD. Two year-end benefits discounted at 100% have present value `130.5 / 2 + 130.5 / 4 = 97.875`; subtracting the upfront 100 gives NPV `-2.125`. Importing the example reproduces those inputs and current-model results without trusting a result stored in the file.

The schema accepts 1–6 cases, with at most three in each lab. Every envelope, record and input field must match the schema exactly. Business cases need all nine inputs shown above; policy cases need `carbonPrice`, `rebateShare`, `response` and `householdSize`. There are no legacy defaults in this new format. Browser-local IDs and supplied calculations are rejected on import; the exporter deliberately omits local IDs. Numerical ranges and units follow the current [model contract](METHODOLOGY.md) and [investment contract](INVESTMENT.md).

Version 1.10 accepts `annualSavings` from −1 trillion through +1 trillion. Its sign is retained in saved records, file imports/exports and share links: positive means savings and negative means added recurring costs excluding carbon charges. The storage key, nine input keys and schema versions remain unchanged. Existing valid positive-savings files retain their calculations; older app releases may reject new negative-input cases, so reload/update the app before opening them. The file version is descriptive metadata, not a request to run an old model.

Names must be nonblank, well-formed Unicode of at most 80 JavaScript UTF-16 code units. An emoji represented by a surrogate pair takes two units. Names and filenames are displayed as escaped text. Names are preserved without truncation or trimming. `appVersion` is bounded semantic-version metadata supplied by the file; it is not a signature, proof of origin or a command to run an older model. Valid files from another app version are recalculated with the current app, whose version is visible in the preview and subsequent CSVs. `schemaVersion` must be exactly 1.

JSON numbers become JavaScript Numbers. Exports preserve the existing inputs' round-trip number representation, including small nonzero values and off-grid slider values. Arbitrary decimal precision and original token spelling are not preserved. The parser rejects non-finite or out-of-range values, numeric strings, missing or unknown fields, duplicate JSON member names (including escaped aliases), unsupported nesting, invalid Unicode and nonzero numeric tokens that would underflow to zero. Genuine zero remains zero; negative zero normalizes to zero consistently with existing input validation. Ordinary representable rounding follows JavaScript Number semantics. A rejected file is not partially salvaged.

The input values remain hypothetical. This feature adds no observed data, country calibration, new equations, private backend or claim that a file came from a verified organization. Keep the model's existing interpretation limits when sharing imported cases.

## Implementation and checks

`scenario-file.js` exports `parseScenarioFile(text)`, `serializeScenarioFile(savedRecords)`, `validateScenarioRecords(records)` and `MAX_SCENARIO_FILE_BYTES`. Parsed/validated records are independent copies. The serializer accepts valid local saved records and deliberately strips their IDs; it validates every record before returning output. Native `JSON.parse` owns syntax and number conversion, followed by a bounded iterative token scan for ambiguous member names, nesting and nonzero underflow. The [JSON standard](https://www.rfc-editor.org/rfc/rfc8259#section-4) describes interoperability problems with repeated member names; this format rejects them. The browser uses the [Encoding Standard's fatal UTF-8 decoding](https://encoding.spec.whatwg.org/#interface-textdecoder).

`workspace.previewScenarioImport(records)` is read-only. It returns `outcome` (`ready`, `duplicate` or `full`), `added`, `skipped`, projected `counts` by lab, and current free `capacity` by lab. `added + skipped` equals the number of supplied cases even for a full plan; the planned additions have not been applied. `workspace.importScenarios(records, idFactory, activeMode)` validates and replans, obtains all valid distinct IDs before mutation, and returns the same fields plus `persisted`. Ready means the complete batch was applied; `persisted: false` means it is session-only. Full and duplicate plans write nothing; their persistence flag reflects the current storage/recovery state rather than a new write.

The controller owns asynchronous read cancellation, preview and explicit confirmation. The view renders the validated source records and workspace plan without calculating results or changing state. Tests cover parser boundaries, exact input round trips, metadata escaping, atomic capacity, duplicate handling, fresh storage, failed writes, invalid drafts, cancellation and keyboard focus. Actual-browser checks exercise file uploads/downloads, existing lab actions and narrow layouts; Node's small DOM port is not a substitute for those browser checks.
