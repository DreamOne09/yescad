// Replay six host-authored tool calls through the actual stdio server.
// The fixtures are interpretations, not an inference engine or a model score.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync as read,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {deliver,draft} from './engine.mjs';

const out=process.argv[2]?resolve(process.argv[2]):mkdtempSync(join(tmpdir(),'yescad-check-'));
if(process.argv[2])mkdirSync(out);
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const prompts=JSON.parse(read('examples/briefs.json'));
const designs=JSON.parse(read('examples/agent-designs.json'));
const names={office:'Office-16',classroom:'Classroom-18',revision:'Classroom-revision'};
const hashes={};
function call(args){
  const requests=[
    {id:1,method:'initialize',params:{protocolVersion:'2025-06-18',clientInfo:{name:'acceptance',version:'1'},capabilities:{}}},
    {method:'notifications/initialized'},
    {id:2,method:'tools/call',params:{name:'complete_project',arguments:args}}
  ];
  const proc=spawnSync(process.execPath,['mcp.mjs'],{encoding:'utf8',
    env:{...process.env,YESCAD_OUTPUT_DIR:out},
    input:requests.map(r=>JSON.stringify({jsonrpc:'2.0',...r})).join('\n')+'\n'});
  assert.equal(proc.status,0,proc.stderr);
  const reply=JSON.parse(proc.stdout.trim().split('\n').at(-1));
  assert.equal(reply.id,2);
  assert.ok(!reply.error&&!reply.result.isError,JSON.stringify(reply));
  return JSON.parse(reply.result.content[0].text);
}
for(const lang of ['en','zh']){
  let original,baseline;
  for(const [kind,name] of Object.entries(names)){
    const brief=prompts[kind][lang],design=designs[kind][lang];
    const editing=kind==='revision',office=kind==='office';
    const {files,summary}=call({brief,design,original:editing?original:undefined});
    const zip=read(files['YesCAD.zip']);
    const hash=createHash('sha256').update(zip).digest('hex');
    const offline=deliver(brief,undefined,editing?{original}:{});
    assert.equal(hash,createHash('sha256').update(offline.archive).digest('hex'));
    for(const [filename,data] of Object.entries(offline.files))
      assert.ok(read(files[filename]).equals(Buffer.from(data)),filename);
    assert.equal(Object.keys(files).length,editing?13:9);
    const plan=read(files['drawing.plan'],'utf8');
    assert.equal(plan,read('examples/'+name+'.plan','utf8'));
    const report=JSON.parse(read(files['report.json']));
    const {seats,width,height,points,length}=draft(plan).report;
    assert.deepEqual(report.delivery,summary);
    assert.deepEqual(report.points,points);
    assert.deepEqual([width,height,seats.length],[office?14000:12000,9000,office?16:18]);
    assert.deepEqual(length,office?{power:48830,water:3350,drain:2660}:{power:editing?35446:37246,water:0,drain:0});
    assert.equal(points.length,office?31:24);
    assert.deepEqual(summary.isolated,[]);
    const outlets=new Set();
    for(const {bounds:[x,y,u,v]} of seats){
      const inside=points.filter(p=>p.x>x&&p.x<u&&p.y>y&&p.y<v&&p.system==='power'&&p.connected);
      assert.equal(inside.length,1);
      outlets.add(inside[0].id);
    }
    assert.equal(outlets.size,seats.length);
    if(office){
      assert.match(plan,/tag 11950 7900 A02 Meeting\n/);
      assert.match(plan,/tag 11000 3850 A03 Pantry\n/);
      assert.match(plan,/wall 9900 4500 14000 4500\n/);
    }else{
      assert.match(plan,/tag 6000 8640 B1 Whiteboard\n/);
      assert.match(plan,/tag 6000 7670 T1 Teacher\n/);
      for(const y of [editing?2100:1800,3750,5700]){
        const row=seats.map(s=>s.bounds).filter(b=>b[1]+b[3]===2*y).sort((a,b)=>a[0]-b[0]);
        assert.equal(row.length,6);
        assert.equal(row[3][0]-row[2][2],1400);
        assert.equal(row[3][0]+row[2][2],width);
      }
      if(!editing){original=plan;baseline=files['drawing.plan']}
    }
    if(editing){
      const diff=JSON.parse(read(files['changes.json']));
      assert.deepEqual(diff,summary.revision);
      assert.deepEqual(diff.delta,{power:-1800,water:0,drain:0});
      assert.equal(diff.desks.length,6);
      assert.equal(diff.points.length,6);
      const old=original.split('\n'),updated=plan.split('\n');
      assert.equal(old.length,updated.length);
      let edits=0;
      for(const [i,line] of old.entries()){
        if(line===updated[i])continue;
        const fields=line.split(' ');
        assert.ok(['seat','point'].includes(fields[0]));
        if(fields[0]==='seat'){
          assert.equal(+fields[2],1380);
          fields[2]='1680';fields[4]='2520';
        }else{
          assert.equal(+fields[4],2070);
          fields[4]='2370';
        }
        assert.equal(fields.join(' '),updated[i]);
        edits++;
      }
      assert.equal(edits,12);
      assert.equal(read(baseline,'utf8'),original);
      assert.equal(read(files['original.plan'],'utf8'),original);
      assert.match(read(files['changes.txt'],'utf8'),/37246 -> 35446 mm/);
    }
    if(lang==='en'){
      hashes[name]=hash;
      for(const [file,suffix] of [['YesCAD.zip','zip'],['overview.pdf','pdf'],['drawing.plan','plan']])
        writeFileSync(join(out,name+'.'+suffix),read(files[file]),{flag:'wx'});
    }else assert.equal(hash,hashes[name]);
    console.log(lang,name,length.power+' mm',hash);
  }
}
// The fourth request now works through the same typed and offline paths.
const custom=JSON.parse(read('examples/custom-briefs.json'));
const source=read('examples/Classroom-storage.plan','utf8');
const base=read('examples/Classroom-18.plan','utf8');
const additions=[
  '# Storage / front wall / dimensions in mm',
  'box 1125 8400 2925 9000','tag 2025 8700 K1 Storage',
  'box 9075 8400 10875 9000','tag 9975 8700 K2 Storage'
].join('\n')+'\n';
assert.equal(source.replace(additions,''),base);
assert.notEqual(source,base);
for(const [lang,brief] of Object.entries(custom)){
  const {files,summary}=call({brief,original:base,design:designs.storage[lang]});
  assert.equal(summary.mode,'storage');
  assert.equal(read(files['original.plan'],'utf8'),base);
  assert.equal(summary.revision.added.length,2);
  assert.equal(Object.keys(files).length,13);
  assert.equal(read(files['changes.svg'],'utf8').split('data-changes="true"')[1].match(/<rect /g)?.length,2);
  const offline=deliver(brief,undefined,{original:base});
  assert.ok(read(files['YesCAD.zip']).equals(Buffer.from(offline.archive)));
  assert.equal(summary.workstations,18);
  assert.deepEqual(summary.length,{power:37246,water:0,drain:0});
  assert.equal(read(files['drawing.plan'],'utf8'),source);
  const svg=read(files['drawing.svg'],'utf8');
  assert.equal(svg.match(/Storage/g)?.length,2);
  const zip=read(files['YesCAD.zip']);
  if(lang==='en'){
    writeFileSync(join(out,'Classroom-storage.zip'),zip,{flag:'wx'});
    writeFileSync(join(out,'Classroom-storage.pdf'),read(files['overview.pdf']),{flag:'wx'});
  }else assert.ok(zip.equals(read(join(out,'Classroom-storage.zip'))));
  console.log(lang,'Classroom-storage',createHash('sha256').update(zip).digest('hex'));
}
console.log('Eight bilingual deliveries verified in',out);
