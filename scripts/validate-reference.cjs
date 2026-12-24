'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {validWorkedExample, duplicateEvidence, removedRecords} = require('./reference-evidence.cjs');
const root = path.resolve(__dirname, '..');
// Legacy exceptions are narrowly scoped to known IDs and missing fields; no technical status is upgraded.
const legacy = {};
// One owner-directed scope change. Only the exact pre-retirement register may
// transition, and only to its unchanged non-HVAC records, in the same order.
const retired = new Set([
  'P5-001-hydronic-sensible-heat-rate',
  'P5-M-05-actual-id-flow-velocity',
  'P5-M-06-darcy-straight-pipe-head',
  'caleffi-142261a-setting-cv-component-head-2023',
  'P5-M-11-condensate-flash-mass-fraction',
  'P5-M-12-cooling-tower-range-approach',
  'P5-M-06-parallel-branch-common-head',
]);
function migrationBase(previous, current, baseSha) {
  if (baseSha !== '6ed0254a3c2842bd6efb7ff1f9ac0da449081460' ||
      previous.domain !== 'fabrication') return previous;
  const records = previous.records.filter(record => !retired.has(record.id));
  const expected = {...previous, records};
  if (records.length !== previous.records.length - retired.size ||
      !require('node:util').isDeepStrictEqual(current, expected)) return previous;
  return expected;
}
function validate(docs,html,sw,legacy,baseDocs={}){
 const errors=[],warnings=[],seen=new Set();let count=0;
 const nonblank=v=>typeof v==="string"&&v.trim().length>0;
 const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const populated=v=>nonblank(v)||(v!==null&&typeof v==="object"&&Object.keys(v).length>0);
 for(const domain of ["settings","procedures","fabrication","codes"]){
 const doc=docs[domain];if(!doc||doc.schemaVersion!==1||doc.domain!==domain||!Array.isArray(doc.records)||!Array.isArray(doc.backlog)){errors.push(domain+": invalid register structure");continue;}
 errors.push(...duplicateEvidence(doc.records));
 if(domain==='fabrication' && doc.records.some(r=>retired.has(r?.id) || /^P5-/.test(r?.id) || /P5-M-/.test(r?.roadmapId)))
   errors.push('retired mechanical record in fabrication');
 if (baseDocs[domain]) errors.push(...removedRecords(baseDocs[domain], doc));
 for(const r of doc.records){count++;if(!r||typeof r!=="object"||Array.isArray(r)){errors.push(domain+": invalid record");continue;}
 const id=r.id, label=domain+"/"+id;
 if(!nonblank(id)||!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id))errors.push(label+": invalid ID");
 if(seen.has(id))errors.push(label+": duplicate ID");seen.add(id);
 for(const k of ["sourceUrl","section","edition","verifiedOn","verificationStatus","limitations"])if(!nonblank(r[k]))errors.push(label+": missing "+k);
 if(!/^https?:\/\/[^\s/]+\.[^\s/]+(?:[/?#][^\s]*)?$/i.test(r.sourceUrl||""))errors.push(label+": invalid source URL");
 if(!date(r.verifiedOn))errors.push(label+": invalid verification date");
 for(const k of ["accessedOn","applicability","units"]){if(r[k]===undefined){if(Object.hasOwn(legacy,id)&&legacy[id].includes(k))warnings.push(label+": legacy missing "+k);else errors.push(label+": missing "+k);}else if(k==="accessedOn"?!date(r[k]):!populated(r[k]))errors.push(label+": invalid "+k);}
 if(date(r.accessedOn)&&date(r.verifiedOn)&&r.accessedOn>r.verifiedOn)errors.push(label+": access date after verification date");
 if(nonblank(r.verificationStatus)&&!/^(source-checked(?:; original tables visually checked)?|independently validated|pending|unverified|blocked)$/i.test(r.verificationStatus))errors.push(label+": unrecognized verification status");
 for(const k of ["tests","workedTests"])if(r[k]!==undefined&&(!Array.isArray(r[k])||!r[k].length))errors.push(label+": invalid "+k);
 if(/^independently validated$/i.test(r.verificationStatus||"")&&(!populated(r.readiness)||!(r.tests?.length||r.workedTests?.length)))errors.push(label+": independent validation requires readiness and worked evidence");
 if (/^independently validated$/i.test(r.verificationStatus || '')) {
   const examples = [r.tests, r.workedTests].filter(Array.isArray).flat();
   if (examples.some(example => !validWorkedExample(r, example))) errors.push(label + ': failed or incomplete worked example');
 }
 }
 }
 const versions=[...html.matchAll(/\bv(\d+)\.(\d+)\b/g)].map(m=>m[1]+m[2]);
 const cache=[...sw.matchAll(/\bconst\s+C\s*=\s*['"]trades-v(\d+)['"]/g)].map(m=>m[1]);
 if(!versions.length||cache.length!==1||versions.some(v=>v!==cache[0]))errors.push("Application/cache version mismatch or missing version");
 return {errors,warnings,count,version:cache[0]};
}
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const docs = Object.fromEntries(['settings','procedures','fabrication','codes'].map(d=>[d,JSON.parse(read('knowledge/'+d+'.json'))]));
const html=read('index.html'), sw=read('sw.js');
const baseDocs = {};
// CI supplies the PR base or previous push SHA. Local working trees compare to HEAD by default.
const base = process.env.REFERENCE_BASE || 'HEAD';
if (!/^(HEAD|[0-9a-f]{40})$/.test(base)) throw Error('Invalid reference base');
for (const domain of Object.keys(docs)) {
  const blob = base + ':knowledge/' + domain + '.json';
  const options = {cwd: root, encoding: 'utf8'};
  const bytes = Number(execFileSync('git', ['cat-file', '-s', blob], options).trim());
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw Error('Invalid register blob size: '+blob);
  // Git's stdout can exceed Node's default buffer as the registers grow.
  const previous = execFileSync('git', ['cat-file', 'blob', blob], {
    ...options, maxBuffer: Math.max(1024 * 1024, bytes + 1),
  });
  baseDocs[domain] = JSON.parse(previous);
}
const baseSha = execFileSync('git',['rev-parse',base],{cwd:root,encoding:'utf8'}).trim();
baseDocs.fabrication = migrationBase(baseDocs.fabrication,docs.fabrication,baseSha);
const result=validate(docs,html,sw,legacy,baseDocs);
for(const w of result.warnings) console.warn('LEGACY GAP: '+w);
for(const e of result.errors) console.error('ERROR: '+e);
console.log('Validated '+result.count+' records; cache v'+result.version+'; '+result.warnings.length+' legacy gaps; '+result.errors.length+' errors. Structural checks do not establish technical validity.');
if(result.errors.length)process.exit(1);
// Mutation tests exercise the production validator without changing tracked data.
const mutations=[
['duplicate ID',d=>{d.settings.records.push(d.settings.records[0]);},'duplicate ID'],
['missing source',d=>{delete d.settings.records[0].sourceUrl;},'missing sourceUrl'],
['invalid date',d=>{d.settings.records[0].verifiedOn='2026-02-30';},'invalid verification date'],
['new incomplete record',d=>{const r={...d.settings.records[0],id:'validator-test-new'};delete r.applicability;d.settings.records.push(r);},'validator-test-new: missing applicability'],
['version mismatch',()=>{},'version mismatch',true],
['schema mismatch',d=>{d.codes.schemaVersion=2;},'invalid register structure'],
['invalid independent claim',d=>{d.settings.records[0].verificationStatus='independently validated';delete d.settings.records[0].readiness;delete d.settings.records[0].tests;delete d.settings.records[0].workedTests;},'independent validation requires'],
['empty units',d=>{d.settings.records[0].units={};},'invalid units']];
const offsetId = 'P3-rolling-offset-navy';
const offset = data => data.fabrication.records.find(record => record.id === offsetId);
mutations.push(
  ['copied evidence under new ID', d => d.fabrication.records.push({...offset(d), id:'copied-evidence'}), 'duplicate evidence'],
  ['blank example', d => { offset(d).tests = [{}]; }, 'failed or incomplete worked example'],
  ['failed example', d => { offset(d).tests[0].passed = false; }, 'failed or incomplete worked example'],
  ['tenfold travel error', d => { offset(d).tests[0].travel *= 10; }, 'failed or incomplete worked example'],
  ['deleted record', d => { d.fabrication.records = d.fabrication.records.filter(r => r.id !== offsetId); }, 'removed record'],
  ['retired data reintroduced', d => d.fabrication.records.push({...offset(d),id:'P5-M-99'}), 'retired mechanical record'],
  ['retired scope on a renamed record', d => {offset(d).roadmapId='P5-M-06';}, 'retired mechanical record']
);
// Repaired fields must fail if removed again.
for(const [id,field] of [["lanl-2015-fosc-8-a1-r0","accessedOn"],["lanl-2015-fosc-8-a1-r0","applicability"],["lanl-2015-fosc-8-a1-r0","units"],["cfr192225","accessedOn"],["cfr192225","applicability"],["cfr192225","units"],["cfr1927-api1104-e21","accessedOn"],["cfr192241-weld-inspection","accessedOn"],["esab-ds7100ultra-2016-045-gas-ranges","applicability"],["nr233-ca","accessedOn"],["nr233-ca","applicability"],["esab-ds7100ultra-ca-co2-deposition","applicability"],["esab-corebright308l-332-ttw","applicability"],["navy-offset","accessedOn"],["navy-offset","applicability"],["navy-miter","accessedOn"],["navy-miter","applicability"],["navy-miter","units"],["P3-rolling-offset-navy","accessedOn"],["P3-001-b36-nps2-40-80","accessedOn"]]) {
  mutations.push(['retired exception '+id+' '+field,d=>{const r=Object.values(d).flatMap(x=>x.records).find(x=>x.id===id);delete r[field];},id+': missing '+field]);
}
let passed=0;
for(const [name,change,expected,version] of mutations){const d=JSON.parse(JSON.stringify(docs));change(d);const r=validate(d,html,version?sw.replace(/trades-v\d+/,'trades-v0'):sw,legacy,docs);if(r.errors.some(e=>e.includes(expected))){passed++;console.log('PASS '+name);}else{console.error('FAIL '+name);process.exitCode=1;}}
console.log(passed+'/'+mutations.length+' validator mutation tests passed');
