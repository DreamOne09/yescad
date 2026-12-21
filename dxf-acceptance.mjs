// Replay the host's interpretation against an independent ezdxf drawing.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFileSync as read,mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readDXF,draft,reviseDXF} from './engine.mjs';

const root=process.argv[2]?resolve(process.argv[2]):mkdtempSync(join(tmpdir(),'yescad-existing-'));
mkdirSync(root,{recursive:true});
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const original=read('examples/retrofit.dxf');
const doc=readDXF(original.toString('utf8'));
const example=JSON.parse(read('examples/dxf-requests.json'));
const env={...process.env,YESCAD_INPUT_DIR:resolve('examples'),YESCAD_OUTPUT_DIR:root};
const processMCP=spawn(process.execPath,['mcp.mjs'],{env,stdio:['pipe','pipe','inherit']});
const replies=createInterface({input:processMCP.stdout})[Symbol.asyncIterator]();
let id=0;
async function request(method,params){
  processMCP.stdin.write(JSON.stringify({jsonrpc:'2.0',method,id:++id,params})+'\n');
  const reply=JSON.parse((await replies.next()).value);
  assert.equal(reply.id,id);
  assert.ok(!reply.error&&!reply.result.isError,JSON.stringify(reply));
  return reply.result;
}
async function call(name,args){
  return JSON.parse((await request('tools/call',{name,arguments:args})).content[0].text);
}
try{
  await request('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'drawing-check',version:'1'}});
  processMCP.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const info=await call('read_dxf',{filename:'retrofit.dxf'});
  assert.equal(info.unit,'mm');
  assert.equal(info.count,35);
  assert.equal(info.objects.filter(o=>o.block==='SOCKET').length,3);
  const [outlet,meeting]=example.edits.map(edit=>info.objects.find(o=>o.ref===edit.ref));
  assert.deepEqual(outlet.attributes,[['MARK','P03']]);
  assert.equal(meeting.text,'Meeting');
  const result=await call('revise_dxf',{document:info.document,brief:example.agent,edits:example.edits});
  const {files,summary}=result;
  const zip=read(files['YesCAD.zip']);
  for(const lang of ['en','zh']){
    const offline=reviseDXF(draft,doc,example[lang]);
    assert.ok(zip.equals(Buffer.from(offline.archive)),lang+' differs from MCP');
    for(const [f,data] of Object.entries(offline.files))assert.ok(Buffer.from(data).equals(read(files[f])),f);
  }
  assert.equal(summary.changedFields,4);
  assert.deepEqual(summary.omitted,{ELLIPSE:1});
  assert.deepEqual(summary.changes[0].from,[10600,6800]);
  assert.deepEqual(summary.changes[0].to,[10300,6800]);
  assert.equal(summary.changes[1].label,'Studio');
  assert.ok(original.equals(read(files['original.dxf']))&&original.equals(read('examples/retrofit.dxf')));
  const revised=read(files['revised.dxf']);
  const before=original.toString().split('\n'),after=revised.toString().split('\n');
  assert.equal(before.length,after.length);
  const delta=before.flatMap((s,i)=>s===after[i]?[]:[[before[i-1].trim(),s.trim(),after[i].trim()]]);
  assert.deepEqual(delta.map(([code])=>code),['1','10','10','11']);
  for(const [,a,b] of delta.slice(1))assert.equal(Number(b)-Number(a),-300);
  for(const [from,to] of [['YesCAD.zip','DXF-revision.zip'],['overview.pdf','DXF-review.pdf'],['revised.dxf','revised.dxf']]){
    writeFileSync(join(root,to),read(files[from]),{flag:'wx'});
  }
  console.log('MCP + offline EN/zh-TW match. 35 model objects, two changes, four fields.');
  console.log('DXF-revision.zip',createHash('sha256').update(zip).digest('hex'));
  const wired=read('examples/wiring.dxf','utf8');
  const first=await call('read_dxf',{filename:'wiring.dxf'});
  assert.equal(first.count,40);
  const p03=first.objects.filter(o=>o.outlet).sort((a,b)=>b.x-a.x)[0];
  assert.deepEqual(p03.attributes,[['MARK','P03']]);
  const r1=await call('revise_dxf',{document:first.document,brief:'窗邊最右側的插座往左挪三十公分，配線要跟著改。',
    edits:[{ref:p03.ref,dxMm:-300}]});
  const second=await call('read_dxf',{workspace:'current'});
  assert.equal(second.focus,p03.ref);
  assert.equal(second.document,r1.document);
  const r2=await call('revise_dxf',{document:second.document,brief:'剛剛那一顆再往下五公分，給我新版和 PDF。',
    edits:[{ref:second.focus,dyMm:-50}]});
  assert.equal(r2.revision,2);
  assert.deepEqual(r2.summary.wires[0].after,[[8450,6000],[10300,6000],[10300,6750]]);
  assert.ok(read(r1.files['revised.dxf']).equals(read(r2.files['original.dxf'])));
  assert.equal(read(r2.files['initial.dxf'],'utf8'),wired);
  const archive1=read(r1.files['YesCAD.zip']),archive2=read(r2.files['YesCAD.zip']);
  for(const [one,two] of [['Move the rightmost outlet 30 cm left.','Move it down 5 cm.'],['把最右邊的插座往左移 30 公分。','再往下移 5 公分。']]){
    const a=reviseDXF(draft,readDXF(wired),one);
    const b=reviseDXF(draft,readDXF(a.state.text),two,undefined,a.state);
    assert.ok(archive1.equals(Buffer.from(a.archive))&&archive2.equals(Buffer.from(b.archive)));
  }
  for(const [name,bytes] of [['Wiring-R01.zip',archive1],['Wiring-R02.zip',archive2],
    ['Wiring-review.pdf',read(r2.files['overview.pdf'])],['wiring-revised.dxf',read(r2.files['revised.dxf'])]]){
    writeFileSync(join(root,name),bytes,{flag:'wx'});
  }
  console.log('Two connected turns match both local languages. Wiring-R02.zip',createHash('sha256').update(archive2).digest('hex'));
  const area=await call('read_dxf',{filename:'routing.dxf'});
  assert.equal(area.routing.conflicts.length,0);
  const target=area.objects.find(o=>o.outlet&&o.attributes[0][1]==='P03');
  const routed=await call('revise_dxf',{document:area.document,brief:'把 P03 往左挪 1.6 公尺，遇到柱子就繞開，幫我改好出圖。',
    edits:[{ref:target.ref,dxMm:-1600}]});
  assert.equal(routed.summary.routing.detected.length,1);
  assert.equal(routed.summary.routing.repairs.length,1);
  assert.deepEqual(routed.summary.routing.conflicts,[]);
  assert.deepEqual((await call('read_dxf',{document:routed.document})).routing.conflicts,[]);
  const raw=read('examples/routing.dxf','utf8');
  const final=read(routed.files['YesCAD.zip']);
  for(const brief of ['Move P03 left 160 cm.','把 P03 往左移 160 公分。']){
    assert.ok(final.equals(Buffer.from(reviseDXF(draft,readDXF(raw),brief).archive)));
  }
  const clashing=await call('read_dxf',{filename:'conflict.dxf'});
  assert.equal(clashing.routing.conflicts.length,1);
  const repaired=await call('revise_dxf',{document:clashing.document,brief:'Please check and repair the existing cable route.',routing:'all'});
  assert.deepEqual(repaired.summary.wires[0].after,routed.summary.wires[0].after);
  const fixed=read(repaired.files['YesCAD.zip']);
  for(const [name,bytes] of [['Routing.zip',final],['Repair.zip',fixed],['Routing-review.pdf',read(routed.files['overview.pdf'])],['routed.dxf',read(routed.files['revised.dxf'])]]){
    writeFileSync(join(root,name),bytes,{flag:'wx'});
  }
  console.log('Routing.zip',createHash('sha256').update(final).digest('hex'));
  console.log('Repair.zip',createHash('sha256').update(fixed).digest('hex'));
  const workshop=await call('read_dxf',{filename:'audit.dxf'});
  assert.equal(workshop.routing.conflicts.length,4);
  assert.equal(workshop.routing.unclassified[0].layer,'X13');
  const layerRoles=[{layer:'X13',role:'solid'}];
  const checked=await call('read_dxf',{document:workshop.document,layerRoles});
  assert.equal(checked.routing.conflicts.length,5);
  const single=await call('revise_dxf',{document:checked.document,brief:'Only fix the wire to P04.',repairRef:'E24'});
  assert.deepEqual(single.summary.wires.map(w=>w.ref),['E24']);
  assert.equal(single.summary.routing.conflicts.length,3);
  const remaining=await call('revise_dxf',{document:single.document,brief:'Fix the others.',routing:'all'});
  assert.equal(remaining.summary.routing.conflicts.length,0);
  const loaded=await call('read_dxf',{filename:'audit.dxf',layerRoles});
  const all=await call('revise_dxf',{document:loaded.document,brief:'檢查並修正整張圖的配線。',routing:'all'});
  const full=read(all.files['YesCAD.zip']);
  const file=readDXF(read('examples/audit.dxf','utf8'));
  assert.deepEqual(read(remaining.files['revised.dxf']),read(all.files['revised.dxf']));
  for(const brief of ['Check and fix wiring conflicts.','檢查並修正整張圖的配線。']){
    assert.ok(full.equals(Buffer.from(reviseDXF(draft,file,brief,undefined,undefined,{layerRoles}).archive)));
  }
  for(const [name,bytes] of [['Audit.zip',full],['issues.csv',read(all.files['issues.csv'])],['audited.dxf',read(all.files['revised.dxf'])],
    ['Audit-review.pdf',read(all.files['overview.pdf'])]])writeFileSync(join(root,name),bytes,{flag:'wx'});
  console.log('Audit.zip',createHash('sha256').update(full).digest('hex'));
  console.log('Results',root);
}finally{processMCP.stdin.end()}
