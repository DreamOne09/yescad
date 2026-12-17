import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {readDXF,decodeDXF,draft,reviseDXF,dxfInventory} from './engine.mjs';
import {editDXF} from './dxf-edit.js';
import {dxfSession} from './dxf-agent.mjs';
import {openSession} from './session.mjs';

const sample=read(new URL('examples/retrofit.dxf',import.meta.url),'utf8');
const tasks=JSON.parse(read(new URL('examples/dxf-requests.json',import.meta.url)));
const source=readDXF(sample);
const line='0\nLINE\n8\nT\n10\n  1.5 \n20\n2\n11\n3\n21\n4\n';
const text='0\nTEXT\n1\nRoom\n40\n2\n10\n2\n20\n3\n';
const file=items=>'0\nSECTION\n2\nENTITIES\n'+items+'0\nENDSEC\n0\nEOF\n';
const change=(doc,...edits)=>editDXF(draft,doc,'Make the specified edits',edits);
const left={ref:'E1',dxMm:-300};

test('external DXF inventory scopes labels to model space and pages a stable snapshot',()=>{
  const page=dxfInventory(source,14,1);
  assert.equal(page.objects[0].text,'Meeting');
  assert.equal(page.next,15);
  const last=dxfInventory(source,30);
  assert.equal(last.next,null);
  assert.deepEqual(last.objects[0].attributes,[['MARK','P03']]);
  assert.equal(last.objects[3].readOnly,'locked');
  assert.equal(last.objects[4].readOnly,'ELLIPSE');
});
test('an agent interpretation, English and zh-TW edits produce identical verified deliverables',()=>{
  const typed=reviseDXF(draft,source,tasks.agent,tasks.edits);
  for(const brief of [tasks.en,tasks.zh])assert.deepEqual(reviseDXF(draft,source,brief).archive,typed.archive);
  assert.equal(typed.files['original.dxf'],sample);
  assert.equal(typed.summary.changedFields,4);
  assert.equal(typed.summary.changes[0].to[0],10300);
  assert.equal(typed.summary.changes[1].label,'Studio');
  assert.equal(typed.files['changes.svg'].match(/data-change=/g).length,2);
  assert.throws(()=>reviseDXF(draft,source,tasks.agent),/Unsupported|match/);
});
test('exact block labels, group moves and second revisions use the intended baseline',()=>{
  const first=editDXF(draft,source,'Move all outlets up 0.1 m');
  assert.deepEqual(first.changes.map(c=>c.to[1]),[6900,6900,6900]);
  const second=editDXF(draft,first.updated,'Move P03 left 30 cm');
  assert.deepEqual(second.changes[0].to,[10300,6900]);
  assert.equal(source.text,sample);
});
test('ambiguous, missing, partial and duplicate operations do not return a partial result',()=>{
  for(const b of ['Move outlet left 20 cm','Move P99 up 1 m','Move P03 up 10 mm and remove the wall','Rename Meeting to Studio and remove P02','Move P03 left 0.5 mm'])
    assert.throws(()=>editDXF(draft,source,b));
  assert.throws(()=>editDXF(draft,readDXF(file(text+text)),'Rename Room to Studio'),/Multiple/);
  for(const e of [left,{ref:'E999',dxMm:1},{ref:'E34',dxMm:1},{ref:'E35',dxMm:1},{ref:'E2',dyMm:1.3},{ref:'E2',dxMm:1,other:0}])
    assert.throws(()=>change(source,left,e));
  assert.equal(source.text,sample);
});
test('unknown units require confirmation for translations but allow a plain rename',()=>{
  assert.throws(()=>change(readDXF(file(line)),left),/units/);
  assert.equal(change(readDXF(file(text)),{ref:'E1',label:'Lab'}).changedFields,1);
  for(const unit of ['cm','m','ft','in','bad',null,['mm']])assert.throws(()=>readDXF(sample,unit));
});
test('source-unit conversion moves both endpoints in all supported units',()=>{
  for(const [unit,scale] of Object.entries({mm:1,cm:10,m:1000,in:25.4,ft:304.8})){
    const {updated,changedFields}=change(readDXF(file(line),unit),{...left,dyMm:200});
    assert.equal(changedFields,4);
    for(const [i,{x,y}] of updated.entities[0].coords.entries()){
      assert.ok(Math.abs(x-([1.5,3][i]-300/scale))<1e-9);
      assert.ok(Math.abs(y-([2,4][i]+200/scale))<1e-9);
    }
  }
});
test('Rust writer retains BOM, CRLF, whitespace, comments, opaque groups and no final newline',()=>{
  const bytes=Buffer.from('\ufeff'+file(line+'999\nopaque  \n1001\nAPP\n').trimEnd().replaceAll('\n','\r\n'));
  const {updated}=change(readDXF(decodeDXF(bytes),'mm'),left);
  assert.equal(updated.text,bytes.toString().replace('  1.5 ','  -298.5 ').replace('\n3\r','\n-297\r'));
});
test('LWPOLYLINE shifts every vertex while MTEXT keeps its direction vector',()=>{
  const poly='0\nLWPOLYLINE\n90\n3\n70\n1\n10\n1\n20\n1\n10\n4\n20\n2\n10\n6\n20\n8\n';
  const mt='0\nMTEXT\n1\nRoom\n40\n2\n10\n1\n20\n2\n11\n1\n21\n0\n';
  const doc=readDXF(file(poly+mt),'cm');
  const {updated,changedFields}=change(doc,left,{ref:'E2',dxMm:150,label:'Lab'});
  assert.deepEqual(updated.entities[0].coords.map(p=>p.x),[-29,-26,-24]);
  assert.ok(updated.text.includes('10\n16\n20\n2\n11\n1\n21\n0\n'));
  assert.equal(changedFields,5);
  assert.throws(()=>change(readDXF(file(poly+'42\n1\n'),'mm'),left),/read-only/);
});
test('hidden, nonplanar, tilted and array objects are protected',()=>{
  for(const fields of ['60\n1\n','30\n2\n','210\n1\n','230\n-1\n','39\n2\n'])
    assert.throws(()=>change(readDXF(file(line+fields),'mm'),left),/read-only/);
  const array='0\nINSERT\n2\nA\n10\n1\n20\n1\n70\n3\n';
  const block='0\nSECTION\n2\nBLOCKS\n0\nBLOCK\n2\nA\n'+line+'0\nENDBLK\n0\nENDSEC\n';
  assert.throws(()=>change(readDXF(block+file(array),'mm'),left),/array/);
});
test('reject malformed, binary, oversized and incomplete drawing input',()=>{
  for(const bad of ['AutoCAD Binary DXF\0',file(line).replace('EOF',''),file(line).replace('21\n4\n',''),file(line).replace('1.5','Infinity'),sample+'0\nEOF\n','x'.repeat(4000001)])
    assert.throws(()=>readDXF(bad));
  assert.throws(()=>decodeDXF(Uint8Array.of(0xff,0x81)),/UTF-8/);
});
test('simple Unicode labels require a suitable DXF version and safe single-part text',()=>{
  for(const label of ['繪圖室','Room','a\nb','%%c','a\\Pb','{room}','x'.repeat(251)])
    assert.throws(()=>change(readDXF(file(text)),{ref:'E1',label}));
  const {files}=reviseDXF(draft,source,'改房名',[{ref:'E15',label:'討論室'}]);
  assert.ok(files['revised.dxf'].includes('討論室'));
  assert.ok(files['drawing.svg'].includes('討論室'));
});
test('drawing data is escaped in SVG and spreadsheet cells',()=>{
  const label='=A1&<script>alert(1)</script>';
  const {files}=reviseDXF(draft,source,'rename',[{ref:'E15',label}]);
  assert.ok(files['drawing.svg'].includes('&amp;&lt;script&gt;'));
  assert.ok(!files['drawing.svg'].includes('<script>'));
  assert.ok(files['changes.csv'].includes("\"'=A1"));
});
test('agent snapshots cannot silently switch drawings or units',()=>{
  const call=dxfSession();
  const {document}=call('read_dxf',{text:sample,limit:1});
  assert.equal(call('read_dxf',{document,offset:1,limit:1}).objects[0].ref,'E2');
  assert.throws(()=>call('read_dxf',{document,units:'cm'}),/Units/);
  assert.throws(()=>call('read_dxf',{text:sample,document}),/one DXF/);
  call('read_dxf',{text:file(line)});
  assert.throws(()=>call('revise_dxf',{document,brief:tasks.en}),/changed/);
});
test('local browser attachments require consent, correct origin and a current request',async t=>{
  const live=await openSession();
  t.after(()=>live.close());
  const {origin,hash}=new URL(live.url);
  const url=origin+'/dxf';
  const headers={authorization:'Bearer '+hash.slice(1),origin,'content-type':'application/json'};
  const post=(data,h=headers)=>fetch(url,{method:'POST',headers:h,body:JSON.stringify(data)});
  const input={text:sample,brief:tasks.agent};
  const call=dxfSession();
  assert.equal((await fetch(url)).status,403);
  assert.equal((await post(input,{...headers,origin:'https://example.invalid'})).status,403);
  assert.throws(()=>call('read_dxf',{workspace:'shared'},live),/No shared/);
  const {id}=await (await post(input)).json();
  assert.ok(id);
  assert.deepEqual(await (await fetch(url,{headers})).json(),{id});
  const {document,request}=call('read_dxf',{workspace:'shared'},live);
  assert.equal(request,tasks.agent);
  assert.throws(()=>call('revise_dxf',{document,brief:tasks.en,edits:tasks.edits},live),/exact/);
  assert.throws(()=>call('revise_dxf',{document,brief:request},live),/exact/);
  await post(input);
  assert.equal((await post({clear:id})).status,409);
  assert.throws(()=>call('read_dxf',{document},live),/changed/);
});
test('CLI inventories an external drawing and refuses an ambiguous request',()=>{
  const cli=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{cwd:new URL('.',import.meta.url),encoding:'utf8'});
  const info=cli('objects','examples/retrofit.dxf');
  assert.equal(JSON.parse(info.stdout).count,35);
  const result=cli('revise','examples/retrofit.dxf','Move outlet up 1 m');
  assert.equal(result.status,1);
  assert.match(result.stderr,/Multiple/);
  assert.equal(result.stdout,'');
});
