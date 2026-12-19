import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {draft,readDXF,reviseDXF} from './engine.mjs';
import {editDXF} from './dxf-edit.js';
import {dxfSession} from './dxf-agent.mjs';

const source=read(new URL('examples/wiring.dxf',import.meta.url),'utf8');
const plan=readDXF(source);
const start=()=>reviseDXF(draft,plan,'Move P03 left 30 cm');
const follow=(pack,brief)=>reviseDXF(draft,readDXF(pack.state.text),brief,undefined,pack.state);
const line=(a,b,c,d,layer='E-WIRE',flags='')=>'0\nLINE\n8\n'+layer+'\n10\n'+a+'\n20\n'+b+'\n11\n'+c+'\n21\n'+d+'\n'+flags;
const socket=(x,y)=>'0\nINSERT\n2\nSOCKET\n8\nE-POWER\n10\n'+x+'\n20\n'+y+'\n';
function drawing(records,unit='mm'){
  const block='0\nSECTION\n2\nBLOCKS\n0\nBLOCK\n2\nSOCKET\n0\nCIRCLE\n10\n0\n20\n0\n40\n3\n0\nENDBLK\n0\nENDSEC\n';
  const tables='0\nSECTION\n2\nTABLES\n0\nLAYER\n2\nE-WIRE-2\n70\n4\n0\nENDSEC\n';
  return readDXF(block+tables+'0\nSECTION\n2\nENTITIES\n'+socket(100,100)+records+'0\nENDSEC\n0\nEOF\n',unit);
}
const move=(doc,dxMm,dyMm=0)=>editDXF(draft,doc,'Move outlet',[{ref:'E1',dxMm,dyMm}]);

test('R01 shifts both vertices of the terminal leg and preserves the panel',()=>{
  const pack=start();
  assert.equal(pack.summary.changedFields,5);
  assert.equal(pack.summary.wires.length,1);
  const w=pack.summary.wires[0];
  assert.deepEqual(w.after,[[8450,6000],[10300,6000],[10300,6800]]);
  assert.deepEqual([w.beforeMm,w.afterMm,w.deltaMm,w.direct],[2950,2650,-300,false]);
  assert.deepEqual(w.after.at(-1),pack.summary.changes[0].to);
  assert.equal(pack.summary.focus,'E31');
  assert.match(pack.files['wiring.csv'],/2950,2650,-300/);
  assert.equal(pack.files['changes.svg'].match(/data-change=/g).length,2);
  assert.ok(!pack.files['drawing.svg'].includes('data-change'));
});
test('follow-up retains the initial drawing, previous revision, cumulative changes and wire continuity',()=>{
  const a=start();
  const b=follow(a,'Move it down 5 cm.');
  assert.equal(b.files['initial.dxf'],source);
  assert.equal(b.files['original.dxf'],a.state.text);
  assert.deepEqual(b.summary.wires[0].after,[[8450,6000],[10300,6000],[10300,6750]]);
  assert.equal(b.summary.wires[0].afterMm,2600);
  assert.equal(b.summary.changedFields,4);
  assert.equal(JSON.parse(b.files['history.json']).length,2);
  for(const brief of ['再往下移 5 公分。','把剛剛那個插座再往下移 50 毫米','Move it another 50 mm down','Move it down another 5 cm.','Down 5 cm'])
    assert.deepEqual(follow(a,brief).archive,b.archive);
  const c=follow(b,'Move it right 200 mm');
  assert.deepEqual(c.summary.wires[0].after.at(-1),[10500,6750]);
  assert.equal(c.summary.revision,3);
  assert.equal(a.state.history.length,1);
});
test('separate LINEs at a free bend move together while the other outlet is fixed',()=>{
  const result=editDXF(draft,plan,'Move P01 right 25 cm');
  assert.deepEqual(result.wires.map(w=>w.after),[[[1800,6800],[1800,6370]],[[1800,6370],[4760,6370]]]);
  assert.equal(result.wires[1].deltaMm,-250);
  assert.equal(result.updated.entities[39].coords[1].y,6800);
});
test('a straight wire follows the endpoint, reporting a direct diagonal when necessary',()=>{
  const doc=drawing(line(0,100,100,100));
  const [direct]=move(doc,0,75).wires;
  assert.deepEqual(direct.after,[[0,100],[100,175]]);
  assert.ok(direct.direct);
  assert.equal(direct.afterMm,125);
  assert.equal(move(doc,25).wires[0].direct,false);
});
test('a shared elbow follows two outlets on different axes in one atomic edit',()=>{
  const d=drawing(socket(0,0)+line(100,100,0,100)+line(0,100,0,0));
  const {wires}=editDXF(draft,d,'both outlets',[{ref:'E1',dyMm:20},{ref:'E2',dxMm:30}]);
  assert.deepEqual(wires.map(w=>w.after),[[[100,120],[30,120]],[[30,120],[30,0]]]);
});
test('two separate wires may terminate at one outlet, but a tee is protected',()=>{
  const pair=line(0,100,100,100)+line(100,100,200,100);
  const result=move(drawing(pair),10);
  assert.equal(result.wires.length,2);
  assert.deepEqual(result.wires[0].after[1],result.wires[1].after[0]);
  assert.throws(()=>move(drawing(pair+line(100,0,100,100)),10),/junction/);
  assert.throws(()=>move(drawing(line(0,100,200,100)),10),/inside/);
});
test('a pinned bend remains fixed and does not shift a branch',()=>{
  const d=drawing(line(100,100,100,0)+line(0,0,100,0)+line(100,0,200,0));
  assert.deepEqual(move(d,20).wires.map(w=>w.after),[[[120,100],[100,0]]]);
});
test('nearby endpoints and non-electrical layers are never pulled in',()=>{
  const d=drawing(line(0,100,99.999,100)+line(100,100,200,100,'A-WALL')+line(100,100,200,100,'E-POWER-PT'));
  assert.throws(()=>move(d,20),/A-WALL/);
  const result=move(d,0,100);
  assert.equal(result.wires.length,0);
  assert.deepEqual(result.unmatched,['E1']);
  assert.equal(result.changedFields,1);
});
test('recognized wires on locked or invisible layers block the whole move',()=>{
  for(const data of [line(0,100,100,100,'E-WIRE-2'),line(0,100,100,100,'E-WIRE','60\n1\n'),
    line(100,100,100,0)+line(0,0,100,0,'E-WIRE','60\n1\n')])
    assert.throws(()=>move(drawing(data),20),/locked/);
});
test('do not double-move a wire, collapse it or reverse a leg',()=>{
  const d=drawing(line(0,100,100,100));
  assert.throws(()=>editDXF(draft,d,'both',[{ref:'E1',dxMm:20},{ref:'E2',dxMm:20}]),/already included/);
  assert.throws(()=>move(d,-100),/coincide/);
  assert.throws(()=>move(d,-120),/reverse/);
  assert.throws(()=>move(drawing(socket(100,100)+line(0,100,100,100)),30),/symbol/);
});
test('routing converts units before editing and reports millimetres',()=>{
  const d=drawing(line(100,100,100,50,'配線')+line(100,50,50,50,'配線'),'cm');
  const {wires}=move(d,155);
  assert.deepEqual(wires[0].after,[[115.5,100],[115.5,50]]);
  assert.equal(wires[1].afterMm,655);
});
test('follow-up pronouns require a single recent move, and a matching drawing',()=>{
  const a=reviseDXF(draft,plan,'Move all outlets left 1 cm');
  assert.throws(()=>follow(a,'再往下移 1 公分'),/No single/);
  assert.throws(()=>reviseDXF(draft,plan,'Move it down 1 cm'),/No single/);
  assert.throws(()=>reviseDXF(draft,plan,'Move P03 down 5 cm',undefined,a.state),/does not match/);
});
test('MCP advances the document after success only and rejects a stale reply',()=>{
  const call=dxfSession(),base=call('read_dxf',{text:source});
  assert.equal(base.revision,0);
  assert.ok(base.objects[30].outlet&&base.objects[34].wireCandidate);
  const next=call('revise_dxf',{document:base.document,brief:'Move P03 left 30 cm'});
  assert.notEqual(next.document,base.document);
  assert.equal(next.revision,1);
  assert.throws(()=>call('revise_dxf',{document:base.document,brief:'Move P03 up 1 cm'}),/changed/);
  assert.throws(()=>call('revise_dxf',{document:next.document,brief:'Move it down 2 m'}),/reverse/);
  const current=call('read_dxf',{workspace:'current'});
  assert.equal(current.document,next.document);
  assert.equal(current.focus,'E31');
  assert.equal(current.objects[30].x,10300);
  assert.throws(()=>call('revise_dxf',{workspace:'current',brief:'Move it down 5 cm'}),/token/);
  const last=call('revise_dxf',{document:current.document,brief:'Move it down 5 cm'});
  assert.deepEqual(last.summary.changes[0].to,[10300,6750]);
  assert.ok(read(last.files['original.dxf']).equals(read(next.files['revised.dxf'])));
  assert.ok(read(last.files['initial.dxf']).equals(Buffer.from(source)));
});
