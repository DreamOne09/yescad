import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readDXF,reviseDXF,draft,inspectRouting} from './engine.mjs';
import {issuesCSV} from './audit.js';
import {dxfSession} from './dxf-agent.mjs';

const read=n=>readFileSync(new URL('examples/'+n+'.dxf',import.meta.url),'utf8');
const audit=readDXF(read('audit')),source=read('conflict'),doc=readDXF(source);
const roles=[{layer:'X13',role:'solid'}];
const repair=(d,opts={},prior)=>reviseDXF(draft,d,'Check and fix wiring conflicts.',undefined,prior,opts);
const points=(d,ref)=>d.entities.find(e=>e.ref===ref).coords.map(p=>[p.x,p.y]);
test('the fourth clash, a missing coincidence and unsupported wire are all visible',()=>{
  const r=inspectRouting(audit);
  assert.equal(r.conflicts.length,4);
  assert.equal(r.issues.length,6);
  assert.deepEqual(r.issues[3].at,[7440,1500]);
  assert.equal(r.issues[3].label,'P04');
  assert.equal(r.issues[3].repairRef,'E24');
  assert.equal(r.issues[4].label,'P05');
  assert.equal(r.issues[4].status,'review');
  assert.equal(r.issues[5].reason,'ARC');
  assert.deepEqual(r.unclassified,[{layer:'X13',count:1}]);
  assert.equal(issuesCSV(r).trim().split('\r\n').length,7);
});
test('a targeted repair changes just the selected run and leaves other issues open',()=>{
  const a=repair(audit,{repairRef:'E24'}),after=readDXF(a.state.text);
  const list=a.summary.routing.issues;
  assert.equal(a.summary.routing.conflicts.length,3);
  assert.equal(list[3].status,'fixed');
  assert.equal(list[3].id,inspectRouting(audit).issues[3].id);
  assert.equal(list[3].gapMm,51);
  for(const ref of ['E6','E12','E18','E27'])assert.deepEqual(points(after,ref),points(audit,ref));
  assert.deepEqual(a.summary.wires.map(w=>w.ref),['E24']);
  assert.throws(()=>repair(after,{repairRef:'E24'}),/current conflict/);
  assert.throws(()=>repair(audit,{repairRef:'E24',routing:'all'}),/no other edits/);
  assert.throws(()=>repair(audit,{repairRef:'E22'}),/current conflict/);
  assert.equal(a.files['issues.csv'],issuesCSV(a.summary.routing));
  assert.ok(!a.files['drawing.svg'].includes('data-pin'));
});
test('custom roles add the fifth clash without changing the layer or snapping P05',()=>{
  const r=inspectRouting(audit,50,roles);
  assert.equal(r.conflicts.length,5);
  const a=repair(audit,{layerRoles:roles}),after=readDXF(a.state.text);
  assert.equal(a.summary.wires.length,4);
  assert.equal(a.summary.routing.issues.filter(x=>x.status==='fixed').length,5);
  assert.deepEqual(inspectRouting(after,50,roles).conflicts,[]);
  assert.deepEqual(after.counts,audit.counts);
  assert.deepEqual(points(after,'E27'),points(audit,'E27'));
  assert.match(a.files['issues.csv'],/"no-endpoint\/E27","review"/);
  assert.match(a.files['issues.csv'],/"unchecked\/E28","skipped"/);
  assert.equal(a.files['issues.csv'].trim().split('\r\n').length,8);
  const b=repair(after,{clearanceMm:125},a.state);
  assert.deepEqual(b.summary.routing.layerRoles,roles);
  assert.equal(b.summary.routing.detected.length,5);
});
test('a renamed column is visible in coverage, and assignment restores the check',()=>{
  const d=readDXF(source.replaceAll('S-COLUMN','X13'));
  assert.equal(inspectRouting(d).conflicts.length,0);
  assert.ok(inspectRouting(d).unclassified.some(c=>c.layer==='X13'));
  assert.equal(inspectRouting(d,50,roles).conflicts.length,1);
  for(const bad of [[...roles,...roles],[{layer:'E-WIRE',role:'solid'}],[{layer:'X13',role:'skip'}]])
    assert.throws(()=>inspectRouting(d,50,bad),/unclassified/);
});
test('custom wires follow exact terminal moves in both languages',()=>{
  const d=readDXF(read('routing').replaceAll('E-WIRE','EL-CU9'));
  const layerRoles=[{layer:'EL-CU9',role:'wire'}];
  const edit=s=>reviseDXF(draft,d,s,undefined,undefined,{layerRoles});
  const a=edit('Move P03 left 160 cm and check and fix wiring conflicts.');
  assert.deepEqual(edit('把 P03 往左移 160 公分，檢查並修正整張圖的配線。').archive,a.archive);
  assert.equal(a.summary.wires[0].layer,'EL-CU9');
  assert.equal(a.summary.wires[0].afterMm,7600);
  assert.deepEqual(repair(doc).archive,reviseDXF(draft,doc,'請幫我修好這張圖的配線衝突').archive);
});
test('a changed margin reports a real 74 mm shortfall and rechecks new geometry',()=>{
  const first=repair(doc),d=readDXF(first.state.text);
  const id=first.summary.routing.issues[0].id;
  assert.deepEqual(first.summary.routing.issues[0].at,[6850,4220]);
  const checked=inspectRouting(d,125).issues[0];
  assert.equal(checked.id,id);assert.equal(125-checked.gapMm,74);
  assert.equal(checked.label,'P03');
  const second=repair(d,{clearanceMm:125},first.state);
  const row=second.summary.routing.issues[0];
  assert.deepEqual([row.id,row.status,row.beforeMm,row.gapMm],[id,'fixed',51,126]);
  assert.deepEqual(second.summary.wires[0].after.at(-1),[6850,5200]);
});
test('the check token expires when layer roles change and after a successful edit',()=>{
  const call=dxfSession(),first=call('read_dxf',{text:audit.text});
  const second=call('read_dxf',{document:first.document,layerRoles:roles});
  assert.equal(second.routing.conflicts.length,5);
  const run=document=>call('revise_dxf',{document,brief:'Fix this wire only',repairRef:'E24'});
  assert.throws(()=>run(first.document),/changed/);
  const a=run(second.document);
  assert.equal(a.summary.routing.conflicts.length,3);
  assert.deepEqual(a.summary.routing.layerRoles,roles);
  assert.throws(()=>run(second.document),/changed/);
  assert.throws(()=>call('revise_dxf',{text:audit.text,brief:'Fix this',repairRef:'E24'}),/token/);
});
test('CSV escapes hostile layers and keeps real XY measurements in source units',()=>{
  const layer='=HYPERLINK("a")',d=readDXF(source.replaceAll('S-COLUMN',layer));
  const a=inspectRouting(d,50,[{layer,role:'solid'}]);
  assert.ok(issuesCSV(a).includes('"\'=HYPERLINK(""a"")"'));
  assert.ok(issuesCSV(a).includes('6850,4220,"mm",50'));
});
test('diagonal gap is the closest point to the actual envelope in millimetres',()=>{
  const d=readDXF('0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nE-WIRE\n10\n0\n20\n0\n11\n20\n21\n20\n0\nLINE\n8\nWALL\n10\n12\n20\n8\n11\n12\n21\n6\n0\nENDSEC\n0\nEOF\n','cm');
  const issue=inspectRouting(d,30).issues[0];
  assert.deepEqual(issue.at,[10,10]);
  assert.ok(Math.abs(issue.gapMm-Math.sqrt(800))<1e-6);
});
