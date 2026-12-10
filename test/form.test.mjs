import test from "node:test";
import assert from "node:assert/strict";
import {
  isOnRangeStep, snapRange, stepImportedRange, readDraft, synchronizeReadouts,
} from "../dist/form.js";

function range(value, { min = 0, max = 200, step = 5, name = "carbonPrice" } = {}) {
  const attributes = new Map();
  return {
    name,
    type: "range",
    step: "any",
    min: String(min),
    max: String(max),
    dataset: { step: String(step), previousValue: String(value) },
    value: String(value),
    get valueAsNumber() {
      return this.value.trim() === "" ? NaN : Number(this.value);
    },
    get validity() {
      return { valid: Number.isFinite(this.valueAsNumber)
        && this.valueAsNumber >= Number(this.min) && this.valueAsNumber <= Number(this.max) };
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
  };
}

// Chrome range controls can expose a shorter decimal through both value and
// valueAsNumber while data-previous-value still holds the full imported token.
function roundedRange(value, options) {
  const control = range(value, options);
  let native = "";
  Object.defineProperty(control, "value", {
    get: () => native,
    set(value) {
      const numeric = Number(value);
      native = String(value).trim() !== "" && Number.isFinite(numeric)
        ? String(Number(numeric.toPrecision(15))) : String(value);
    },
  });
  control.value = String(value);
  return control;
}

function form(controls) {
  const outputs = new Map(controls.map((control) => [`#${control.name}-value`, {textContent: ""}]));
  return {
    elements: controls,
    querySelector: (selector) => outputs.get(selector) ?? null,
  };
}

// Match app.js onInput order, including changes made while another field is invalid.
function inputEvent(target, controls) {
  snapRange(target);
  synchronizeReadouts(controls, Object.fromEntries(controls.elements.map((control) => [control.name, String])));
  return readDraft(controls);
}

function key(control, name) {
  let prevented = false;
  const handled = stepImportedRange({
    target: control,
    key: name,
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, handled);
  return handled;
}

test("grid membership preserves tiny and near-grid imports while accepting ordinary decimal steps", () => {
  assert.equal(isOnRangeStep(1e-8, 0, 5), false);
  assert.equal(isOnRangeStep(Number.MIN_VALUE, 0, 5), false);
  assert.equal(isOnRangeStep(50.000000001, 0, 5), false);
  assert.equal(isOnRangeStep(50, 0, 5), true);
  assert.equal(isOnRangeStep(0, 0, 5), true);
  assert.equal(isOnRangeStep(2.4, 1, 0.1), true);
  assert.equal(isOnRangeStep(2.4000000000000004, 1, 0.1), false);
});

test("imported sliders move in the requested direction at their documented increment", () => {
  for (const [initial, keyName, expected] of [
    [50.1, "ArrowRight", 55],
    [46, "ArrowRight", 50],
    [46, "ArrowLeft", 45],
    [0.001, "ArrowUp", 5],
    [0.001, "ArrowDown", 0],
    [199.999, "ArrowRight", 200],
    [50.000000001, "ArrowLeft", 50],
    [49.999999999, "ArrowRight", 50],
  ]) {
    const control = range(initial);
    assert.equal(key(control, keyName), true);
    assert.equal(control.valueAsNumber, expected);
    assert.equal(control.step, "5");
  }
  const household = range(2.34567, { min: 1, max: 6, step: 0.1 });
  key(household, "ArrowUp");
  assert.equal(household.valueAsNumber, 2.4);
  const almostHousehold = range(2.4000000000000004, {
    min: 1,
    max: 6,
    step: 0.1,
  });
  key(almostHousehold, "ArrowDown");
  assert.equal(almostHousehold.valueAsNumber, 2.4);
});

test("normal sliders and navigation keys retain native keyboard behavior", () => {
  const control = range(50);
  control.step = "5";
  assert.equal(key(control, "ArrowRight"), false);
  control.step = "any";
  assert.equal(key(control, "Home"), false);
  assert.equal(key(control, "End"), false);
  control.type = "number";
  assert.equal(key(control, "ArrowRight"), false);
  assert.equal(control.valueAsNumber, 50);
});

test("native value changes cannot reverse an imported slider when numeric step sanitizes its value", () => {
  const control = range(50.1);
  let step = "any";
  Object.defineProperty(control, "step", {
    get: () => step,
    set(value) {
      step = value;
      // Model the native sanitization that previously erased 52.1 before use.
      control.value = String(
        Math.round(control.valueAsNumber / Number(step)) * Number(step),
      );
    },
  });
  control.value = "52.1";
  snapRange(control);
  assert.equal(control.valueAsNumber, 55);
  assert.equal(control.dataset.previousValue, "55");

  const decreasing = range(54.9);
  decreasing.value = "52.9";
  snapRange(decreasing);
  assert.equal(decreasing.valueAsNumber, 50);
  assert.equal(decreasing.dataset.previousValue, "50");

  // Normal on-grid pointer values retain nearest-grid rounding.
  decreasing.value = "51";
  snapRange(decreasing);
  assert.equal(decreasing.valueAsNumber, 50);
});

test("sibling range events preserve exact imported values and readouts despite native rounding", () => {
  for (const imported of [50.12345678912345, 50.00000000000001,
    49.99999999999999, 1e-8, 1e-200, Number.MIN_VALUE]) {
    const price = roundedRange(imported);
    const rebate = range(75, {name: "rebateShare", max: 100});
    rebate.step = "5";
    const controls = form([price, rebate]);
    price.setAttribute("aria-describedby", "price-help");
    const nativeBefore = price.value;
    const importedBefore = price.dataset.previousValue;
    // A normal slider receives native ArrowLeft behavior, then its input event.
    assert.equal(key(rebate, "ArrowLeft"), false);
    rebate.value = "70";
    const draft = inputEvent(rebate, controls);
    assert.deepEqual(draft.invalid, []);
    assert.deepEqual(draft.values, {carbonPrice: imported, rebateShare: 70});
    assert.equal(price.value, nativeBefore);
    assert.equal(price.dataset.previousValue, importedBefore);
    assert.equal(price.step, "any");
    assert.equal(price.getAttribute("aria-invalid"), "false");
    assert.equal(price.getAttribute("aria-describedby"), "price-help");
    assert.equal(price.getAttribute("aria-valuetext"), String(imported));
    assert.equal(controls.querySelector("#carbonPrice-value").textContent, String(imported));
    assert.equal(controls.querySelector("#rebateShare-value").textContent, "70");
  }
  const chromeReproduction = roundedRange(50.12345678912345);
  assert.equal(chromeReproduction.value, "50.1234567891235");
  assert.equal(chromeReproduction.valueAsNumber, 50.1234567891235);
  assert.equal(chromeReproduction.dataset.previousValue, "50.12345678912345");
});

test("imported keyboard navigation starts at exact metadata near grid boundaries", () => {
  for (const [imported, keyName, expected, options] of [
    [50.00000000000001, "ArrowLeft", 50],
    [49.99999999999999, "ArrowRight", 50],
    [50.12345678912345, "ArrowRight", 55],
    [50.12345678912345, "ArrowDown", 50],
    [Number.MIN_VALUE, "ArrowDown", 0],
    [Number.MIN_VALUE, "ArrowUp", 5],
    [1e-200, "ArrowLeft", 0],
    [1e-200, "ArrowRight", 5],
    [2.4000000000000004, "ArrowDown", 2.4, {min: 1, max: 6, step: 0.1}],
    [2.3999999999999995, "ArrowUp", 2.4, {min: 1, max: 6, step: 0.1}],
    [1.0000000000000002, "ArrowDown", 1, {min: 1, max: 6, step: 0.1}],
    [5.999999999999999, "ArrowUp", 6, {min: 1, max: 6, step: 0.1}],
  ]) {
    const control = roundedRange(imported, options);
    const controls = form([control]);
    assert.equal(key(control, keyName), true);
    const draft = inputEvent(control, controls);
    assert.deepEqual(draft.invalid, []);
    assert.equal(control.valueAsNumber, expected, `${imported} ${keyName}`);
    assert.equal(control.dataset.previousValue, String(expected));
    assert.equal(control.step, String(options?.step ?? 5));
    assert.equal(draft.values.carbonPrice, expected);
    assert.equal(controls.querySelector("#carbonPrice-value").textContent, String(expected));
  }
});

test("deliberate native target edits adopt the grid and update metadata before draft validity", () => {
  const price = roundedRange(50.12345678912345);
  const incomplete = range(100, {name: "investment", max: 1e12});
  incomplete.type = "number";
  incomplete.value = "";
  const controls = form([price, incomplete]);
  price.value = "52.12345678912345";
  const invalidDraft = inputEvent(price, controls);
  assert.deepEqual(invalidDraft.invalid, [incomplete]);
  assert.equal(price.valueAsNumber, 55);
  assert.equal(price.dataset.previousValue, "55");
  assert.equal(price.step, "5");
  assert.equal(invalidDraft.values.carbonPrice, 55);
  assert.equal(controls.querySelector("#carbonPrice-value").textContent, "55");
  assert.equal(price.getAttribute("aria-valuetext"), "55");
  // A later downward edit must compare with 55, not with the old import.
  price.value = "52";
  inputEvent(price, controls);
  assert.equal(price.valueAsNumber, 50);
  assert.equal(price.dataset.previousValue, "50");
  incomplete.value = "100";
  const validDraft = inputEvent(incomplete, controls);
  assert.deepEqual(validDraft.invalid, []);
  assert.deepEqual(validDraft.values, {carbonPrice: 50, investment: 100});
});

test("an invalid sibling blocks the draft without rounding untouched imports", () => {
  const price = roundedRange(50.12345678912345);
  const incomplete = range(100, {name: "investment", max: 1e12});
  incomplete.type = "number";
  incomplete.value = "";
  incomplete.setAttribute("aria-describedby", "investment-help");
  const controls = form([price, incomplete]);
  const draft = inputEvent(incomplete, controls);
  assert.deepEqual(draft.invalid, [incomplete]);
  assert.equal(draft.values.carbonPrice, 50.12345678912345);
  assert.ok(Number.isNaN(draft.values.investment));
  assert.equal(price.step, "any");
  assert.equal(price.getAttribute("aria-valuetext"), "50.12345678912345");
  assert.equal(incomplete.getAttribute("aria-invalid"), "true");
  assert.equal(incomplete.getAttribute("aria-describedby"), "investment-help form-error");
  incomplete.value = "100";
  const repaired = inputEvent(incomplete, controls);
  assert.deepEqual(repaired.invalid, []);
  assert.equal(repaired.values.carbonPrice, 50.12345678912345);
  assert.equal(incomplete.getAttribute("aria-invalid"), "false");
  assert.equal(incomplete.getAttribute("aria-describedby"), "investment-help");
});

test("metadata cannot bypass invalid native validity, empty input or nonfinite native values", () => {
  for (const problem of ["invalid-validity", "empty", "nonfinite", "out-of-range"]) {
    const price = roundedRange(50.12345678912345);
    if (problem === "invalid-validity") {
      Object.defineProperty(price, "validity", {value: {valid: false}});
    } else if (problem === "empty") price.value = "";
    else if (problem === "nonfinite") price.value = "Infinity";
    else price.value = "201";
    const controls = form([price]);
    synchronizeReadouts(controls, {carbonPrice: String});
    const draft = readDraft(controls);
    assert.deepEqual(draft.invalid, [price]);
    assert.equal(price.getAttribute("aria-invalid"), "true");
    assert.equal(price.getAttribute("aria-describedby"), "form-error");
    assert.ok(Object.is(draft.values.carbonPrice, price.valueAsNumber));
    if (Number.isFinite(price.valueAsNumber)) {
      assert.equal(controls.querySelector("#carbonPrice-value").textContent, String(price.valueAsNumber));
    } else assert.equal(controls.querySelector("#carbonPrice-value").textContent, "");
  }
});

test("missing, malformed and out-of-bounds metadata falls back to the native number", () => {
  for (const token of [undefined, "", " ", "NaN", "Infinity", "-Infinity", "1e309",
    "not a number", "50junk", "0x32", "0b110010", " 50.12345678912345 ", "-1", "201"]) {
    const price = roundedRange(50.12345678912345);
    if (token === undefined) delete price.dataset.previousValue;
    else price.dataset.previousValue = token;
    const controls = form([price]);
    synchronizeReadouts(controls, {carbonPrice: String});
    const draft = readDraft(controls);
    assert.deepEqual(draft.invalid, []);
    assert.equal(draft.values.carbonPrice, 50.1234567891235, String(token));
    assert.equal(price.getAttribute("aria-valuetext"), "50.1234567891235");
    assert.equal(key(price, "ArrowLeft"), true);
    assert.equal(price.valueAsNumber, 50);
  }
  const withoutDataset = roundedRange(50.12345678912345);
  delete withoutDataset.dataset;
  assert.equal(readDraft(form([withoutDataset])).values.carbonPrice, 50.1234567891235);
  for (const bounds of [{min: "NaN"}, {max: "Infinity"}, {min: "200", max: "0"}]) {
    const price = roundedRange(50.12345678912345);
    Object.assign(price, bounds);
    Object.defineProperty(price, "validity", {value: {valid: true}});
    assert.equal(readDraft(form([price])).values.carbonPrice, 50.1234567891235);
  }
});

test("scientific metadata retains tiny imports even if the native getter reaches zero", () => {
  for (const imported of [Number.MIN_VALUE, 1e-200]) {
    const price = roundedRange(imported);
    price.value = "0";
    const controls = form([price]);
    synchronizeReadouts(controls, {carbonPrice: String});
    const draft = readDraft(controls);
    assert.deepEqual(draft.invalid, []);
    assert.equal(draft.values.carbonPrice, imported);
    assert.equal(price.getAttribute("aria-valuetext"), String(imported));
    assert.equal(key(price, "ArrowUp"), true);
    assert.equal(inputEvent(price, controls).values.carbonPrice, 5);
  }
});

test("ordinary grid ranges and number inputs never reuse stale imported metadata", () => {
  for (const kind of ["grid-range", "number"]) {
    const control = roundedRange(50.12345678912345);
    if (kind === "grid-range") control.step = "5";
    else control.type = "number";
    const controls = form([control]);
    synchronizeReadouts(controls, {carbonPrice: String});
    assert.equal(readDraft(controls).values.carbonPrice, 50.1234567891235);
    assert.equal(control.getAttribute("aria-valuetext"), "50.1234567891235");
  }
});


test("signed operating-change help survives invalid drafts and repair", () => {
  const control = range(-5000, { name: "annualSavings", min: -1e12, max: 1e12 });
  control.type = "number";
  control.setAttribute("aria-describedby", "annualSavings-help");
  const inputs = form([control]);
  for (const draft of ["-1000000000001", ""]) {
    control.value = draft;
    assert.equal(readDraft(inputs).invalid[0], control);
    assert.equal(control.getAttribute("aria-describedby"), "annualSavings-help form-error");
  }
  control.value = "-3750";
  assert.equal(readDraft(inputs).invalid.length, 0);
  assert.equal(control.getAttribute("aria-describedby"), "annualSavings-help");
  assert.equal(control.getAttribute("aria-invalid"), "false");
});
