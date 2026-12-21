#!/usr/bin/env node
import {readFileSync, writeFileSync} from 'node:fs';
import {draft,inspectDxf,movePoint,sample,schedule} from './engine.mjs';
import {completeProject,saveDelivery} from './complete.mjs';
import {decodeDXF,readDXF,dxfInventory,reviseDXF,inspectRouting} from './engine.mjs';

const usage = [
  'YesCAD Community 0.9.0',
  '  yescad <file.plan | - | example> [report | plan | svg | dxf | csv]',
  '  yescad move <file.plan | - | example> <ID> <dx_mm> <dy_mm> [change | plan | report | svg | dxf | csv]',
  '  yescad inspect <file.dxf | ->',
  '  yescad objects <file.dxf | -> [unit]',
  '  yescad check-dxf <file.dxf | -> [margin_mm] [unit]',
  '  yescad repair <file.dxf | -> [margin_mm] [unit]',
  '  yescad revise file.dxf "Move the rightmost outlet 30 cm left" [unit]',
  '  yescad apply-dxf file.dxf edits.json [unit]',
  '  yescad deliver "Finish a 12-person office with a meeting room and pantry" [custom.plan]',
  '  yescad revise original.plan "Move the back row of desks and outlets forward 30 cm"',
  '  yescad revise original.plan "Add a 1.8 x 0.6 m cabinet on each side of the whiteboard"',
  '  yescad mcp',
  'Read stdin with -. Results go to stdout. Use signed integers in mm.'
].join('\n');
const args=process.argv.slice(2);
const load=path=>path==='example'?sample:readFileSync(path==='-'?0:path,'utf8');
function run(){
  if(args[0]==='check-dxf'||args[0]==='repair'){
    if(args.length<2||args.length>4)throw new Error(usage);
    const doc=readDXF(decodeDXF(readFileSync(args[1]==='-'?0:args[1])),args[3]);
    const clearanceMm=Number(args[2]??50);
    if(args[0]==='check-dxf')return inspectRouting(doc,clearanceMm);
    const check=inspectRouting(doc,clearanceMm);
    if(check.status==='checked'&&!check.conflicts.length)return check;
    return saveDelivery(reviseDXF(draft,doc,'Fix wiring',undefined,undefined,{routing:'all',clearanceMm}));
  }
  if(args[0]==='objects'||args[0]==='apply-dxf'||(args[0]==='revise'&&/\.dxf$/i.test(args[1]))){
    const inspect=args[0]==='objects',min=inspect?2:3;
    if(args.length<min||args.length>min+1)throw new Error(usage);
    const doc=readDXF(decodeDXF(readFileSync(args[1]==='-'?0:args[1])),args[min]);
    if(inspect)return dxfInventory(doc,0,20000);
    const job=args[0]==='apply-dxf'?JSON.parse(load(args[2])):{brief:args[2]};
    if(args[0]==='apply-dxf'&&!Array.isArray(job.edits)&&job.routing!=='all'&&!job.repairRef)throw new Error('Expected a brief and edits array.');
    return saveDelivery(reviseDXF(draft,doc,job.brief,job.edits,undefined,{clearanceMm:job.clearanceMm,routing:job.routing,layerRoles:job.layerRoles,repairRef:job.repairRef}));
  }
  if(args[0]==='revise'){
    if(args.length!==3)throw new Error(usage);
    return completeProject(args[2],undefined,{original:load(args[1])});
  }
  if(args[0]==='deliver'){
    if(args.length<2||args.length>3)throw new Error(usage);
    return completeProject(args[1],args[2]===undefined?undefined:load(args[2]));
  }
  if(args[0]==='inspect' && args.length===2) return inspectDxf(load(args[1]));
  const moving=args[0]==='move';
  if(moving) args.shift();
  if(!args[0]||args.length>(moving?5:2)) throw new Error(usage);
  let src=load(args[0]),format=args[1]??'report';
  if(moving){
    const [,id,dx,dy,mode='change']=args;
    if(![dx,dy].every(v=>/^[+-]?\d+$/.test(v))) throw new Error(usage);
    const change=movePoint(src,id,+dx,+dy);
    if(mode==='change') return change;
    src=change.plan;format=mode;
  }
  const doc=draft(src);
  if(format==='plan') return src;
  if(format==='csv') return schedule(doc.report);
  if(['report','dxf','svg'].includes(format)) return doc[format];
  throw new Error(usage);
}
if(args[0]==='mcp') await import('./mcp.mjs');
else if(!args.length || ['-h','--help','--version'].includes(args[0])) console.log(usage);
else try{
  const result=run();
  writeFileSync(1,typeof result==='string'?result:JSON.stringify(result,null,2)+'\n');
}catch(error){
  console.error(JSON.stringify({error:error.message}));
  process.exitCode=1;
}
