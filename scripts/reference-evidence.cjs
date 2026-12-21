'use strict';
const {isDeepStrictEqual} = require('node:util');

function close(actual, expected) {
  return Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected));
}

function offsetCheck(t) {
  if (!['mm', 'in'].includes(t.units) || !(t.rise >= 0 && t.roll >= 0 && t.angle > 0 && t.angle <= 90)) return false;
  const offset = Math.hypot(t.rise, t.roll);
  const angle = t.angle * Math.PI / 180;
  return offset > 0 && close(t.trueOffset, offset) && close(t.travel, offset / Math.sin(angle)) &&
    close(t.advance, offset / Math.tan(angle));
}

function yCutbackCheck(t) {
  if (!Number.isFinite(t.outsideDiameter) || !(t.outsideDiameter > 0) ||
      !(t.openAngle > 0 && t.openAngle < 180) || !['in', 'mm'].includes(t.unit)) return false;
  const angle = t.openAngle * Math.PI / 180;
  const radius = t.outsideDiameter / 2;
  // Project the calculated wall intersection onto the adjacent pipe's inward normal.
  return close(t.actual, t.expected) && close(t.actual * Math.sin(angle) - radius * Math.cos(angle), radius);
}

const checks = new Map([
  ['P4-001-navy-equal-od-y-cutback', yCutbackCheck],
  ['P3-rolling-offset-navy', offsetCheck],
]);

function validWorkedExample(record, example) {
  if (!example || typeof example !== 'object' || Array.isArray(example)) return false;
  if (['passed','pass'].some(key => key in example && example[key] !== true)) return false;
  const specific = checks.get(record.id);
  if (specific) return specific(example);
  // Generic records can supply an explicit expectation and an independently obtained outcome.
  if (!Object.hasOwn(example, 'expected') || !Object.hasOwn(example, 'actual')) return false;
  if (typeof example.expected === 'number') return close(example.actual, example.expected);
  return typeof example.expected === 'string' && example.expected.trim() !== '' &&
    example.actual === example.expected;
}

function duplicateEvidence(records) {
  const seen = [];
  const errors = [];
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    const {id, accessedOn, verifiedOn, verificationStatus, readiness, roadmapId, ...evidence} = record;
    const duplicate = seen.find(prior => isDeepStrictEqual(prior.evidence, evidence));
    if (duplicate) errors.push(id + ': duplicate evidence from ' + duplicate.id);
    else seen.push({id, evidence});
  }
  return errors;
}

function removedRecords(base, current) {
  const ids = new Set(current.records.map(record => record?.id));
  return base.records.filter(record => !ids.has(record.id)).map(record => 'removed record: ' + record.id);
}
module.exports = {validWorkedExample, duplicateEvidence, removedRecords};
