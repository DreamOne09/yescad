import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {draft,readDXF,reviseDXF,inspectRouting} from './engine.mjs';
import {dxfSession} from './dxf-agent.mjs';

const load=name=>readFileSync(new URL('examples/'+name+'.dxf',import.meta.url),'utf8');
const source=load('routing'),input=readDXF(source);
const clash=readDXF(load('conflict'));
const draw=(body,unit='mm',version='AC1024')=>readDXF(
  '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\n'+version+'\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'+body+'0\nENDSEC\n0\nEOF\n',unit);
const line=(x,y,u,v,layer='E-WIRE',extra='')=>
  '0\nLINE\n'+extra+'8\n'+layer+'\n100\nAcDbLine\n10\n'+x+'\n20\n'+y+'\n30\n0\n11\n'+u+'\n21\n'+v+'\n31\n0\n';
const segment=(...args)=>line(...args).replace('100\nAcDbLine\n','');
const horizontal=segment(0,0,1000,0);
const post=segment(500,-110,500,150,'A-WALL');
const repair=(doc,clearanceMm=50)=>reviseDXF(draft,doc,'Fix wiring',undefined,undefined,{clearanceMm});
const shift=(clearanceMm=50)=>reviseDXF(draft,input,'Move P03 left 160 cm.',undefined,undefined,{clearanceMm});

test('new clash is fixed during the move, prior drawing stays untouched',()=>{
  assert.equal(inspectRouting(input).conflicts.length,0);
  const {files,summary:s}=shift();
  assert.equal(s.routing.detected.length,1);
  assert.equal(s.routing.detected[0].layer,'S-COLUMN');
  assert.deepEqual(s.routing.repairs[0].candidate,[[1050,3400],[6850,3400],[6850,5200]]);
  assert.deepEqual(s.wires[0].after,[[1050,3400],[6479,3400],[6479,5200],[6850,5200]]);
  assert.deepEqual(s.routing.conflicts,[]);
  assert.deepEqual(s.wires[0].after.at(-1),s.changes[0].to);
  assert.equal(s.wires[0].afterMm,7600);
  assert.ok(files['conflict.svg'].includes('#cf3b18'));
  assert.ok(!files['drawing.svg'].includes('data-change'));
  assert.equal(files['original.dxf'],source);
  assert.equal(inspectRouting(readDXF(files['revised.dxf'])).conflicts.length,0);
});
test('same physical output via explicit moves, rules, and repairing a pre-existing clash',()=>{
  const a=shift();
  for(const brief of ['把 P03 往左移 160 公分。','Move P03 left 160 cm and fix wiring','把 P03 往左移 160 公分，檢查並修正配線'])
    assert.deepEqual(reviseDXF(draft,input,brief).archive,a.archive);
  assert.equal(inspectRouting(clash).conflicts.length,1);
  const b=repair(clash);
  assert.equal(b.summary.changes.length,0);
  assert.equal(b.summary.wires[0].deltaMm,0);
  assert.deepEqual(b.summary.wires[0].after,a.summary.wires[0].after);
  assert.ok(b.detail.every(Number.isFinite));
  assert.throws(()=>repair(readDXF(b.state.text)),/No wiring conflicts/);
});
test('the margin changes the detour and the previous run can be checked again',()=>{
  const a=shift(125);
  assert.equal(a.summary.wires[0].after[1][0],6404);
  assert.equal(inspectRouting(readDXF(a.state.text),140).conflicts.length,1);
  for(const n of [-1,1.5,5001,NaN])assert.throws(()=>shift(n),/drawing margin/);
});
test('a single LINE can gain bends without losing its handle, style, owner, or CRLF',()=>{
  const wire=line(0,0,1000,0,'E-WIRE','5\nFE1\n330\n1F\n100\nAcDbEntity\n62\n3\n');
  const doc=readDXF(draw(wire+post).text.replaceAll('\n','\r\n'),'mm');
  const r=repair(doc);
  const rebuilt=readDXF(r.state.text,'mm');
  assert.equal(rebuilt.entities[0].type,'LWPOLYLINE');
  assert.equal(rebuilt.entities[0].fields.get(5)[0].value,'FE1');
  assert.equal(rebuilt.entities[0].fields.get(62)[0].value,'3');
  assert.equal(rebuilt.entities[0].fields.get(330)[0].value,'1F');
  assert.ok(!/(?<!\r)\n/.test(r.state.text));
  assert.ok(r.state.text.includes(post.replaceAll('\n','\r\n')));
  assert.equal(r.summary.wires[0].afterMm,1322);
});
test('crossing wire paths detour, intentional shared endpoints remain connected',()=>{
  const cross=segment(420,-60,420,210);
  const shared=segment(1000,0,1000,250);
  assert.deepEqual(inspectRouting(draw(horizontal+shared)).conflicts,[]);
  const fixed=repair(draw(horizontal+cross));
  assert.equal(fixed.summary.routing.detected[0].kind,'wire-crossing');
  assert.equal(fixed.summary.wires.length,1);
  assert.deepEqual(fixed.summary.routing.conflicts,[]);
  assert.ok(fixed.state.text.includes(cross));
});
test('a route changes axis more than once to negotiate a staggered pair of walls',()=>{
  const barriers=segment(300,-1400,300,100,'WALL')+segment(700,-100,700,1400,'WALL');
  const r=repair(draw(horizontal+barriers));
  assert.ok(r.summary.wires[0].after.length>=6);
  assert.equal(r.summary.routing.conflicts.length,0);
  assert.deepEqual(r.summary.wires[0].after[0],[0,0]);
  assert.deepEqual(r.summary.wires[0].after.at(-1),[1000,0]);
});
test('route cannot escape a closed wall perimeter',()=>{
  const wall='0\nLWPOLYLINE\n8\nA-WALL\n90\n4\n70\n1\n10\n-150\n20\n-150\n10\n150\n20\n-150\n10\n150\n20\n150\n10\n-150\n20\n150\n';
  assert.throws(()=>repair(draw(horizontal+wall)),/Route blocked/);
});
test('a blocked endpoint, tapped wire, protected record and old DXF stop atomically',()=>{
  assert.throws(()=>repair(draw(horizontal+segment(0,-10,0,10,'COLUMN'))),/Route blocked/);
  assert.throws(()=>repair(draw(horizontal+post+segment(300,0,300,300))),/taps/);
  assert.throws(()=>repair(draw(horizontal+post,'mm','AC1009')),/Protected/);
  assert.throws(()=>repair(draw(horizontal.replace('8\n','102\n{ACAD_REACTORS\n102\n}\n8\n')+post)),/Protected/);
});
test('drawing units are converted, circular obstacles are enclosed, no scale is invented',()=>{
  const circle='0\nCIRCLE\n8\nKEEP-OUT\n10\n50\n20\n0\n40\n10\n';
  const d=draw(segment(0,0,100,0)+circle,'cm');
  const a=repair(d);
  assert.equal(a.summary.wires[0].afterMm,1302);
  assert.equal(inspectRouting(readDXF(d.text)).status,'units-required');
  assert.throws(()=>repair(readDXF(d.text)),/Missing drawing units/);
});
test('post-detour edits keep focus, blocked target preserves the last MCP revision',()=>{
  const call=dxfSession(),first=call('read_dxf',{text:source});
  const a=call('revise_dxf',{document:first.document,brief:'向左移',edits:[{ref:'E18',dxMm:-1600}]});
  assert.throws(()=>call('revise_dxf',{document:a.document,brief:'Move it down 1 m'}),/Route blocked/);
  assert.equal(call('read_dxf',{workspace:'current'}).document,a.document);
  const b=call('revise_dxf',{document:a.document,brief:'再往下移 5 公分'});
  assert.deepEqual(b.summary.changes[0].to,[6850,5150]);
  assert.equal(b.summary.routing.conflicts.length,0);
  assert.ok(readFileSync(b.files['original.dxf']).equals(readFileSync(a.files['revised.dxf'])));
});
test('MCP can repair a file in place in the conversation without a second user instruction',()=>{
  const call=dxfSession();
  const initial=call('read_dxf',{text:clash.text,clearanceMm:75});
  assert.equal(initial.routing.conflicts.length,1);
  const a=call('revise_dxf',{document:initial.document,brief:'幫我處理所有配線衝突',routing:'all'});
  assert.equal(a.summary.routing.clearanceMm,75);
  assert.deepEqual(call('read_dxf',{document:a.document}).routing.conflicts,[]);
});
test('CLI check reports a real conflict and a clean check does not write a revision',()=>{
  const cli=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{cwd:new URL('.',import.meta.url),encoding:'utf8'});
  assert.equal(JSON.parse(cli('check-dxf','examples/conflict.dxf').stdout).conflicts.length,1);
  const clean=JSON.parse(cli('repair','examples/routing.dxf').stdout);
  assert.deepEqual(clean.conflicts,[]);
  assert.equal(clean.files,undefined);
});
test('arcs, closed wire outlines and hidden obstacles are listed as unchecked',()=>{
  const arc='0\nARC\n8\nE-WIRE\n10\n10\n20\n20\n40\n15\n50\n0\n51\n90\n';
  const loop='0\nLWPOLYLINE\n8\nE-WIRE\n90\n3\n70\n1\n10\n0\n20\n0\n10\n100\n20\n0\n10\n0\n20\n100\n';
  const hidden=post+'60\n1\n';
  assert.deepEqual(inspectRouting(draw(arc+loop+hidden)).skipped,['E1','E2','E3']);
});
test('a moving outlet clears a separate cable covered by the edge of the symbol',()=>{
  const from=source.match(/  0\r?\nENDSEC\r?\n  0\r?\nSECTION\r?\n  2\r?\nOBJECTS/);
  assert.ok(from);
  const other=segment(6960,5110,6960,5400).replaceAll('\n',source.includes('\r\n')?'\r\n':'\n');
  const pinned=readDXF(source.replace(from[0],other+from[0]));
  assert.throws(()=>reviseDXF(draft,pinned,'Move P03 left 160 cm'),/endpoint/);
  const doc=readDXF(source.replace(from[0],other.replace('5110','4980')+from[0]));
  const pack=reviseDXF(draft,doc,'Move P03 left 160 cm');
  assert.deepEqual(pack.summary.routing.conflicts,[]);
  assert.equal(pack.summary.routing.repairs.length,2);
});
