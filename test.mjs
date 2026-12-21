import test from 'node:test';
import './dxf.test.mjs';
import './wiring.test.mjs';
import './routing.test.mjs';
import './audit.test.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {draft,movePoint,sample,inspectDxf,schedule,deliver} from './engine.mjs';
import {openSession} from './session.mjs';

const base='sheet 6500 4500\npoint E01 power 300 300\npoint E02 power 800 700\n';
const run=(args,input='')=>spawnSync(process.execPath,['cli.mjs',...args],{input,encoding:'utf8',cwd:new URL('.',import.meta.url)});

test('a single edit produces a deterministic and reversible measurement',()=>{
  const before=draft(sample);
  const c=movePoint(sample,'E04',1200,0);
  assert.equal(before.report.points.length,12);
  assert.equal(before.report.links,9);
  assert.ok(before.report.points.every(p=>p.connected));
  assert.deepEqual(c.before,{power:17410,water:3660,drain:2440});
  assert.deepEqual(c.after,{power:18610,water:3660,drain:2440});
  assert.deepEqual(c.delta,{power:1200,water:0,drain:0});
  assert.equal(movePoint(c.plan,'E04',-1200,0).plan,sample);
  assert.deepEqual(draft(sample),before);
});
test('changing a point preserves all unrelated whitespace and inline comments',()=>{
  const src='sheet 6000 4000\r\n  point P1 water   1030\t2600  # tap\r\n';
  assert.equal(movePoint(src,'P1',170,-200).plan,src.replace('1030\t2600','1200\t2400'));
});
test('both elbows follow the requested axis and have equal projected length',()=>{
  const x=draft(base+'link E01 E02 x'),y=draft(base+'link E01 E02 y');
  assert.deepEqual(x.report.length,y.report.length);
  assert.equal(x.report.length.power,900);
  assert.match(x.svg,/M300 300L800 300/);
  assert.match(y.svg,/M300 300L300 700/);
});
test('an isolated point appears in the report',()=>{
  assert.equal(draft(base).report.points[0].connected,false);
});
test('exports keep UTF-8 tags in SVG and portable identifiers in ASCII DXF',()=>{
  const doc=draft(base+'tag 900 1000 Z1 工作區');
  assert.match(doc.svg,/Z1  工作區/);
  assert.match(doc.dxf,/\r\n1\r\nZ1\r\n/);
  assert.doesNotMatch(doc.dxf,/[^\x00-\x7f]/);
});
test('route CSV and point glyphs stay separate from DXF path totals',()=>{
  for(const s of [sample,movePoint(sample,'E04',1200,0).plan,base+'link E01 E02 y']){
    const {report,dxf}=draft(s);
    const layers=inspectDxf(dxf).layers;
    const rows=schedule(report).trim().split('\r\n').slice(1).map(row=>row.split(','));
    assert.equal(rows.length,report.links);
    for(const [k,name] of [['power','E-POWER'],['water','P-WATER'],['drain','P-DRAIN']]){
      const count=rows.reduce((sum,row)=>sum+(row[0]===k?Number(row[4]):0),0);
      assert.equal(layers.find(l=>l.layer===name)?.length??0,count);
      assert.equal(count,report.length[k]);
    }
  }
});
test('DXF inventory only measures model-space LINE in ENTITIES',()=>{
  const input='0\nSECTION\n2\nBLOCKS\n0\nLINE\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nA\n10\n0\n20\n1\n11\n3\n21\n5\n0\nINSERT\n8\nA\n0\nLINE\n67\n1\n8\nA\n0\nENDSEC\n0\nEOF\n';
  assert.deepEqual(inspectDxf(input).layers,[{layer:'A',lines:1,skipped:2,length:5}]);
  assert.throws(()=>inspectDxf(input.replace('11\n3','11\nNaN')),/coordinates/);
  assert.throws(()=>inspectDxf(input.slice(0,-6)),/complete|pairs/);
  assert.throws(()=>inspectDxf('binary\0'),/text DXF/);
});
test('reject invalid moves without modifying the source',()=>{
  for(const args of [['X',1,0],['E04',1.2,0],['E01',-560,0],['E04',-1800,0]])assert.throws(()=>movePoint(sample,...args));
  assert.equal(draft(sample).report.length.power,17410);
});
for(const [input,msg] of [
  ['link E01 Q02 y',/end point/],['point X water 10 10\nlink E01 X x',/different systems/],
  ['point E01 water 10 10',/Duplicate ID/],['point X power 100000 300',/outside/],
  ['point X power 300 300',/same position/],['link E01 E02 x\nlink E02 E01 y',/Duplicate link/],
  ['wall 0 0 1 3',/horizontal/],['tag 10 20 A01 <script>',/24 letters/],
  ['point "a" power 0 0',/IDs must/],['#'.repeat(65536),/64 KiB/],['#\n'.repeat(1000),/1000 lines/]
]) test('reject invalid plans - '+msg,()=>assert.throws(()=>draft(base+input),msg));
test('CLI takes stdin, reports invalid inputs on stderr and exports a revised DXF',()=>{
  assert.equal(JSON.parse(run(['-'],sample).stdout).length.power,17410);
  const bad=run(['-'],base+'link E02 Z x');
  assert.equal(bad.status,1);
  assert.match(JSON.parse(bad.stderr).error,/Line 4/);
  const dxf=run(['move','example','E04','1200','0','dxf']).stdout;
  assert.match(dxf,/E-POWER-PT\r\n10\r\n5800\r\n20\r\n1700/);
  const report=JSON.parse(run(['inspect','-'],dxf).stdout);
  assert.equal(report.layers.find(l=>l.layer==='E-POWER').length,18610);
});
test('MCP initializes, lists tools, handles an edit, exports, measures and recovers from bad input',()=>{
  const call=(id,name,args)=>({id,method:'tools/call',params:{name,arguments:args}});
  const messages=[
    {id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}},
    {method:'notifications/initialized'},{id:2,method:'tools/list'},
    call(3,'move_point',{id:'E04',dx:1200,dy:0}),
    call(4,'draft_plan',{source:'bad'}),call(5,'draft_plan',{format:'dxf'}),
    call(6,'inspect_dxf',{text:draft(sample).dxf}),call(7,'move_point',{id:'E04',dx:1.5,dy:0}),
    call(8,'draft_plan',{format:'report',source:sample})
  ].map(r=>JSON.stringify({jsonrpc:'2.0',...r})).join('\n')+'\n';
  const result=run(['mcp'],messages);
  assert.equal(result.status,0);
  const replies=result.stdout.trim().split('\n').map(s=>JSON.parse(s));
  const output=index=>replies[index].result.content[0].text;
  assert.equal(replies.length,8);
  assert.equal(replies[0].result.protocolVersion,'2025-06-18');
  assert.equal(replies[1].result.tools.length,9);
  assert.equal(JSON.parse(output(2)).after.power,18610);
  assert.ok(replies[3].result.isError);
  assert.equal(output(4),draft(sample).dxf);
  assert.equal(JSON.parse(output(5)).layers.length,10);
  assert.equal(replies[6].error.code,-32602);
  assert.equal(JSON.parse(output(7)).length.power,17410);
});
test('the offline playground contains the same example and engine as the CLI',()=>{
  const html=readFileSync('docs/index.html','utf8');
  assert.ok(html.includes(readFileSync('dist/yescad.wasm').toString('base64')));
  assert.ok(html.includes(JSON.stringify(sample)));
  assert.ok(html.includes(readFileSync('LICENSE','utf8').trim()));
});

test('live review keeps the baseline until accepted, rejects stale edits, and supports undo',async t=>{
  const live=await openSession();
  t.after(()=>live.close());
  const url=new URL(live.url);
  const path=url.origin+'/session';
  const headers={Authorization:'Bearer '+url.hash.slice(1),Origin:url.origin,'Content-Type':'application/json'};
  const post=async(action,base,source)=>fetch(path,{method:'POST',headers,body:JSON.stringify({action,base,source})});
  assert.equal((await fetch(path)).status,403);
  assert.equal((await fetch(path,{method:'POST',headers:{...headers,Origin:'https://example.org'}})).status,403);
  const moves=[{id:'E03',dx:600,dy:0},{id:'E04',dx:600,dy:0},{id:'W03',dx:0,dy:-300}];
  assert.throws(()=>live.propose(1,[...moves,{id:'MISSING',dx:10,dy:0}]),/Unknown/);
  assert.equal(live.read().revision,1);
  assert.deepEqual(live.propose(1,moves).delta,{power:600,water:-300,drain:0});
  assert.equal(live.read().length.power,17410);
  assert.equal((await post('accept',1)).status,409);
  assert.equal((await post('edit',2,sample)).status,409);
  assert.equal((await post('discard',2)).status,200);
  assert.equal(live.read().length.power,17410);
  assert.throws(()=>live.propose(1,moves),/Revision changed/);
  live.propose(3,moves);
  assert.equal((await post('accept',4)).status,200);
  assert.deepEqual(live.read().length,{power:18010,water:3360,drain:2440});
  assert.equal((await post('undo',5)).status,200);
  assert.equal(live.read('plan').plan,sample);
  assert.equal((await post('edit',6,'invalid')).status,409);
  assert.equal(live.read().revision,6);
});

test('the MCP session exposes the accepted version and pending moves separately',()=>{
  const moves=[{id:'E04',dx:1200,dy:0}];
  const req=(name,args={})=>({method:'tools/call',params:{name,arguments:args}});
  const input=[
    {method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{}}},
    req('open_workspace'),req('propose_edit',{moves,revision:1}),req('read_workspace')
  ].map((r,id)=>JSON.stringify({jsonrpc:'2.0',id,...r})).join('\n')+'\n';
  const result=run(['mcp'],input);
  assert.equal(result.status,0);
  const lines=result.stdout.trim().split('\n');
  const unpack=n=>JSON.parse(JSON.parse(lines[n]).result.content[0].text);
  assert.equal(unpack(2).after.power,18610);
  assert.equal(unpack(3).length.power,17410);
  assert.equal(unpack(3).pending.length,1);
});

test('a plain office brief produces a complete, internally consistent package',()=>{
  const en=deliver('Draft a 12-person office with a meeting room and pantry');
  const zh=deliver('幫我完成 12 人辦公室水電概念圖，含會議室和茶水間');
  assert.deepEqual(en.archive,zh.archive);
  assert.equal(en.archive[0],80);
  assert.equal(en.archive[1],75);
  assert.equal(Object.keys(en.files).length,8);
  assert.match(en.files['NOTES.txt'],/Assumed footprint/);
  assert.match(new TextDecoder().decode(en.files['overview.pdf']),/^%PDF-1.4/);
  assert.deepEqual(en.summary.isolated,[]);
  const report=JSON.parse(en.files['report.json']);
  assert.equal(report.points.filter(p=>p.id.startsWith('S')).length,12);
  assert.equal(report.links,en.files['routes.csv'].trim().split('\n').length-1);
  assert.deepEqual(report.length,{power:35803,water:2850,drain:2160});
});
test('office geometry follows seat count and explicit dimensions',()=>{
  for(const n of [1,3,6,11,17,26,40]){
    const d=deliver('An office with '+n+' workstations');
    assert.equal(d.files['drawing.plan'].match(/^seat /gm).length,n);
    assert.deepEqual(d.summary.isolated,[]);
  }
  const custom=deliver('設計一間 14 × 9 公尺的辦公室，容納 16 人');
  assert.equal(custom.summary.workstations,16);
  assert.equal(custom.summary.width,14000);
  assert.equal(custom.summary.height,9000);
  assert.match(custom.files['NOTES.txt'],/Requested footprint/);
});
test('unsupported requests require an agent-supplied plan',()=>{
  for(const text of ['house','office without a pantry','office for 41 people','12-person office 4 x 5 m','兩間會議室的辦公室'])assert.throws(()=>deliver(text));
  const custom=deliver('Package the gallery',base);
  assert.equal(custom.files['drawing.plan'],base);
  assert.deepEqual(custom.summary.isolated,['E01','E02']);
});
test('MCP returns real local files in one tool call',()=>{
  const req=[
    {method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{}}},
    {method:'tools/call',params:{name:'complete_project',arguments:{brief:'Design a 6-desk office'}}}
  ].map((r,id)=>JSON.stringify({jsonrpc:'2.0',id,...r})).join('\n')+'\n';
  const proc=run(['mcp'],req);
  assert.equal(proc.status,0);
  const result=JSON.parse(JSON.parse(proc.stdout.trim().split('\n')[1]).result.content[0].text);
  assert.equal(result.summary.workstations,6);
  assert.ok(readFileSync(result.files['overview.pdf']).length>1000);
  assert.deepEqual(readFileSync(result.files['YesCAD.zip']),Buffer.from(deliver('6-desk office').archive));
});

const requests=JSON.parse(readFileSync(new URL('examples/briefs.json',import.meta.url)));
const classroom=()=>deliver(requests.classroom.en).files['drawing.plan'];
test('classroom dimensions, grid and aisle respond to the actual request',()=>{
  const en=deliver('Create a 15 x 11 m classroom for 24 students in 4 rows with a 2 m central aisle');
  const zh=deliver('規劃一間 15 × 11 公尺教室，二十四人分成四排，中間走道寬 200 公分');
  assert.deepEqual(en.archive,zh.archive);
  const r=draft(en.files['drawing.plan']).report;
  assert.deepEqual([r.width,r.height,r.seats.length],[15000,11000,24]);
  assert.equal(new Set(r.seats.map(s=>s.bounds[1])).size,4);
  assert.equal(r.seats[3].bounds[0]-r.seats[2].bounds[2],2000);
  assert.match(deliver('classroom').files['NOTES.txt'],/Assumed footprint.*Defaults used/);
});
test('unknown extras, impossible grids and other unsupported requests fail closed',()=>{
  for(const brief of ['office with 2 meeting rooms','辦公室不含茶水間','office with pantry at the back',
    '10-person office with 2 outlets per desk','office 1','classroom with 17 seats in 3 rows',
    '教室每桌兩個插座','classroom with 18 students and plumbing','18-person classroom with a stage',
    'classroom 8 x 7 m with 48 seats in 2 rows','office 12 x 7 m and 15 x 8 m',
    'office for -12 people','office for 12.5 people','12人辦公室再加茶水間和機房'])
    assert.throws(()=>deliver(brief),brief);
});
test('revision selects by location and preserves source syntax and all other records',()=>{
  const original=classroom().replaceAll('S01','Lamp_7').replace('seat ','   seat   ')
    .replace('2070\n','2070  # keep comment\n').replaceAll('\n','\r\n');
  const next=deliver(requests.revision.zh,undefined,{original});
  assert.equal(next.files['original.plan'],original);
  assert.match(next.files['drawing.plan'],/point Lamp_7 power 1687 2370  # keep comment\r\n/);
  assert.match(next.files['drawing.plan'],/   seat   1447 1680 2467 2520\r\n/);
  const back=deliver('Move the back row of desks and outlets backward 300 mm',undefined,{original:next.files['drawing.plan']});
  assert.equal(back.files['drawing.plan'],original);
  const front=deliver('把最前排課桌和插座往後移 10 公分',undefined,{original});
  assert.equal(front.summary.revision.points[0].id,'S13');
  assert.equal(front.summary.revision.points[0].to[1],5870);
});
test('no edits when source, direction or fixtures are missing or movement is blocked',()=>{
  const original=classroom();
  for(const brief of ['Move the back row forward 30 cm','Move the desks forward 20 cm',
    'Move the back row of desks 30 cm','Move the back row of desks forward 2 m',
    'Move the back row of outlets only forward 30 cm','把最後一排課桌往前移 0 公分'])
    assert.throws(()=>deliver(brief,undefined,{original}),brief);
  for(const source of [undefined,sample,original+'point extra power 1700 1900\n',original+'box 1500 2250 2300 2300\n'])
    assert.throws(()=>deliver(requests.revision.en,undefined,{original:source}));
});
test('typed agent designs are scoped and separate from the offline interpreter',()=>{
  const brief='Please lay out the training suite described earlier.';
  assert.throws(()=>deliver(brief));
  const design={kind:'classroom',seats:18,widthMm:12000,depthMm:9000,rows:3,aisleMm:1400};
  assert.equal(deliver(brief,undefined,{design}).files['drawing.plan'],classroom());
  for(const invalid of [{...design,seats:5.5},{...design,lab:true},{...design,kind:'office'},
    {kind:'office',widthMm:12000},{kind:'revision',row:'middle',shiftMm:300}])
    assert.throws(()=>deliver(brief,undefined,{design:invalid}));
  assert.throws(()=>deliver(brief,sample,{design}));
  assert.throws(()=>deliver(brief,undefined,{design,original:sample}));
});
test('CLI sends a new revision, a byte-identical original and a change list',()=>{
  const proc=run(['revise','-',requests.revision.en],classroom());
  assert.equal(proc.status,0,proc.stderr);
  const result=JSON.parse(proc.stdout);
  assert.equal(readFileSync(result.files['original.plan'],'utf8'),classroom());
  assert.equal(JSON.parse(readFileSync(result.files['changes.json'])).delta.power,-1800);
});

const storage=JSON.parse(readFileSync(new URL('examples/custom-briefs.json',import.meta.url)));
test('Rust reports normalized bounds, tag coordinates and conservative door swing boxes',()=>{
  const report=draft('sheet 6000 4000\nwall 6000 4000 0 4000\ndoor 100 0 800 NE\ntag 2500 3600 F 白板\n').report;
  assert.deepEqual(report.objects,[{kind:'wall',line:2,bounds:[0,4000,6000,4000]},{kind:'door',line:3,bounds:[100,0,900,800]}]);
  assert.deepEqual(report.tags,[{id:'F',label:'白板',x:2500,y:3600,line:4}]);
});
test('cabinets use the actual board and dimensions, preserving IDs, comments and CRLF',()=>{
  const original=classroom().replace('Whiteboard','白板').replace('B1 ','K1 ').replace('4050 8420 7950','3050 8420 7550').replaceAll('\n','\r\n')+'# Final note';
  const en=deliver('Add a 1.2 x 0.45 m cabinet on each side of the whiteboard',undefined,{original});
  const zh=deliver('白板兩側各放一個寬 120 公分深 45 公分的收納櫃',undefined,{original});
  assert.deepEqual(en.archive,zh.archive);
  assert.equal(en.files['original.plan'],original);
  assert.ok(en.files['drawing.plan'].startsWith(original+'\r\n# Storage'));
  assert.deepEqual(en.summary.revision.added.map(o=>[o.id,o.bounds]),[
    ['K2',[925,8550,2125,9000]],['K3',[9175,8550,10375,9000]]
  ]);
  assert.deepEqual(draft(en.files['drawing.plan']).report.points,draft(original).report.points);
});
test('storage chooses free wall spans and avoids obstacles and routed links',()=>{
  const original=classroom().replace('wall 0 9000 12000 9000','window 0 9000 1600 9000\nwall 1600 9000 12000 9000');
  const safe=deliver(storage.en,undefined,{original});
  assert.ok(safe.summary.revision.added[0].bounds[0]>1600);
  for(const obstacle of ['box 50 8600 3550 8900','door 0 6000 3000 NE','window 200 9000 3900 9000',
    'point extra power 2025 8900\nbox 0 8500 1000 8900\nbox 3000 8500 3800 8900',
    'point first power 20 8500\npoint last power 4030 8500\nlink first last x']){
    assert.throws(()=>deliver(storage.en,undefined,{original:classroom()+obstacle+'\n'}),/No clear/);
  }
});
test('incomplete, ambiguous or conflicting storage requests are rejected',()=>{
  const original=classroom();
  for(const brief of ['Add cabinets on both sides of the whiteboard','Add a 1 x 1 m cabinet on the left of the whiteboard',
    'Add 2 cabinets on each side of the whiteboard, 1200 x 450 mm','白板兩側各放一個寬 180 公分深 60 公分的收納櫃和洗手台',
    '白板兩側各放一座寬 500 公分深 60 公分的收納櫃',storage.en.replace('18-seat','16-seat')])
    assert.throws(()=>deliver(brief,undefined,{original}),brief);
  for(const plan of [undefined,sample,original+'tag 200 7000 B2 Whiteboard\n',original.replace('tag 6000','tag 100'),
    original.replace('wall 0 9000 12000 9000',''),deliver(storage.en,undefined,{original}).files['drawing.plan']])
    assert.throws(()=>deliver(storage.en,undefined,{original:plan}));
});
test('change marks stay off the export layers and work for successive edits',()=>{
  const first=deliver(requests.revision.en,undefined,{original:classroom()});
  const second=deliver(storage.zh,undefined,{original:first.files['drawing.plan']});
  assert.equal(second.files['original.plan'],first.files['drawing.plan']);
  assert.equal(second.summary.length.power,35446);
  for(const set of [first,second]){
    assert.equal(Object.keys(set.files).length,12);
    assert.match(set.files['changes.svg'],/data-changes="true"/);
    assert.doesNotMatch(set.files['drawing.svg'],/data-changes/);
    assert.deepEqual(set.files['drawing.dxf'],draft(set.files['drawing.plan']).dxf);
  }
});
test('YesCAD CLI and complete_project produce the same storage ZIP',()=>{
  const original=classroom(),brief=storage.zh;
  const proc=run(['revise','-',brief],original);
  assert.equal(proc.status,0,proc.stderr);
  const a=JSON.parse(proc.stdout);
  const req=[{method:'initialize'},{method:'tools/call',params:{name:'complete_project',arguments:{brief,original}}}]
    .map((r,id)=>JSON.stringify({jsonrpc:'2.0',id,...r})).join('\n')+'\n';
  const replies=run(['mcp'],req).stdout.trim().split('\n').map(s=>JSON.parse(s).result);
  assert.equal(replies[0].serverInfo.name,'yescad');
  const b=JSON.parse(replies[1].content[0].text);
  assert.deepEqual(readFileSync(b.files['YesCAD.zip']),readFileSync(a.files['YesCAD.zip']));
});
