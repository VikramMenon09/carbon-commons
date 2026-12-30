import test from "node:test";
import assert from "node:assert/strict";
import { freshState, STORAGE_KEY } from "../dist/state.js";
import { controlFormats } from "../dist/format.js";
import { APP_VERSION } from "../dist/version.js";
import { buildInvestmentMatrix, investmentMatrixToCSV } from "../dist/investment-matrix.js";
import { buildPolicyPriceSensitivity, policySensitivityToCSV } from "../dist/policy-sensitivity.js";
import { buildRebateCoverage, rebateCoverageToCSV } from "../dist/rebate-coverage.js";
import { buildRebateTargeting, rebateTargetingToCSV } from "../dist/rebate-targeting.js";
import { scenarioReportHTML } from "../dist/scenario-report.js";

// A narrow DOM port for event/state tests, not a browser layout emulator.
// Native number-input behavior, keyboard access and layout are checked in-browser.
let sequence = 0;
async function appHarness(
  raw = JSON.stringify(freshState()),
  clipboard = { writeText: async () => {} },
  hash = "#business",
) {
  const nodes = new Map();
  const disclosures = new Map();
  const events = new Map();
  const timers = new Map();
  const writes = [];
  let timer = 0;
  function node(selector) {
    if (!nodes.has(selector)) {
      const attributes = new Map();
      const listeners = new Map();
      let html = "";
      nodes.set(selector, {
        get innerHTML() {
          return html;
        },
        set innerHTML(value) {
          html = value;
          // Model replacement of native disclosure nodes, without simulating layout.
          if (["#app", "#result-content", "#saved-content", "#comparison-content"].includes(selector)) {
            for (const [key, detail] of disclosures) {
              if (selector === "#app" || detail.owner === selector ||
                  (selector === "#saved-content" && detail.owner === "#comparison-content")) {
                disclosures.delete(key);
                nodes.delete(`disclosure:${key}`);
              }
            }
            for (const match of value.matchAll(/<details\b([^>]*)>/g)) {
              const key = match[1].match(/data-disclosure="([^"]+)"/)?.[1];
              if (!key) continue;
              const detail = node(`disclosure:${key}`);
              detail.dataset.disclosure = key;
              detail.open = /(?:^|\s)open(?:\s|$)/.test(match[1]);
              detail.owner = selector;
              detail.parentElement = null;
              disclosures.set(key, detail);
            }
          }
          // Replacing this notice destroys its old button in a real DOM.
          if (selector === "#storage-notice") {
            const oldButton = nodes.get("#recover-storage");
            if (oldButton && document.activeElement === oldButton)
              document.activeElement = document.body;
            nodes.delete("#recover-storage");
          }
          if (selector === "#comparison-content") {
            const oldSelect = nodes.get("#comparison-reference");
            if (oldSelect && document.activeElement === oldSelect)
              document.activeElement = document.body;
            nodes.delete("#comparison-reference");
            nodes.delete("#download-comparison");
          }
          if (selector === "#scenario-file-preview" || selector === "#app") {
            for (const id of ["confirm-scenario-import", "cancel-scenario-import", "file-preview-heading"]) {
              const old = nodes.get(`#${id}`);
              if (old && document.activeElement === old) document.activeElement = document.body;
              nodes.delete(`#${id}`);
            }
            if (value.includes('id="confirm-scenario-import"'))
              node("#confirm-scenario-import").disabled = value.includes('id="confirm-scenario-import" disabled');
          }
          if (selector === "#result-content" || selector === "#app") {
            nodes.delete("#download-sensitivity");
            nodes.delete("#download-investment-matrix");
            nodes.delete("#download-policy-sensitivity");
            nodes.delete("#download-rebate-coverage");
            nodes.delete("#download-rebate-targeting");
            nodes.delete("#targeting-count");
            nodes.delete("#targeting-summary");
            nodes.delete("#targeting-ledger");
            for (const key of [...nodes.keys()]) if (key.startsWith("#apply-rebate-")) nodes.delete(key);
          }
        },
        id: selector.startsWith("#") ? selector.slice(1) : "",
        textContent: "",
        dataset: {},
        hidden: false,
        disabled: false,
        classList: { add() {}, remove() {}, toggle() {} },
        addEventListener(name, listener) {
          listeners.set(name, listener);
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
        focus() {
          document.activeElement = this;
        },
        scrollIntoView() {},
        listeners,
      });
    }
    return nodes.get(selector);
  }
  const query = (selector) => {
    if (selector === "#download-report" &&
        !node("#app").innerHTML.includes('id="download-report"')) return null;
    if (["#confirm-scenario-import", "#cancel-scenario-import", "#file-preview-heading"].includes(selector) &&
        !node("#scenario-file-preview").innerHTML.includes(`id="${selector.slice(1)}"`)) return null;
    if (selector === "#recover-storage" &&
        !node("#storage-notice").innerHTML.includes('id="recover-storage"')) return null;
    if ((["#download-sensitivity", "#download-investment-matrix", "#download-policy-sensitivity",
          "#download-rebate-coverage", "#download-rebate-targeting", "#targeting-count"].includes(selector)
        || selector.startsWith("#apply-rebate-")) &&
        !node("#result-content").innerHTML.includes(`id="${selector.slice(1)}"`)) return null;
    return node(selector);
  };
  const policyControls = hash.split("?")[0] === "#policy";
  const values = freshState()[policyControls ? "policy" : "business"];
  const labels = {
    revenue: "Revenue",
    operatingCost: "Operating costs",
    annualTonnes: "Baseline emissions",
    carbonPrice: "Carbon price",
    reductionPercent: "Emissions reduction",
    investment: "Upfront cost",
    annualSavings: "Yearly operating change",
    horizonYears: "Analysis period",
    discountRate: "Annual real discount rate",
    rebateShare: "Revenue returned",
    response: "Reduction at $100/t",
    householdSize: "Average household size",
  };
  const controls = Object.entries(values).map(([name, value]) => {
    const control = node(`#${name}`);
    Object.assign(control, {
      name,
      value: String(value),
      type: policyControls || ["carbonPrice", "reductionPercent"].includes(name)
        ? "range"
        : "number",
      min: name === "annualSavings" ? "-1000000000000" : ["horizonYears", "householdSize"].includes(name) ? "1" : "0",
      max:
        policyControls ? String({ carbonPrice: 200, rebateShare: 100, response: 40, householdSize: 6 }[name]) :
        name === "horizonYears" ? "30" : name === "discountRate" ? "100" : name === "carbonPrice"
          ? "200"
          : name === "reductionPercent"
            ? "100"
            : name === "annualTonnes"
              ? "1000000000"
              : "1000000000000",
      labels: [{ textContent: labels[name] }],
    });
    control.closest = (selector) => selector === "details"
      ? disclosures.get(policyControls ? (["response", "householdSize"].includes(name) ? "policy-assumptions" : "") : ["revenue", "operatingCost"].includes(name)
        ? "business-context" : ["horizonYears", "discountRate"].includes(name) ? "business-timing" : "")
      : null;
    control.dataset.step = name === "householdSize" ? "0.1" : ["carbonPrice", "rebateShare"].includes(name) ? "5" : "1";
    control.dataset.previousValue = String(value);
    Object.defineProperty(control, "valueAsNumber", {
      get: () => (control.value.trim() === "" ? NaN : Number(control.value)),
    });
    Object.defineProperty(control, "validity", {
      get: () => ({
        valid:
          Number.isFinite(control.valueAsNumber) &&
          control.valueAsNumber >= Number(control.min) &&
          control.valueAsNumber <= Number(control.max) &&
          (name !== "horizonYears" || Number.isInteger(control.valueAsNumber)),
      }),
    });
    if (controlFormats[name]) {
      node(`#${name}-value`).textContent = controlFormats[name](value);
      control.setAttribute("aria-valuetext", controlFormats[name](value));
    }
    return control;
  });
  node("#scenario-form").elements = controls;
  node("#scenario-form").querySelector = query;
  const storage = {
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return raw;
    },
    setItem(key, value) {
      assert.equal(key, STORAGE_KEY);
      raw = value;
      writes.push(value);
    },
  };
  const globals = [
    "window",
    "document",
    "location",
    "navigator",
    "setTimeout",
    "clearTimeout",
  ];
  const previous = new Map(
    globals.map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  globalThis.window = {
    localStorage: storage,
    addEventListener(name, listener) {
      events.set(name, listener);
    },
  };
  const appended = [];
  const downloads = [];
  globalThis.document = {
    querySelector: query,
    querySelectorAll: (selector) => {
      if (selector === "details[data-disclosure]") return [...disclosures.values()];
      if (selector === ".coverage-action") return [...nodes.values()].filter((n) => n.id.startsWith("apply-rebate-"));
      return [];
    },
    title: "",
    activeElement: null,
    body: {
      append(element) {
        appended.push(element);
      },
    },
    createElement(tag) {
      const element = node(`created-${tag}-${appended.length}`);
      element.value = "";
      element.select = () => {};
      element.click = () => downloads.push({ url: element.href, name: element.download });
      element.remove = () => {
        const index = appended.indexOf(element);
        if (index >= 0) appended.splice(index, 1);
      };
      return element;
    },
  };
  globalThis.location = {
    hash,
    href: "https://example.test/carbon-commons/#business",
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard },
  });
  globalThis.setTimeout = (callback) => {
    timers.set(++timer, callback);
    return timer;
  };
  globalThis.clearTimeout = (id) => timers.delete(id);
  const restore = () => {
    timers.clear();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
  try {
    await import(`../dist/app.js?ui-regression=${++sequence}`);
  } catch (error) {
    restore();
    throw error;
  }
  return {
    node,
    disclosure: (key) => disclosures.get(key),
    toggle(key, open) {
      const detail = disclosures.get(key);
      assert.ok(detail, `Disclosure ${key} exists`);
      detail.open = open;
      detail.listeners.get("toggle")();
    },
    storage,
    writes,
    appended,
    downloads,
    get raw() {
      return raw;
    },
    input(name, value) {
      const target = node(`#${name}`);
      target.value = String(value);
      node("#scenario-form").listeners.get("input")({ target });
    },
    click(selector) {
      return node(selector).listeners.get("click")();
    },
    chooseFile(file) {
      const target = node("#scenario-file-input");
      target.files = file ? [file] : [];
      return target.listeners.get("change")({ target });
    },
    storageEvent() {
      events.get("storage")({ key: STORAGE_KEY, storageArea: storage });
    },
    navigate(hash) {
      location.hash = hash;
      events.get("hashchange")();
    },
    runTimers() {
      for (const callback of [...timers.values()]) callback();
      timers.clear();
    },
    restore,
  };
}

function scenarioFile(records, name = "cases.json") {
  const bytes = new TextEncoder().encode(JSON.stringify({ format: "carbon-commons-scenarios", schemaVersion: 1,
    appVersion: "1.6.0", scenarios: records }));
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes.buffer };
}
function portable(mode, name, input) { return { mode, name, input }; }

test("business report downloads current inputs without saving and blocks stale invalid drafts", async () => {
  const app = await appHarness();
  try {
    app.input("investment", 100);
    app.input("annualSavings", 60);
    app.input("carbonPrice", 0);
    app.input("horizonYears", 2);
    app.input("discountRate", 100);
    const valid = JSON.parse(app.raw).business;
    const before = app.raw;
    const writes = app.writes.length;
    const validHTML = app.node("#result-content").innerHTML;
    app.click("#download-report");
    assert.equal(app.downloads.at(-1).name, "carbon-commons-business-report.html");
    const response = await fetch(app.downloads.at(-1).url);
    assert.match(response.headers.get("content-type"), /^text\/html;charset=utf-8$/);
    assert.equal(await response.text(), scenarioReportHTML("business", valid));
    assert.equal(app.raw, before);
    assert.equal(app.writes.length, writes);
    assert.equal(app.appended.length, 0);
    app.input("investment", "");
    assert.equal(app.node("#download-report").disabled, true);
    assert.equal(app.node("#result-content").innerHTML, validHTML);
    assert.equal(app.raw, before);
    app.click("#download-report");
    assert.equal(app.downloads.length, 1, "Direct handler invocation cannot export stale results");
    app.input("investment", 200);
    assert.equal(app.node("#download-report").disabled, false);
    app.click("#download-report");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      scenarioReportHTML("business", { ...valid, investment: 200 }));
    app.runTimers();
    await assert.rejects(fetch(app.downloads.at(-1).url), TypeError);
  } finally { app.restore(); }
});

test("policy reports retain exact imported values after an unrelated edit", async () => {
  const state = freshState();
  state.policy.carbonPrice = 60.12345678912345;
  const app = await appHarness(JSON.stringify(state), undefined, "#policy");
  try {
    const priceMarkup = app.node("#app").innerHTML.match(/<input type="range" id="carbonPrice"[^>]+>/)[0];
    const price = app.node("#carbonPrice");
    price.step = priceMarkup.match(/ step="([^"]+)"/)[1];
    price.dataset.previousValue = priceMarkup.match(/ data-previous-value="([^"]+)"/)[1];
    price.value = "60.1234567891235";
    app.input("rebateShare", 70);
    state.policy.rebateShare = 70;
    const before = app.raw;
    const writes = app.writes.length;
    app.click("#download-report");
    assert.equal(app.downloads.at(-1).name, "carbon-commons-policy-report.html");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      scenarioReportHTML("policy", state.policy));
    assert.equal(app.raw, before);
    assert.equal(app.writes.length, writes);
    app.input("response", "");
    assert.equal(app.node("#download-report").disabled, true);
    app.click("#download-report");
    assert.equal(app.downloads.length, 1);
    app.input("response", 20);
    app.click("#download-report");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      scenarioReportHTML("policy", { ...state.policy, response: 20 }));
    app.runTimers();
  } finally { app.restore(); }
});

test("report export follows lab navigation and ignores a detached action on Contribute", async () => {
  const app = await appHarness();
  try {
    const detachedClick = app.node("#download-report").listeners.get("click");
    app.navigate("#policy");
    app.click("#download-report");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      scenarioReportHTML("policy", freshState().policy));
    app.navigate("#contribute");
    assert.doesNotMatch(app.node("#app").innerHTML, /id="download-report"/);
    detachedClick();
    assert.equal(app.downloads.length, 1);
    app.navigate("#business");
    app.click("#download-report");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      scenarioReportHTML("business", freshState().business));
    assert.equal(app.writes.length, 0);
    app.runTimers();
  } finally { app.restore(); }
});

test("saved-file export includes both labs and exact assumptions while the current draft is invalid", async () => {
  const initial = freshState();
  initial.saved = [
    { id: "business-id", ...portable("business", "Plant café", { ...initial.business, carbonPrice: 60.25, annualTonnes: 0.0000001 }) },
    { id: "policy-id", ...portable("policy", "Households", { ...initial.policy, response: 12.3456789012345 }) },
  ];
  const app = await appHarness(JSON.stringify(initial));
  try {
    app.input("investment", "");
    assert.equal(app.node("#download").disabled, true);
    assert.equal(app.node("#export-scenario-file").disabled, false);
    const before = app.raw;
    app.click("#export-scenario-file");
    assert.equal(app.downloads.at(-1).name, "carbon-commons-saved-scenarios.json");
    const response = await fetch(app.downloads.at(-1).url);
    assert.match(response.headers.get("content-type"), /application\/json/);
    const data = await response.json();
    assert.deepEqual(data.scenarios, initial.saved.map(({ id, ...record }) => record));
    assert.equal(data.appVersion, APP_VERSION);
    assert.equal(app.raw, before);
    assert.equal(app.writes.length, 0);
  } finally { app.restore(); }
});

test("file selection only previews; explicit confirmation adds copies and preserves an invalid draft", async () => {
  const initial = freshState();
  const records = [portable("business", "New plant", { ...initial.business, annualSavings: 18000 }),
    portable("policy", "New households", { ...initial.policy, rebateShare: 100 })];
  const app = await appHarness(JSON.stringify(initial));
  try {
    app.input("investment", "");
    const lastResult = app.node("#result-content").innerHTML;
    await app.chooseFile(scenarioFile(records, 'cases<img>.json'));
    assert.equal(app.writes.length, 0);
    assert.deepEqual(JSON.parse(app.raw), initial);
    assert.match(app.node("#scenario-file-preview").innerHTML, /cases&lt;img&gt;\.json/);
    assert.equal(document.activeElement, app.node("#file-preview-heading"));
    assert.equal(app.node("#confirm-scenario-import").disabled, false);
    app.click("#confirm-scenario-import");
    const stored = JSON.parse(app.raw);
    assert.deepEqual(stored.business, initial.business);
    assert.deepEqual(stored.policy, initial.policy);
    assert.deepEqual(stored.saved.map(({ id, ...record }) => record), records);
    assert.equal(new Set(stored.saved.map(r => r.id)).size, 2);
    assert.equal(app.node("#investment").value, "");
    assert.equal(app.node("#result-content").innerHTML, lastResult);
    assert.equal(app.node("#download").disabled, true);
    assert.match(app.node("#scenario-file-status").textContent, /Added 2 saved cases/);
    assert.equal(document.activeElement, app.node("#scenario-files-heading"));
    assert.equal(app.node("#scenario-file-preview").innerHTML, "");
  } finally { app.restore(); }
});

test("canceling a validated file changes no saved cases and returns keyboard focus", async () => {
  const initial = freshState();
  const app = await appHarness(JSON.stringify(initial));
  try {
    await app.chooseFile(scenarioFile([portable("business", "Plant", initial.business)]));
    app.click("#cancel-scenario-import");
    assert.equal(app.writes.length, 0);
    assert.deepEqual(JSON.parse(app.raw), initial);
    assert.equal(app.node("#scenario-file-preview").innerHTML, "");
    assert.equal(document.activeElement, app.node("#scenario-file-input"));
    assert.match(app.node("#scenario-file-status").textContent, /Import canceled/);
  } finally { app.restore(); }
});

test("duplicate and full file plans are not confirmable and never partly add cases", async () => {
  const initial = freshState();
  initial.saved = [1, 2, 3].map(n => ({ id: `existing-${n}`, ...portable("business", `Plant ${n}`, { ...initial.business, annualSavings: n * 1000 }) }));
  const app = await appHarness(JSON.stringify(initial));
  try {
    await app.chooseFile(scenarioFile([portable("business", "Different name", initial.saved[0].input)]));
    assert.equal(app.node("#confirm-scenario-import").disabled, true);
    assert.match(app.node("#scenario-file-preview").innerHTML, /already in your saved library/);
    app.click("#confirm-scenario-import");
    assert.equal(app.writes.length, 0);
    await app.chooseFile(scenarioFile([portable("business", "Fourth", initial.business), portable("policy", "Policy", initial.policy)]));
    assert.equal(app.node("#confirm-scenario-import").disabled, true);
    app.click("#confirm-scenario-import");
    assert.equal(app.writes.length, 0);
    assert.deepEqual(JSON.parse(app.raw), initial);
    assert.match(app.node("#scenario-file-preview").innerHTML, /no partial import/);
  } finally { app.restore(); }
});

test("confirmation replans against another tab's new saved cases and keeps both working inputs", async () => {
  const initial = freshState();
  const app = await appHarness(JSON.stringify(initial));
  try {
    const incoming = portable("business", "Imported", { ...initial.business, annualSavings: 21000 });
    await app.chooseFile(scenarioFile([incoming]));
    const remote = freshState();
    remote.business.revenue = 700000;
    remote.policy.rebateShare = 100;
    remote.saved = [1, 2, 3].map(n => ({ id: `remote-${n}`, ...portable("business", `Remote ${n}`, { ...initial.business, annualSavings: n * 1000 }) }));
    app.storage.setItem(STORAGE_KEY, JSON.stringify(remote));
    const before = app.raw, writes = app.writes.length;
    app.click("#confirm-scenario-import");
    assert.equal(app.raw, before);
    assert.equal(app.writes.length, writes);
    assert.match(app.node("#scenario-file-preview").innerHTML, /Free slots: 0 business/);
    assert.equal(document.activeElement, app.node("#file-preview-heading"));
    assert.equal(app.node("#revenue").value, String(initial.business.revenue));
  } finally { app.restore(); }
});

test("a storage event updates import capacity without losing confirm-button focus", async () => {
  const initial = freshState();
  const app = await appHarness(JSON.stringify(initial));
  try {
    await app.chooseFile(scenarioFile([portable("business", "Imported", initial.business)]));
    app.node("#confirm-scenario-import").focus();
    const remote = freshState();
    remote.saved = [{ id: "remote", ...portable("policy", "Remote", initial.policy) }];
    app.storage.setItem(STORAGE_KEY, JSON.stringify(remote));
    app.storageEvent();
    assert.equal(document.activeElement, app.node("#confirm-scenario-import"));
    assert.match(app.node("#scenario-file-preview").innerHTML, /After adding: 1 business and 1 policy cases/);
    app.click("#confirm-scenario-import");
    assert.equal(JSON.parse(app.raw).saved.length, 2);
  } finally { app.restore(); }
});

test("a rejected file, oversized bytes or failed UTF8 decode never changes storage", async () => {
  const app = await appHarness();
  try {
    const before = app.raw;
    let read = false;
    await app.chooseFile({ name: "oversized.json", size: 32769, async arrayBuffer() { read = true; return new ArrayBuffer(0); } });
    assert.equal(read, false);
    assert.match(app.node("#scenario-file-error").textContent, /32 KiB/);
    for (const bytes of [new TextEncoder().encode("{bad json"), new Uint8Array([255]),
      new TextEncoder().encode('{"format":"carbon-commons-scenarios","schemaVersion":99}')]) {
      await app.chooseFile({ name: "invalid.json", size: bytes.byteLength, arrayBuffer: async () => bytes.buffer });
      assert.match(app.node("#scenario-file-error").textContent, /^File was not added\./);
      assert.equal(app.node("#scenario-file-preview").innerHTML, "");
    }
    assert.equal(app.raw, before);
    assert.equal(app.writes.length, 0);
  } finally { app.restore(); }
});

test("a newer file selection or route change cancels stale asynchronous file reads", async () => {
  const initial = freshState();
  const first = scenarioFile([portable("business", "Old file", initial.business)]);
  const second = scenarioFile([portable("business", "Latest file", { ...initial.business, annualSavings: 18000 })]);
  const app = await appHarness();
  try {
    let resolve;
    const reading = app.chooseFile({ ...first, arrayBuffer: () => new Promise(done => { resolve = done; }) });
    await app.chooseFile(second);
    resolve(await first.arrayBuffer());
    await reading;
    assert.match(app.node("#scenario-file-preview").innerHTML, /Latest file/);
    assert.doesNotMatch(app.node("#scenario-file-preview").innerHTML, /Old file/);
    const later = app.chooseFile({ ...first, arrayBuffer: () => new Promise(done => { resolve = done; }) });
    app.navigate("#policy");
    const status = app.node("#scenario-file-status").textContent;
    resolve(await first.arrayBuffer());
    await later;
    assert.equal(app.node("#scenario-file-preview").innerHTML, "");
    assert.equal(app.node("#scenario-file-status").textContent, status);
    assert.equal(app.writes.length, 0);
  } finally { app.restore(); }
});

test("import during unreadable or unwritable storage remains exportable in memory", async () => {
  for (const damaged of [true, false]) {
    const initial = freshState();
    const original = damaged ? "unreadable original storage" : JSON.stringify(initial);
    const app = await appHarness(original);
    try {
      if (!damaged) app.storage.setItem = () => { throw new Error("Storage unavailable"); };
      const record = portable("policy", "Recovered case", { ...initial.policy, rebateShare: 100 });
      await app.chooseFile(scenarioFile([record]));
      app.click("#confirm-scenario-import");
      assert.equal(app.raw, original);
      assert.match(app.node("#scenario-file-status").textContent, /session only/);
      assert.match(app.node("#storage-notice").innerHTML, /Automatic saving is paused/);
      app.click("#export-scenario-file");
      const exported = await (await fetch(app.downloads.at(-1).url)).json();
      assert.deepEqual(exported.scenarios, [record]);
      assert.equal(app.raw, original);
    } finally { app.restore(); }
  }
});

test("sensitivity exports current valid assumptions and remains blocked through invalid drafts", async () => {
  const app = await appHarness();
  const currentTrial = (csv) => csv.split("\r\n").find((line) => line.startsWith("50,true,")).split(",");
  try {
    assert.equal(app.disclosure("business-sensitivity").open, false);
    app.toggle("business-sensitivity", true);
    assert.equal(app.writes.length, 0);
    app.input("annualSavings", 5000);
    assert.equal(app.disclosure("business-sensitivity").open, true);
    const validHTML = app.node("#result-content").innerHTML;
    const validStorage = app.raw;
    app.click("#download-sensitivity");
    assert.equal(app.downloads.at(-1).name, "carbon-commons-business-price-sensitivity.csv");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.match(csv, /Annual operating change: savings \(\+\) or added costs \(-\) excluding carbon charge \(USD\/year\),5000\r\n/);
    assert.match(validHTML, /About \$66\.67 \/ t CO₂e/);
    assert.match(csv, /Break-even status,threshold\r\n/);
    assert.equal(currentTrial(csv)[9], "8750");
    assert.equal(currentTrial(csv)[15], "-6250");
    assert.equal(app.raw, validStorage, "Export must not write scenario storage");
    app.input("annualSavings", "");
    assert.equal(app.node("#download-sensitivity").disabled, true);
    assert.equal(app.node("#result-status").hidden, false);
    assert.equal(app.node("#result-content").innerHTML, validHTML);
    assert.equal(app.raw, validStorage);
    app.click("#download-sensitivity");
    assert.equal(app.downloads.length, 1, "Even direct handler invocation must reject an invalid draft");
    app.input("annualSavings", 7000);
    assert.equal(app.node("#download-sensitivity").disabled, false);
    assert.equal(app.disclosure("business-sensitivity").open, true);
    app.click("#download-sensitivity");
    const repaired = await (await fetch(app.downloads.at(-1).url)).text();
    assert.match(app.node("#result-content").innerHTML, /About \$40 \/ t CO₂e/);
    const estimate = repaired.split("\r\n")
      .find((line) => line.startsWith("Nonnegative break-even estimate,")).split(",");
    assert.ok(Math.abs(Number(estimate[1]) - 40) < 2e-14);
    assert.deepEqual(estimate.slice(2), ["10000", "0"]);
    assert.equal(currentTrial(repaired)[9], "10750");
    assert.equal(currentTrial(repaired)[15], "3750", "Recreated button must export the newly valid report");
    const writes = app.writes.length;
    app.navigate("#policy");
    assert.doesNotMatch(app.node("#result-content").innerHTML, /download-sensitivity|business-sensitivity/);
    app.navigate("#business");
    assert.equal(app.disclosure("business-sensitivity").open, true);
    assert.equal(app.writes.length, writes);
    app.runTimers();
  } finally { app.restore(); }
});

test("investment matrix follows valid edits, rejects stale exports and stays in the business lab", async () => {
  const app = await appHarness();
  const button = "#download-investment-matrix";
  const panel = () => app.disclosure("investment-matrix");
  try {
    assert.equal(panel().open, false);
    app.toggle("investment-matrix", true);
    assert.equal(app.writes.length, 0);
    assert.equal(app.disclosure("business-sensitivity").open, false);
    const oldClick = app.node(button).listeners.get("click");
    app.input("discountRate", 7.25);
    app.input("carbonPrice", 65);
    assert.equal(panel().open, true);
    const validHTML = app.node("#result-content").innerHTML;
    const validStorage = app.raw;
    assert.match(validHTML, /7 carbon prices × 6 annual real rates/);
    oldClick();
    assert.equal(app.downloads.length, 0, "A detached button cannot export an old matrix");
    app.input("investment", "");
    assert.equal(app.node(button).disabled, true);
    assert.equal(app.node("#result-status").hidden, false);
    assert.equal(app.node("#result-content").innerHTML, validHTML);
    app.click(button);
    assert.equal(app.downloads.length, 0);
    assert.equal(app.raw, validStorage);
    app.input("investment", 75000);
    assert.equal(app.node(button).disabled, false);
    assert.equal(panel().open, true);
    const writes = app.writes.length;
    app.click(button);
    assert.equal(app.downloads.length, 1);
    assert.equal(app.downloads[0].name, "carbon-commons-business-investment-matrix.csv");
    const csv = await (await fetch(app.downloads[0].url)).text();
    assert.equal(csv, investmentMatrixToCSV(buildInvestmentMatrix({
      investment: 75000, carbonPrice: 65, discountRate: 7.25,
    })));
    const previous = app.node(button).listeners.get("click");
    app.navigate("#policy");
    assert.doesNotMatch(app.node("#result-content").innerHTML, /investment-matrix/);
    previous();
    assert.equal(app.downloads.length, 1);
    app.navigate("#business");
    assert.equal(panel().open, true);
    assert.equal(app.writes.length, writes);
    app.runTimers();
  } finally { app.restore(); }
});

test("rebate thresholds change only the working share and keep focus without altering saved copies", async () => {
  const app = await appHarness(undefined, undefined, "#policy");
  try {
    assert.equal(app.disclosure("rebate-coverage").open, false);
    app.toggle("rebate-coverage", true);
    assert.equal(app.writes.length, 0);
    app.click("#save-scenario");
    const original = JSON.parse(app.raw);
    const writes = app.writes.length;
    app.click("#apply-rebate-q3");
    const changed = JSON.parse(app.raw);
    assert.deepEqual(changed.policy, { ...original.policy, rebateShare: 87.5 });
    assert.deepEqual(changed.saved, original.saved);
    assert.deepEqual(changed.business, original.business);
    assert.equal(app.writes.length, writes + 1);
    assert.equal(app.node("#rebateShare").step, "any");
    assert.equal(app.node("#rebateShare").value, "87.5");
    assert.equal(app.node("#rebateShare-value").textContent, "87.5%");
    assert.equal(app.node("#rebateShare").getAttribute("aria-valuetext"), "87.5%");
    assert.equal(document.activeElement.id, "apply-rebate-q3");
    assert.equal(app.disclosure("rebate-coverage").open, true);
    app.click("#apply-rebate-q3");
    assert.equal(app.writes.length, writes + 1, "choosing the current share is inert");
    app.input("response", 17);
    assert.equal(JSON.parse(app.raw).policy.rebateShare, 87.5);
    const slider = app.node("#rebateShare");
    let prevented = false;
    app.node("#scenario-form").listeners.get("keydown")({
      key: "ArrowDown", target: slider, preventDefault: () => { prevented = true; },
    });
    assert.equal(prevented, true);
    assert.equal(JSON.parse(app.raw).policy.rebateShare, 85);
    assert.equal(JSON.parse(app.raw).policy.response, 17);
    assert.deepEqual(JSON.parse(app.raw).saved, original.saved);
    app.navigate("#business");
    assert.doesNotMatch(app.node("#result-content").innerHTML, /rebate-coverage/);
    app.navigate("#policy");
    assert.equal(app.disclosure("rebate-coverage").open, true);
  } finally { app.restore(); }
});

test("imported shares next to a threshold retain their exact label until the threshold is applied", async () => {
  for (const share of [87.49999999999999, 87.50000000000001]) {
    const state = freshState();
    state.policy.rebateShare = share;
    const app = await appHarness(JSON.stringify(state), undefined, "#policy");
    try {
      const markup = app.node("#app").innerHTML;
      assert.ok(markup.includes(`id="rebateShare-value" for="rebateShare">${share}%</output>`));
      const range = markup.match(/<input type="range" id="rebateShare"[^>]+>/)[0];
      assert.ok(range.includes(`aria-valuetext="${share}%"`));
      // The DOM mock does not parse form markup. Simulate native rounding on load.
      const slider = app.node("#rebateShare");
      slider.step = range.match(/ step="([^"]+)"/)[1];
      slider.dataset.previousValue = range.match(/ data-previous-value="([^"]+)"/)[1];
      slider.value = "87.5";
      app.toggle("rebate-coverage", true);
      app.input("response", 12);
      assert.equal(app.node("#rebateShare-value").textContent, share + "%");
      assert.equal(app.node("#rebateShare").getAttribute("aria-valuetext"), share + "%");
      assert.ok(app.node("#result-content").innerHTML.includes(share + "% returned"));
      assert.ok(app.node("#result-content").innerHTML.includes(share + "% of revenue returned"));
      assert.equal(JSON.parse(app.raw).policy.rebateShare, share);
      app.click("#apply-rebate-q3");
      assert.equal(app.node("#rebateShare-value").textContent, "87.5%");
      assert.ok(app.node("#result-content").innerHTML.includes("87.5% of revenue returned"));
      assert.equal(JSON.parse(app.raw).policy.rebateShare, 87.5);
    } finally { app.restore(); }
  }
});

test("rebate coverage CSV follows valid drafts, blocks stale handlers and cannot override invalid edits", async () => {
  const app = await appHarness(undefined, undefined, "#policy");
  try {
    app.toggle("rebate-coverage", true);
    const oldExport = app.node("#download-rebate-coverage").listeners.get("click");
    const oldApply = app.node("#apply-rebate-q1").listeners.get("click");
    app.input("carbonPrice", 125);
    app.input("response", 40);
    const state = app.raw;
    oldExport();
    oldApply();
    assert.equal(app.downloads.length, 0);
    assert.equal(app.raw, state);
    app.input("householdSize", "");
    assert.equal(app.node("#download-rebate-coverage").disabled, true);
    assert.equal(app.node("#apply-rebate-q1").disabled, true);
    app.click("#apply-rebate-q1");
    app.click("#download-rebate-coverage");
    assert.equal(app.downloads.length, 0);
    assert.equal(app.raw, state);
    assert.equal(app.node("#rebateShare").value, "75");
    app.input("householdSize", 5);
    app.click("#apply-rebate-q2");
    const beforeDownload = app.raw;
    app.click("#download-rebate-coverage");
    assert.equal(app.raw, beforeDownload);
    assert.equal(app.downloads[0].name, "carbon-commons-policy-rebate-coverage.csv");
    const csv = await (await fetch(app.downloads[0].url)).text();
    const report = buildRebateCoverage({ carbonPrice: 125, rebateShare: 62.5, response: 40, householdSize: 5 });
    assert.equal(csv, rebateCoverageToCSV(report));
    app.input("carbonPrice", 0);
    assert.doesNotMatch(app.node("#result-content").innerHTML, /id="apply-rebate-/);
    app.click("#download-rebate-coverage");
    const zero = await (await fetch(app.downloads[1].url)).text();
    assert.equal(zero, rebateCoverageToCSV(buildRebateCoverage({ ...report.input, carbonPrice: 0 })));
  } finally { app.restore(); }
});

test("targeting previews stay in the tab and never edit the universal scenario or saved cases", async () => {
  const app = await appHarness(undefined, undefined, "#policy");
  try {
    assert.equal(app.disclosure("rebate-targeting").open, false);
    app.click("#save-scenario");
    const state = app.raw;
    const writes = app.writes.length;
    app.toggle("rebate-targeting", true);
    const select = app.node("#targeting-count");
    const choose = select.listeners.get("change");
    select.focus();
    select.value = "2";
    choose();
    assert.equal(document.activeElement, select);
    assert.match(app.node("#targeting-summary").textContent, /\$1,425, up from \$570/);
    assert.match(app.node("#targeting-ledger").innerHTML, /\+\$855/);
    for (const invalid of ["5", "0", "2.5", "x"]) {
      select.value = invalid;
      choose();
      assert.equal(select.value, "2");
    }
    assert.equal(app.raw, state);
    assert.equal(app.writes.length, writes);
    app.click("#apply-rebate-q3");
    assert.equal(JSON.parse(app.raw).policy.rebateShare, 87.5);
    assert.deepEqual(JSON.parse(app.raw).saved, JSON.parse(state).saved);
    assert.match(app.node("#result-content").innerHTML, /\$1,662\.50, up from \$665/);
    const updated = app.raw;
    app.navigate("#business");
    assert.doesNotMatch(app.node("#result-content").innerHTML, /rebate-targeting/);
    app.navigate("#policy");
    assert.equal(app.disclosure("rebate-targeting").open, true);
    assert.match(app.node("#result-content").innerHTML, /value="2" selected>2 groups/);
    assert.equal(app.raw, updated);
  } finally { app.restore(); }
});

test("targeting blocks invalid drafts and stale handlers, then exports all plans for current inputs", async () => {
  const app = await appHarness(undefined, undefined, "#policy");
  try {
    app.toggle("rebate-targeting", true);
    const staleDownload = app.node("#download-rebate-targeting").listeners.get("click");
    const staleSelect = app.node("#targeting-count");
    app.input("carbonPrice", 125);
    staleSelect.value = "1";
    staleSelect.listeners.get("change")();
    staleDownload();
    app.input("householdSize", "");
    const control = app.node("#targeting-count");
    assert.equal(control.disabled, true);
    assert.equal(app.node("#download-rebate-targeting").disabled, true);
    control.value = "4";
    control.listeners.get("change")();
    app.click("#download-rebate-targeting");
    assert.equal(app.downloads.length, 0);
    app.input("householdSize", 4);
    assert.equal(app.node("#targeting-count").disabled, false);
    assert.match(app.node("#result-content").innerHTML, /value="3" selected>3 groups/);
    const snapshot = app.raw;
    app.click("#download-rebate-targeting");
    assert.equal(app.raw, snapshot);
    const file = app.downloads[0];
    assert.equal(file.name, "carbon-commons-policy-rebate-targeting.csv");
    const expected = buildRebateTargeting({ carbonPrice: 125, householdSize: 4 });
    assert.equal(await (await fetch(file.url)).text(), rebateTargetingToCSV(expected));
    app.input("carbonPrice", 0);
    app.click("#download-rebate-targeting");
    assert.equal(await (await fetch(app.downloads[1].url)).text(),
      rebateTargetingToCSV(buildRebateTargeting({ carbonPrice: 0, householdSize: 4 })));
  } finally { app.restore(); }
});

test("policy sensitivity follows valid drafts, rejects invalid exports and retains view-only disclosure state", async () => {
  const app = await appHarness(undefined, undefined, "#policy");
  try {
    assert.equal(app.disclosure("policy-sensitivity").open, false);
    app.toggle("policy-sensitivity", true);
    assert.equal(app.writes.length, 0);
    app.input("carbonPrice", 125);
    app.input("response", 40);
    assert.equal(app.disclosure("policy-sensitivity").open, true);
    assert.match(app.node("#result-content").innerHTML, /7 illustrative prices/);
    const validHTML = app.node("#result-content").innerHTML;
    const validStorage = app.raw;
    const expected = { ...freshState().policy, carbonPrice: 125, response: 40 };
    app.click("#download-policy-sensitivity");
    assert.equal(app.downloads.at(-1).name, "carbon-commons-policy-price-sensitivity.csv");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.equal(csv, policySensitivityToCSV(buildPolicyPriceSensitivity(expected)));
    assert.equal(app.raw, validStorage);
    app.input("response", "");
    assert.equal(app.node("#download-policy-sensitivity").disabled, true);
    assert.equal(app.node("#result-status").hidden, false);
    assert.equal(app.node("#result-content").innerHTML, validHTML);
    assert.equal(app.raw, validStorage);
    app.click("#download-policy-sensitivity");
    assert.equal(app.downloads.length, 1);
    app.input("response", 20);
    assert.equal(app.node("#download-policy-sensitivity").disabled, false);
    assert.equal(app.disclosure("policy-sensitivity").open, true);
    app.click("#download-policy-sensitivity");
    const repaired = await (await fetch(app.downloads.at(-1).url)).text();
    assert.equal(repaired, policySensitivityToCSV(buildPolicyPriceSensitivity({ ...expected, response: 20 })));
    const writes = app.writes.length;
    app.navigate("#business");
    assert.doesNotMatch(app.node("#result-content").innerHTML, /download-policy-sensitivity|policy-sensitivity/);
    app.navigate("#policy");
    assert.equal(app.disclosure("policy-sensitivity").open, true);
    assert.equal(app.writes.length, writes);
    app.runTimers();
  } finally { app.restore(); }
});

test("policy sensitivity preserves imported exact prices in saves, links and exports", async () => {
  const state = freshState();
  state.policy.carbonPrice = 60.12345678912345;
  const original = JSON.stringify(state);
  let copied;
  const app = await appHarness(original, { writeText: async (text) => { copied = text; } }, "#policy");
  try {
    assert.match(app.node("#result-content").innerHTML, /7 illustrative prices/);
    assert.equal(app.raw, original);
    app.toggle("policy-sensitivity", true);
    app.click("#download-policy-sensitivity");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.equal(csv, policySensitivityToCSV(buildPolicyPriceSensitivity(state.policy)));
    // Reproduce Chrome's range serialization without changing the imported
    // attribute/draft snapshot; a different slider must not round this input.
    // This narrow DOM port does not parse native range properties from HTML.
    const priceMarkup = app.node("#app").innerHTML.match(/<input type="range" id="carbonPrice"[^>]+>/)[0];
    const price = app.node("#carbonPrice");
    price.step = priceMarkup.match(/ step="([^"]+)"/)[1];
    price.dataset.previousValue = priceMarkup.match(/ data-previous-value="([^"]+)"/)[1];
    assert.equal(price.step, "any");
    assert.equal(price.dataset.previousValue, String(state.policy.carbonPrice));
    price.value = "60.1234567891235";
    app.input("rebateShare", 70);
    state.policy.rebateShare = 70;
    assert.equal(JSON.parse(app.raw).policy.carbonPrice, state.policy.carbonPrice);
    app.click("#download-policy-sensitivity");
    assert.equal(await (await fetch(app.downloads.at(-1).url)).text(),
      policySensitivityToCSV(buildPolicyPriceSensitivity(state.policy)));
    await app.click("#share");
    assert.match(copied, /carbonPrice=60\.12345678912345/);
    assert.doesNotMatch(copied, /sensitivity|prices=/);
    app.click("#save-scenario");
    assert.deepEqual(JSON.parse(app.raw).saved[0].input, state.policy);
    app.click("#reset");
    assert.equal(app.disclosure("policy-sensitivity").open, true);
    assert.match(app.node("#result-content").innerHTML, /6 illustrative prices/);
    assert.doesNotMatch(app.node("#result-content").innerHTML, /scope="row">60\.12345678912345</);
    app.runTimers();
  } finally { app.restore(); }
});

test("saved exact off-grid inputs generate a seven-price report without changing the shared or stored schema", async () => {
  const state = freshState();
  state.business.carbonPrice = 60.25;
  const original = JSON.stringify(state);
  let copied;
  const app = await appHarness(original, { writeText: async (text) => { copied = text; } });
  try {
    assert.match(app.node("#result-content").innerHTML, /7 illustrative prices/);
    assert.match(app.node("#result-content").innerHTML, /class="current-price-row"><th scope="row">60\.25</);
    assert.equal(app.raw, original);
    app.toggle("business-sensitivity", true);
    app.click("#download-sensitivity");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.match(csv, /^60\.25,true,/m);
    await app.click("#share");
    assert.match(copied, /carbonPrice=60\.25/);
    assert.doesNotMatch(copied, /sensitivity|prices=/);
    app.click("#save-scenario");
    assert.deepEqual(JSON.parse(app.raw).saved[0].input, state.business);
    app.click("#reset");
    assert.equal(app.disclosure("business-sensitivity").open, true);
    assert.match(app.node("#result-content").innerHTML, /6 illustrative prices/);
    assert.doesNotMatch(app.node("#result-content").innerHTML, /scope="row">60\.25</);
    app.runTimers();
  } finally { app.restore(); }
});

test("timing edits preserve valid results until repaired and flow through saving, sharing and CSV", async () => {
  let copied;
  const app = await appHarness(undefined, { writeText: async (text) => { copied = text; } });
  try {
    app.input("carbonPrice", 0);
    app.input("annualSavings", 60);
    app.input("investment", 100);
    app.input("horizonYears", 2);
    app.input("discountRate", 100);
    const valid = app.node("#result-content").innerHTML;
    assert.match(valid, /data-investment-result="npv">−\$55</);
    const stored = app.raw;
    for (const [key, bad, good] of [["horizonYears", 2.5, 2], ["discountRate", 101, 100]]) {
      app.input(key, bad);
      if (key === "horizonYears") assert.match(app.node("#form-error").textContent, /whole number of years from 1 to 30/);
      assert.equal(app.node("#download").disabled, true);
      assert.equal(app.node("#share").disabled, true);
      assert.equal(app.node("#save-scenario").disabled, true);
      assert.equal(app.node("#result-content").innerHTML, valid);
      assert.equal(app.raw, stored);
      app.input(key, good);
      assert.equal(app.node("#download").disabled, false);
    }
    app.click("#save-scenario");
    const saved = JSON.parse(app.raw).saved[0].input;
    assert.equal(saved.horizonYears, 2);
    assert.equal(saved.discountRate, 100);
    await app.click("#share");
    assert.match(copied, /horizonYears=2&discountRate=100/);
    app.click("#download");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.match(csv, /Net present value[^\r\n]*,-55/);
    app.runTimers();
    assert.match(app.node("#result-announcement").textContent, /over 2 years at 100 percent/);
    app.input("discountRate", 0.25);
    app.runTimers();
    assert.match(app.node("#result-announcement").textContent, /at 0.25 percent/);
  } finally { app.restore(); }
});

test("range labels track a draft while invalid fields keep the last valid result, then recover together", async () => {
  const app = await appHarness();
  try {
    app.input("revenue", "");
    app.input("carbonPrice", 200);
    assert.equal(app.writes.length, 0);
    assert.equal(app.node("#carbonPrice-value").textContent, "$200/t");
    assert.equal(
      app.node("#carbonPrice").getAttribute("aria-valuetext"),
      "$200/t",
    );
    assert.equal(app.node("#revenue").getAttribute("aria-invalid"), "true");
    assert.equal(
      app.node("#revenue").getAttribute("aria-describedby"),
      "form-error",
    );
    assert.equal(app.node("#result-status").hidden, false);
    assert.equal(app.node("#save-scenario").disabled, true);
    assert.ok(app.node("#result-content").innerHTML.includes("$15.8K"));
    app.input("revenue", 1000000);
    assert.equal(app.node("#result-status").hidden, true);
    assert.equal(app.node("#save-scenario").disabled, false);
    assert.equal(app.node("#revenue").getAttribute("aria-describedby"), null);
    assert.equal(JSON.parse(app.raw).business.carbonPrice, 200);
    assert.ok(app.node("#result-content").innerHTML.includes("$27K"));
    assert.equal(app.node("#carbonPrice-value").textContent, "$200/t");
  } finally {
    app.restore();
  }
});

test("real app keeps corrupted browser data until the explicit recovery action", async () => {
  const app = await appHarness("{unreadable saved session");
  try {
    app.input("revenue", 900000);
    app.click("#save-scenario");
    assert.equal(app.raw, "{unreadable saved session");
    assert.equal(app.writes.length, 0);
    assert.ok(app.node("#saved-content").innerHTML.includes("Scenario 1"));
    assert.ok(
      app
        .node("#storage-notice")
        .innerHTML.includes("Replace browser data with this session"),
    );
    app.click("#recover-storage");
    assert.equal(JSON.parse(app.raw).business.revenue, 900000);
    assert.equal(JSON.parse(app.raw).saved.length, 1);
    assert.equal(app.node("#storage-notice").innerHTML, "");
    assert.equal(document.activeElement, app.node("#reset"));
  } finally {
    app.restore();
  }
});

test("failed recovery preserves focus when the warning replaces its button", async () => {
  const app = await appHarness("{unreadable saved session");
  try {
    app.storage.setItem = () => {
      throw Error("Quota exceeded");
    };
    const previousButton = app.node("#recover-storage");
    previousButton.focus();
    app.click("#recover-storage");
    assert.notEqual(app.node("#recover-storage"), previousButton);
    assert.equal(document.activeElement, app.node("#recover-storage"));
    assert.equal(app.raw, "{unreadable saved session");
    assert.ok(app.node("#toast").textContent.includes("still unavailable"));
  } finally {
    app.restore();
  }
});

test("right arrow from an imported price advances to the next grid point", async () => {
  const app = await appHarness();
  try {
    const control = app.node("#carbonPrice");
    control.value = "50.1";
    control.dataset.previousValue = "50.1";
    control.step = "any";
    let prevented = false;
    app.node("#scenario-form").listeners.get("keydown")({
      target: control,
      key: "ArrowRight",
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.equal(control.value, "55");
    assert.equal(app.node("#carbonPrice-value").textContent, "$55/t");
    assert.equal(JSON.parse(app.raw).business.carbonPrice, 55);
  } finally {
    app.restore();
  }
});

test("an imported slider follows a native accessibility value change without keydown", async () => {
  const app = await appHarness();
  try {
    const control = app.node("#carbonPrice");
    control.dataset.previousValue = "50.1";
    control.step = "any";
    app.input("carbonPrice", 52.1);
    assert.equal(control.value, "55");
    assert.equal(app.node("#carbonPrice-value").textContent, "$55/t");
    assert.equal(JSON.parse(app.raw).business.carbonPrice, 55);
  } finally {
    app.restore();
  }
});

test("navigation cancels result announcements from the previous lab", async () => {
  const app = await appHarness();
  try {
    app.click("#save-scenario");
    assert.ok(app.node("#toast").textContent);
    app.navigate("#contribute");
    app.runTimers();
    assert.equal(app.node("#result-announcement").textContent, "");
    assert.equal(app.node("#toast").textContent, "");
    assert.equal(document.title, "Carbon Commons — Build together");
  } finally {
    app.restore();
  }
});

test("a delayed clipboard failure cannot steal focus or open a stale link after navigation", async () => {
  let reject;
  const clipboard = {
    writeText: () =>
      new Promise((resolve, fail) => {
        reject = fail;
      }),
  };
  const app = await appHarness(JSON.stringify(freshState()), clipboard);
  try {
    const pending = app.click("#share");
    app.navigate("#contribute");
    reject(Error("Clipboard permission denied"));
    await pending;
    assert.equal(app.appended.length, 0);
    assert.equal(document.title, "Carbon Commons — Build together");
  } finally {
    app.restore();
  }
});

test("clipboard fallback exposes a named copy field and Escape returns focus to the initiating action", async () => {
  const app = await appHarness(JSON.stringify(freshState()), {
    writeText: async () => {
      throw Error("Unavailable");
    },
  });
  try {
    await app.click("#share");
    assert.equal(app.appended.length, 1);
    const field = app.appended[0];
    assert.equal(field.getAttribute("aria-label"), "Scenario link");
    assert.match(
      field.value,
      /^https:\/\/example\.test\/carbon-commons\/#business\?/,
    );
    let prevented = false;
    field.listeners.get("keydown")({
      key: "Escape",
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.equal(app.appended.length, 0);
    assert.equal(document.activeElement, app.node("#share"));
  } finally {
    app.restore();
  }
});

test("tiny policy effects remain positive in results, comparison cards, bars and announcements", async () => {
  const state = freshState();
  state.policy.carbonPrice = 0.000001;
  const app = await appHarness(JSON.stringify(state), undefined, "#policy");
  try {
    const html = app.node("#result-content").innerHTML;
    assert.ok(html.includes('1.0e-7<span class="metric-unit">%</span>'));
    assert.ok(html.includes("&lt;0.01 t CO₂e / household / year"));
    assert.ok(html.includes('style="width:48%"'));
    app.click("#save-scenario");
    assert.ok(
      app
        .node("#saved-content")
        .innerHTML.includes("1.0e-7% modeled emissions cut"),
    );
    app.runTimers();
    assert.ok(
      app
        .node("#result-announcement")
        .textContent.includes("less than 0.1 percent modeled reduction"),
    );
  } finally {
    app.restore();
  }
});

test("tiny imported prices render without a numeric step that would sanitize the native control to zero", async () => {
  const state = freshState();
  state.policy.carbonPrice = 1e-8;
  state.policy.householdSize = 2.4;
  const app = await appHarness(JSON.stringify(state), undefined, "#policy");
  try {
    const markup = app.node("#app").innerHTML;
    const price = markup.match(/<input type="range" id="carbonPrice"[^>]+>/)[0];
    const household = markup.match(
      /<input type="range" id="householdSize"[^>]+>/,
    )[0];
    assert.ok(price.includes('step="any"'));
    assert.ok(price.includes('value="1e-8"'));
    assert.ok(household.includes('step="0.1"'));
  } finally {
    app.restore();
  }
});

test("saved comparison switches reference without persisting or losing focus", async () => {
  const state = freshState();
  state.saved = [
    { id: "base", name: "Base", mode: "business", input: { ...state.business } },
    { id: "alternative\r<id>\ud800", name: "Alternative", mode: "business", input: { ...state.business, annualSavings: 18000 } },
  ];
  const original = JSON.stringify(state);
  const app = await appHarness(original);
  try {
    assert.match(app.node("#comparison-content").innerHTML, /Change: \+6,000/);
    const old = app.node("#comparison-reference");
    old.focus();
    old.listeners.get("change")({ target: { value: "1" } });
    assert.match(app.node("#comparison-content").innerHTML, /Change: −6,000/);
    assert.match(app.node("#comparison-content").innerHTML, /value="1" selected/);
    assert.notEqual(app.node("#comparison-reference"), old);
    assert.equal(document.activeElement, app.node("#comparison-reference"));
    assert.deepEqual(app.writes, []);
    assert.equal(app.raw, original);
  } finally { app.restore(); }
});

test("comparison exports saved assumptions while an invalid draft blocks current-scenario export", async () => {
  const state = freshState();
  state.saved = [
    { id: "base", name: "Base", mode: "business", input: { ...state.business } },
    { id: "alternative", name: "Alternative", mode: "business", input: { ...state.business, annualSavings: 18000 } },
  ];
  const app = await appHarness(JSON.stringify(state));
  try {
    const savedMarkup = app.node("#comparison-content").innerHTML;
    app.input("revenue", "");
    app.input("carbonPrice", 200);
    assert.equal(app.node("#download").disabled, true);
    assert.equal(app.node("#download-comparison").disabled, false);
    assert.equal(app.node("#comparison-content").innerHTML, savedMarkup);
    app.click("#download-comparison");
    assert.equal(app.downloads[0].name, "carbon-commons-business-comparison.csv");
    const csv = await (await fetch(app.downloads[0].url)).text();
    assert.match(csv, /input\.carbonPrice[^\r\n]*,50,0,50,0/);
    assert.match(csv, /annualBenefit[^\r\n]*,15750,0,21750,6000/);
    assert.equal(app.writes.length, 0);
    app.runTimers();
  } finally { app.restore(); }
});

test("a second saved case enables comparison and lab references stay separate", async () => {
  const app = await appHarness();
  try {
    app.click("#save-scenario");
    assert.match(app.node("#comparison-content").innerHTML, /Save a second case/);
    app.input("annualSavings", 18000);
    app.click("#save-scenario");
    assert.match(app.node("#comparison-content").innerHTML, /Modeled outcomes/);
    app.node("#comparison-reference").listeners.get("change")({ target: { value: "1" } });
    app.navigate("#policy");
    assert.match(app.node("#saved-content").innerHTML, /A useful comparison starts/);
    app.navigate("#business");
    assert.match(app.node("#comparison-content").innerHTML, /value="1" selected/);
  } finally { app.restore(); }
});

test("a name blank after truncation is repaired without breaking comparison or replacing stored data", async () => {
  const state = freshState();
  state.saved = [
    { id: "one", name: " ".repeat(80) + "x", mode: "business", input: { ...state.business } },
    { id: "two", name: "Alternative", mode: "business", input: { ...state.business, annualSavings: 18000 } },
  ];
  const raw = JSON.stringify(state);
  const app = await appHarness(raw);
  try {
    assert.match(app.node("#comparison-content").innerHTML, /Case 1: Saved scenario/);
    app.node("#comparison-reference").listeners.get("change")({ target: { value: "1" } });
    assert.match(app.node("#comparison-content").innerHTML, /Change: −6,000/);
    assert.match(app.node("#storage-notice").innerHTML, /Automatic saving is paused/);
    assert.equal(app.raw, raw);
    assert.equal(app.writes.length, 0);
  } finally { app.restore(); }
});


test("hidden invalid assumptions are revealed and result shortcuts preserve the draft", async () => {
  const app = await appHarness();
  try {
    assert.equal(app.disclosure("business-context").open, false);
    assert.equal(app.disclosure("business-timing").open, false);
    const before = app.raw;
    const revenue = app.node("#revenue");
    revenue.focus();
    app.input("revenue", "");
    assert.equal(app.disclosure("business-context").open, true);
    assert.equal(document.activeElement, revenue, "Validation must not move typing focus");
    assert.equal(app.raw, before);
    assert.equal(app.node("#download").disabled, true);
    assert.equal(app.node("#result-status").hidden, false);
    app.click("#view-results");
    assert.equal(document.activeElement, app.node("#results-heading"));
    assert.equal(app.node("#revenue").value, "");
    assert.equal(app.raw, before);
    app.click("#edit-assumptions");
    assert.equal(document.activeElement, app.node("#assumptions-heading"));
    app.input("revenue", 1000000);
    const outer = { open: false, dataset: { disclosure: "outer-test" }, parentElement: null };
    app.disclosure("business-timing").parentElement = { closest: () => outer };
    app.input("horizonYears", 2.5);
    assert.equal(app.disclosure("business-timing").open, true);
    assert.equal(outer.open, true, "Every ancestor disclosure must be revealed");
    assert.equal(app.node("#download").disabled, true);
  } finally { app.restore(); }
});

test("disclosure preferences survive valid edits, reset and lab navigation without saving assumptions", async () => {
  const app = await appHarness();
  try {
    const original = app.raw;
    app.toggle("business-cashflow", true);
    app.toggle("business-context", true);
    assert.equal(app.raw, original);
    assert.equal(app.writes.length, 0);
    app.input("annualSavings", 18000);
    assert.equal(app.disclosure("business-cashflow").open, true);
    app.toggle("business-cashflow", false);
    app.input("annualSavings", 19000);
    assert.equal(app.disclosure("business-cashflow").open, false);
    app.toggle("business-cashflow", true);
    app.click("#reset");
    assert.equal(app.disclosure("business-cashflow").open, true);
    assert.equal(app.disclosure("business-context").open, true);
    app.navigate("#policy");
    assert.equal(app.disclosure("policy-assumptions").open, false);
    app.toggle("policy-assumptions", true);
    const written = app.writes.length;
    app.navigate("#business");
    assert.equal(app.disclosure("business-cashflow").open, true);
    assert.equal(app.disclosure("business-context").open, true);
    app.navigate("#policy");
    assert.equal(app.disclosure("policy-assumptions").open, true);
    assert.equal(app.writes.length, written, "Navigation and disclosure choices do not persist");
  } finally { app.restore(); }
});

test("comparison assumption disclosure survives reference changes and new saved cases", async () => {
  const state = freshState();
  state.saved = [
    { id: "base", name: "Base", mode: "business", input: { ...state.business } },
    { id: "longer", name: "Longer", mode: "business", input: { ...state.business, horizonYears: 10, discountRate: 5 } },
  ];
  const original = JSON.stringify(state);
  const app = await appHarness(original);
  try {
    const cards = app.node("#saved-content").innerHTML;
    assert.match(cards, /5 years · 0% real rate/);
    assert.match(cards, /10 years · 5% real rate/);
    assert.equal((cards.match(/net present value/g) || []).length, 2);
    assert.equal(app.disclosure("business-comparison-assumptions").open, false);
    app.toggle("business-comparison-assumptions", true);
    app.node("#comparison-reference").listeners.get("change")({ target: { value: "1" } });
    assert.equal(app.disclosure("business-comparison-assumptions").open, true);
    assert.equal(document.activeElement, app.node("#comparison-reference"));
    assert.equal(app.raw, original);
    app.input("annualSavings", 18000);
    app.click("#save-scenario");
    assert.equal(app.disclosure("business-comparison-assumptions").open, true);
    assert.equal(JSON.parse(app.raw).saved.length, 3);
  } finally { app.restore(); }
});


test("policy scope remains visible before every optional result disclosure", async () => {
  const app = await appHarness(JSON.stringify(freshState()), undefined, "#policy");
  try {
    const html = app.node("#result-content").innerHTML;
    assert.match(html, /class="policy-scope">Direct transfers only/);
    assert.match(html, /prices, employment, abatement costs and welfare are excluded/);
    assert.match(html, /retained funds have no modeled emissions benefit/);
    assert.ok(html.indexOf('class="policy-scope"') < html.indexOf("<details"));
  } finally { app.restore(); }
});

test("signed operating changes persist and export while invalid drafts preserve the last valid loss", async () => {
  const app = await appHarness();
  const actions = ["#save-scenario", "#download", "#download-report", "#share", "#download-sensitivity"];
  try {
    assert.match(app.node("#app").innerHTML, /<label for="annualSavings">Yearly operating change<\/label>/);
    assert.match(app.node("#app").innerHTML, /id="annualSavings"[^>]*min="-1000000000000"/);
    assert.match(app.node("#app").innerHTML, /aria-describedby="annualSavings-help"/);
    assert.match(app.node("#app").innerHTML, /Net savings \(\+\) or added costs \(−\), excluding carbon charges/);
    app.input("annualSavings", -5000);
    assert.equal(JSON.parse(app.raw).business.annualSavings, -5000);
    assert.match(app.node("#result-content").innerHTML, /data-investment-result="npv">−\$56,250</);
    assert.match(app.node("#result-content").innerHTML, /Annual net cash effect/);
    assert.match(app.node("#result-content").innerHTML, /No payback with a nonpositive yearly cash effect/);
    for (const action of actions) assert.equal(app.node(action).disabled, false, action);
    app.runTimers();
    assert.match(app.node("#result-announcement").textContent, /Annual net cash effect -\$1,250/);
    app.click("#save-scenario");
    assert.match(app.node("#saved-content").innerHTML, /No payback \(nonpositive yearly effect\)/);
    app.click("#download");
    const csv = await (await fetch(app.downloads.at(-1).url)).text();
    assert.match(csv, /Annual operating change: savings \(\+\) or added costs \(-\) excluding carbon charge \(USD\/year\),-5000\r\n/);
    assert.match(csv, /Annual net cash effect \(USD\/year\),-1250\r\n/);
    app.click("#download-report");
    const report = await (await fetch(app.downloads.at(-1).url)).text();
    assert.equal(report, scenarioReportHTML("business", JSON.parse(app.raw).business));
    const previous = app.raw;
    const results = app.node("#result-content").innerHTML;
    const downloads = app.downloads.length;
    app.input("annualSavings", -1000000000001);
    assert.equal(app.raw, previous);
    assert.equal(app.node("#result-content").innerHTML, results);
    assert.equal(app.node("#result-status").hidden, false);
    for (const action of actions) assert.equal(app.node(action).disabled, true, action);
    app.click("#download-report");
    app.click("#download-sensitivity");
    assert.equal(app.downloads.length, downloads);
    app.input("annualSavings", -3750);
    assert.equal(JSON.parse(app.raw).business.annualSavings, -3750);
    assert.match(app.node("#result-content").innerHTML, /data-investment-result="npv">−\$50,000</);
    for (const action of actions) assert.equal(app.node(action).disabled, false, action);
    app.input("annualSavings", 0);
    assert.equal(JSON.parse(app.raw).business.annualSavings, 0);
    assert.match(app.node("#result-content").innerHTML, /data-investment-result="npv">−\$31,250</);
  } finally { app.restore(); }
});
