'use strict';
const {isDeepStrictEqual} = require('node:util');

function close(actual, expected) {
  return Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected));
}

function velocityCheck(t) {
  if (!(t.idIn > 0) || !Number.isFinite(t.idIn) || !(t.gpm >= 0) || !Number.isFinite(t.gpm)) return false;
  const area = Math.PI * (t.idIn * 0.0254 / 2) ** 2;
  const fps = t.gpm * 0.003785411784 / (60 * area * 0.3048);
  const flow = t.velocityFtS * 0.3048 * area * 60 / 0.003785411784;
  return close(t.velocityFtS, fps) && close(t.independentFtS, fps) && close(t.inverseGpm, flow);
}

function offsetCheck(t) {
  if (!['mm', 'in'].includes(t.units) || !(t.rise >= 0 && t.roll >= 0 && t.angle > 0 && t.angle <= 90)) return false;
  const offset = Math.hypot(t.rise, t.roll);
  const angle = t.angle * Math.PI / 180;
  return offset > 0 && close(t.trueOffset, offset) && close(t.travel, offset / Math.sin(angle)) &&
    close(t.advance, offset / Math.tan(angle));
}

function heatCheck(t) {
  if ('flow' in t || 'gpm' in t) {
    const flow = t.flow ?? t.gpm;
    if (![flow, t.deltaF, t.density, t.cp].every(Number.isFinite) ||
        flow < 0 || t.deltaF < 0 || t.density <= 0 || t.cp <= 0) return false;
    const factor = flow * t.deltaF * t.density * t.cp;
    const exact = factor * 60 * 231 / 1728;
    if ('flow' in t) return close(t.actual, exact) && close(t.expected, exact);
    const rounded = factor * 8.01;
    return close(t.actual, rounded) && close(t.independent, exact) &&
      close(t.relativeDifference, exact ? Math.abs(exact - rounded) / exact : 0);
  }
  // The archived inverse and round-trip examples use the same 100,000 Btu/h load.
  const values = {
    'Taco TD10 formula 1 example': t.loadBtuH / (500 * t.deltaF),
    'Taco TD10 water approximation, example 1': 100000 / (500 * 20),
    'exact inverse vs mass balance': 100000 / (60 * 231 / 1728 * 62.4 * 20),
    'inverse exact mass balance': 100000 / (60 * 231 / 1728 * 62.4 * 20),
    'exact forward round trip': 100000
  };
  return close(t.actual, values[t.check]) && close(t.expected, values[t.check]);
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
  ['P5-001-hydronic-sensible-heat-rate', heatCheck],
  ['P5-M-05-actual-id-flow-velocity', velocityCheck]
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
