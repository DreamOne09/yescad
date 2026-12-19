import {dxfNumber} from './dxf-reader.js';
import {wireLayer,dxfOutlet,verifyWires} from './wiring.js';
import {dxfShapes} from './dxf-view.js';
import {writeRoutes} from './route-dxf.js';

const wallPattern=/(^|[-_. ])(?:WALLS?|PARTITION)(?:$|[-_. ])|牆/iu;
const solidPattern=/(^|[-_. ])(?:COLUMNS?|COLS?|PILLAR|OBSTACLES?|OBST|KEEP[-_ ]?OUT|NO[-_ ]?WIRE|EQUIP(?:MENT)?)(?:$|[-_. ])|柱|障礙物|禁佈線|設備/iu;
const sameXY=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const boundsXY=(points,pad=0)=>points.reduce(([l,b,r,t],[x,y])=>
  [Math.min(l,x-pad),Math.min(b,y-pad),Math.max(r,x+pad),Math.max(t,y+pad)],[Infinity,Infinity,-Infinity,-Infinity]);
const meetsBox=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const endpointOf=(p,pts)=>sameXY(p,pts[0])||sameXY(p,pts.at(-1));
const segmentsOf=points=>points.slice(1).map((b,i)=>[points[i],b]);
const pathLength=(points,scale)=>Math.round(segmentsOf(points).reduce((s,[a,b])=>s+Math.hypot(a[0]-b[0],a[1]-b[1]),0)*scale*1e6)/1e6;

// Slab clipping works for the occasional diagonal in a source drawing too.
function crossesBox(a,b,rect){
  let start=0,end=1;
  for(let i=0;i<2;i++){
    const d=b[i]-a[i];
    if(!d){if(a[i]<rect[i]||a[i]>rect[i+2])return false;continue}
    const u=(rect[i]-a[i])/d,v=(rect[i+2]-a[i])/d;
    start=Math.max(start,Math.min(u,v));end=Math.min(end,Math.max(u,v));
    if(start>end)return false;
  }
  return true;
}
function segmentsTouch(a,b,c,d){
  const turn=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
  return meetsBox(boundsXY([a,b]),boundsXY([c,d]))&&turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0;
}
function jointOnly(a,b,c,d,one,two){
  for(const [p,q] of [[a,b],[b,a]]){
    if(!endpointOf(p,one)||!endpointOf(p,two)||(!sameXY(p,c)&&!sameXY(p,d)))continue;
    const r=sameXY(p,c)?d:c;
    const x=q[0]-p[0],y=q[1]-p[1],u=r[0]-p[0],v=r[1]-p[1];
    if(x*v!==y*u||x*u+y*v<0)return true;
  }
  return false;
}
function routingScene(doc,clearanceMm){
  if(!Number.isInteger(clearanceMm)||clearanceMm<0||clearanceMm>5000)throw new Error('Use a drawing margin of 0–5000 whole mm.');
  const pad=doc.scale?clearanceMm/doc.scale:0;
  const lines=new Map(),boxes=[],outlets=[],skipped=[],pins=[];
  let shapeMap;
  function shapeBounds(e){
    if(!shapeMap){
      shapeMap=new Map();
      for(const s of dxfShapes(doc).shapes)if(!s.label){
        if(!shapeMap.has(s.ref))shapeMap.set(s.ref,[]);
        for(const p of s.coords)shapeMap.get(s.ref).push(p);
      }
    }
    const points=shapeMap.get(e.ref);
    return points?.length?boundsXY(points):null;
  }
  for(const e of doc.entities){
    const {ref,layer,type}=e;
    const wall=wallPattern.test(layer),solid=solidPattern.test(layer)||type==='INSERT'&&solidPattern.test(e.name);
    const wire=wireLayer(layer)&&['LINE','LWPOLYLINE'].includes(type);
    if(wireLayer(layer)&&['ARC','POLYLINE','SPLINE','ELLIPSE'].includes(type)){skipped.push(ref);continue}
    if(type==='INSERT'&&e.coords)pins.push([e.coords[0].x,e.coords[0].y]);
    if(!wall&&!solid&&!wire&&!dxfOutlet(e))continue;
    if(!e.coords){skipped.push(ref);continue}
    const pts=e.coords.map(p=>[p.x,p.y]);
    if(dxfOutlet(e)){
      outlets.push({ref,layer,xy:pts[0],rect:shapeBounds(e)??boundsXY([pts[0]])});
      continue;
    }
    const closed=type==='LWPOLYLINE'&&(dxfNumber(e,70)&1);
    if(wire&&!closed){lines.set(ref,{ref,layer,e,pts});continue}
    const add=rect=>boxes.push({ref,layer,rect:[rect[0]-pad,rect[1]-pad,rect[2]+pad,rect[3]+pad]});
    if(wire){skipped.push(ref);continue}
    if(['TEXT','MTEXT'].includes(type))continue;
    if(type==='CIRCLE'){
      const radius=dxfNumber(e,40);
      add(boundsXY(pts,radius));
    }else if(type==='INSERT'){
      const rect=shapeBounds(e);
      if(rect)add(rect);else skipped.push(ref);
    }else if(solid&&closed)add(boundsXY(pts));
    else if(['LINE','LWPOLYLINE'].includes(type)){
      for(const pair of segmentsOf(closed?[...pts,pts[0]]:pts))add(boundsXY(pair));
    }else skipped.push(ref);
  }
  return {lines,boxes,outlets,skipped,pins,clearanceMm,pad,scale:doc.scale,checks:0};
}
function countCheck(scene){
  if(++scene.checks>3000000)throw new Error('Routing limit. Isolate a smaller part of the drawing for conflict checks.');
}
function conflictsFor(scene,line){
  const {ref,pts}=line;
  const issues=new Map(),segments=segmentsOf(pts);
  const hit=(kind,object)=>{
    if(!issues.has(object.ref))issues.set(object.ref,{kind,wire:ref,other:object.ref,layer:object.layer});
  };
  for(const [i,[a,b]] of segments.entries()){
    for(const box of scene.boxes){
      countCheck(scene);
      if(crossesBox(a,b,box.rect))hit('obstacle',box);
    }
    for(const socket of scene.outlets){
      countCheck(scene);
      if(!endpointOf(socket.xy,pts)&&crossesBox(a,b,socket.rect))hit('outlet',socket);
    }
    for(let j=0;j<i-1;j++){
      countCheck(scene);
      if(segmentsTouch(a,b,...segments[j]))hit('self-crossing',line);
    }
    for(const other of scene.lines.values())if(ref!==other.ref){
      for(let j=1;j<other.pts.length;j++){
        countCheck(scene);
        const c=other.pts[j-1],d=other.pts[j];
        if(segmentsTouch(a,b,c,d)&&!jointOnly(a,b,c,d,pts,other.pts))hit('wire-crossing',other);
      }
    }
  }
  return [...issues.values()];
}
function scanScene(scene){
  const conflicts=[],seen=new Set();
  for(const line of scene.lines.values()){
    for(const issue of conflictsFor(scene,line)){
      const key=[issue.wire,issue.other].sort().join('/');
      if(!seen.has(key))conflicts.push(issue);
      seen.add(key);
    }
  }
  for(const [i,p] of scene.outlets.entries()){
    for(const q of scene.boxes){
      countCheck(scene);
      if(meetsBox(p.rect,q.rect))conflicts.push({kind:'outlet-obstacle',outlet:p.ref,other:q.ref,layer:q.layer});
    }
    for(let j=0;j<i;j++){
      countCheck(scene);
      const q=scene.outlets[j];
      if(meetsBox(p.rect,q.rect))conflicts.push({kind:'outlet-overlap',outlet:p.ref,other:q.ref,layer:q.layer});
    }
  }
  return {clearanceMm:scene.clearanceMm,obstacles:new Set(scene.boxes.map(b=>b.ref)).size,
    wireCount:scene.lines.size,skipped:scene.skipped,conflicts};
}
export function inspectRouting(doc,clearanceMm=50){
  if(!doc.scale)return {status:'units-required',conflicts:[],skipped:[]};
  const scene=routingScene(doc,clearanceMm);
  return {status:'checked',...scanScene(scene)};
}

function detour(draft,scene,line,hits){
  const {pts,ref,e}=line;
  const blocked=hits.map(h=>h.other+' ('+h.layer+')').join(', ');
  const fail=reason=>{throw new Error('Route blocked. '+ref+' / '+blocked+'. '+reason+' No changes made.')};
  if(e.locked||e.hidden||e.unsupported)fail('The wire is protected.');
  const boxes=scene.boxes.map(b=>b.rect);
  for(const p of scene.outlets)if(!endpointOf(p.xy,pts))boxes.push(p.rect);
  // Never remove an existing tap to make a path shorter.
  function internal(p){
    if(endpointOf(p,pts))return false;
    for(let j=1;j<pts.length;j++){
      countCheck(scene);
      if(segmentsTouch(pts[j-1],pts[j],p,p))return true;
    }
    return false;
  }
  if(scene.pins.some(internal))fail('An internal block connection needs review.');
  for(const other of scene.lines.values())if(other.ref!==ref){
    if(internal(other.pts[0])||internal(other.pts.at(-1)))fail('A wire taps this run.');
    for(const [c,d] of segmentsOf(other.pts)){
      if(endpointOf(c,pts)||endpointOf(d,pts))continue;
      boxes.push(boundsXY([c,d]));
    }
  }
  const path=draft.route(pts[0],pts.at(-1),1/scene.scale,boxes);
  if(!path)fail('An endpoint is inside a keep-out or no open path was found.');
  line.pts=path;
  if(conflictsFor(scene,line).length)fail('A conflict remains after rerouting.');
  return path;
}

export function routeDrawing(draft,original,provisional,wires,changes,clearanceMm=50,repairAll=false){
  const changed=new Set(wires.map(w=>w.ref));
  const moved=new Set(changes.filter(c=>c.block).map(c=>c.ref));
  if(!repairAll&&!moved.size&&!changed.size)return {updated:provisional};
  if(!provisional.scale)throw new Error('Missing drawing units. Confirm units before routing.');
  const scene=routingScene(provisional,clearanceMm);
  const before=scanScene(scene);
  const blocked=before.conflicts.find(c=>c.outlet&&(moved.has(c.outlet)||moved.has(c.other)||repairAll));
  if(blocked)throw new Error('Route blocked. '+blocked.outlet+' / '+blocked.other+' ('+blocked.layer+'). Outlet overlaps a keep-out or another outlet. No changes made.');
  const replacements=new Map(),repairs=[];
  const targets=[...changed];
  // A moved symbol can cover a neighbouring wire even when that wire
  // wasn't connected to it. Protect the other wire's endpoints too.
  for(const issue of before.conflicts)if(issue.kind==='outlet'&&moved.has(issue.other)){
    targets.push(issue.wire);
    changed.add(issue.wire);
  }
  if(repairAll){
    for(const issue of before.conflicts)if(issue.wire){
      const line=scene.lines.get(issue.wire);
      targets.push(line.e.locked&&issue.kind==='wire-crossing'?issue.other:issue.wire);
    }
  }
  for(const ref of new Set(targets)){
    const line=scene.lines.get(ref);
    if(!line)throw new Error('Routing lost the connected wire '+ref);
    const hits=conflictsFor(scene,line);
    if(!hits.length)continue;
    if(replacements.size>=16)throw new Error('Routing limit. Repair up to 16 runs per drawing area.');
    const candidate=line.pts;
    const path=detour(draft,scene,line,hits);
    replacements.set(ref,path);
    repairs.push({ref,candidate,path,avoided:hits.map(h=>h.other)});
    let w=wires.find(w=>w.ref===ref);
    if(!w){
      const prior=original.entities.find(e=>e.ref===ref).coords.map(p=>[p.x,p.y]);
      w={ref,type:line.e.type,layer:line.layer,outlets:[],before:prior,beforeMm:pathLength(prior,scene.scale)};
      wires.push(w);
    }
    w.after=path;w.direct=false;w.rerouted=true;w.outputType='LWPOLYLINE';
    w.afterMm=pathLength(path,scene.scale);
    w.deltaMm=Number((w.afterMm-w.beforeMm).toFixed(6));
  }
  if(repairAll&&!replacements.size&&!changes.length)throw new Error('No wiring conflicts found within the supported geometry. No changes made.');
  const updated=replacements.size?writeRoutes(provisional,replacements):provisional;
  verifyWires(updated,wires);
  const after=inspectRouting(updated,clearanceMm);
  if(after.conflicts.some(c=>repairAll||[c.wire,c.other].some(ref=>changed.has(ref)||replacements.has(ref))))
    throw new Error('Route blocked. Post-write verification found a conflict. No changes made.');
  const routing={...after,detected:before.conflicts,repairs};
  return {updated,routing,proposal:replacements.size?provisional:undefined};
}
