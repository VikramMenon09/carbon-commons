/** Portable input snapshots, not stored results or executable configuration. */
import { defaults, validateInput } from "./state.js";
import { APP_VERSION } from "./version.js";

export const MAX_SCENARIO_FILE_BYTES = 32768;
const FORMAT = "carbon-commons-scenarios";
const RECORD_KEYS = ["mode", "name", "input"];
const ENVELOPE_KEYS = ["format", "schemaVersion", "appVersion", "scenarios"];
const MAX_TEXT_LENGTH = 80;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function dataObject(value, expectedKeys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Invalid ${label}: expected an object.`);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null)
    throw new Error(`Invalid ${label}: expected a plain data object.`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (
    keys.length !== expectedKeys.length ||
    keys.some((key) =>
      !expectedKeys.includes(key) || !descriptors[key].enumerable ||
      !Object.hasOwn(descriptors[key], "value"),
    )
  ) throw new Error(`Invalid ${label}: fields must match the file schema exactly.`);
}

function validUnicode(value) {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(++index);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

function metadataText(value, label) {
  if (typeof value !== "string" || !value.trim() ||
      value.length > MAX_TEXT_LENGTH || !validUnicode(value))
    throw new Error(`Invalid ${label}: use nonblank Unicode text of at most 80 characters.`);
}

function recordsArray(records) {
  if (!Array.isArray(records) || records.length < 1 || records.length > 6)
    throw new Error("A scenario file must contain between 1 and 6 cases.");
  const keys = Reflect.ownKeys(records);
  const allowed = ["length", ...Array.from({ length: records.length }, (_, index) => String(index))];
  if (keys.length !== records.length + 1 ||
      keys.some((key) => !allowed.includes(key)))
    throw new Error("Scenario cases must be a complete array without extra fields.");
  for (let index = 0; index < records.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(records, String(index));
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value"))
      throw new Error("Scenario cases must contain data records, not accessors.");
  }
}

function normalizeRecords(records, allowId) {
  recordsArray(records);
  const counts = { business: 0, policy: 0 };
  const result = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    const hasId = allowId && record && Object.hasOwn(record, "id");
    dataObject(record, hasId ? [...RECORD_KEYS, "id"] : RECORD_KEYS, "scenario record");
    if (record.mode !== "business" && record.mode !== "policy")
      throw new Error("A scenario must use the business or policy lab.");
    if (++counts[record.mode] > 3)
      throw new Error("A scenario file can contain at most 3 cases per lab.");
    metadataText(record.name, "scenario name");
    if (hasId) metadataText(record.id, "saved scenario identifier");
    dataObject(record.input, Object.keys(defaults[record.mode]), "scenario inputs");
    // validateInput requires every current field, checks finite numbers and
    // delegates numeric limits to the unchanged domain models. No legacy fill.
    const input = validateInput(record.mode, record.input);
    result.push({ mode: record.mode, name: record.name, input });
  }
  return result;
}

/** Return independent, complete portable records; do not repair or salvage. */
export function validateScenarioRecords(records) {
  return normalizeRecords(records, false);
}

function boundedText(text) {
  if (typeof text !== "string") throw new Error("Read the scenario file as JSON text.");
  // Every UTF-16 code unit requires at least one UTF-8 byte. This cheap first
  // bound avoids encoding an arbitrarily large caller-supplied string.
  if (text.length > MAX_SCENARIO_FILE_BYTES ||
      new TextEncoder().encode(text).length > MAX_SCENARIO_FILE_BYTES)
    throw new Error("The scenario file exceeds the 32,768-byte limit.");
}

function checkJSONTokens(text) {
  // Native JSON.parse has already checked syntax. This bounded, iterative
  // token walk checks object-member identity, including escaped aliases,
  // nesting and nonzero-number underflow. Native JSON owns the grammar and
  // Number interpretation; there is no alternate recursive parser.
  const stack = [];
  for (let index = 0; index < text.length;) {
    const token = text[index];
    if (token === "{") {
      stack.push(new Set());
      index++;
    } else if (token === "[") {
      stack.push(null);
      index++;
    } else if (token === "}" || token === "]") {
      stack.pop();
      index++;
    } else if (token === '"') {
      const start = index++;
      while (text[index] !== '"') {
        index += text[index] === "\\" ? 2 : 1;
      }
      index++;
      let next = index;
      while (/\s/.test(text[next] ?? "")) next++;
      if (text[next] === ":") {
        const key = JSON.parse(text.slice(start, index));
        const members = stack.at(-1);
        if (members.has(key)) throw new Error("The scenario file contains a duplicate JSON field.");
        members.add(key);
      }
    } else if (token === "-" || /[0-9]/.test(token)) {
      const start = index++;
      while (/[0-9eE+.-]/.test(text[index] ?? "")) index++;
      const literal = text.slice(start, index);
      if (Number(literal) === 0 && /[1-9]/.test(literal.split(/[eE]/, 1)[0]))
        throw new Error("A nonzero scenario number is too small for JavaScript to represent.");
    } else index++;
    // Envelope -> scenarios array -> record -> numeric input object is the
    // deepest valid shape. Any deeper container is outside this contract.
    if (stack.length > 4) throw new Error("The scenario file has unsupported nested data.");
  }
}

function validVersion(version) {
  if (typeof version !== "string" || version.length > MAX_TEXT_LENGTH) return false;
  const match = SEMVER.exec(version);
  return Boolean(match) && match[0] === version && (!match[4] || match[4].split(".").every(
    (part) => !/^[0-9]+$/.test(part) || part === "0" || !part.startsWith("0"),
  ));
}

export function parseScenarioFile(text) {
  boundedText(text);
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    throw new Error("The scenario file is not valid JSON.");
  }
  checkJSONTokens(text);
  dataObject(envelope, ENVELOPE_KEYS, "scenario file");
  if (envelope.format !== FORMAT || envelope.schemaVersion !== 1)
    throw new Error("Unsupported scenario file format or schema version.");
  if (!validVersion(envelope.appVersion))
    throw new Error("The source app version must be bounded semantic-version metadata.");
  return {
    format: FORMAT, schemaVersion: 1, appVersion: envelope.appVersion,
    scenarios: validateScenarioRecords(envelope.scenarios),
  };
}

/** Export all saved inputs, deliberately omitting browser-local identifiers. */
export function serializeScenarioFile(savedRecords) {
  const scenarios = normalizeRecords(savedRecords, true);
  const text = `${JSON.stringify({
    format: FORMAT, schemaVersion: 1, appVersion: APP_VERSION, scenarios,
  }, null, 2)}\n`;
  boundedText(text);
  return text;
}
