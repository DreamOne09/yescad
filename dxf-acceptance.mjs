// Replay the host's interpretation against an independent ezdxf drawing.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFileSync as read,mkdtempSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readDXF,draft,reviseDXF} from './engine.mjs';

const root=process.argv[2]?resolve(process.argv[2]):mkdtempSync(join(tmpdir(),'yescad-existing-'));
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
  console.log('Results',root);
}finally{processMCP.stdin.end()}
