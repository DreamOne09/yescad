import {dxfPairs,dxfNumber} from './dxf-reader.js';

export function dxfOutlet(entity){
  return entity.type==='INSERT'&&/(?:^|[^a-z])(?:sockets?|outlets?|receptacles?)(?:[^a-z]|$)|插座/i.test(entity.name);
}
export function wireLayer(name){
  return /^(?:(?:E|EL|ELEC|ELECTRICAL)[-_. ]+)?(?:WIRE|WIRES|WIRING|POWER|PWR|CIRCUIT|CABLE|配線|電線|電力配線)(?:[-_. ](?:\d+|[A-Z]\d+|WIRE|WIRING|CIRCUIT|CABLE|配線))?$/i.test(name);
}
const wireKey=p=>p.x+','+p.y;
const wireRound=n=>Math.round(n*1e6)/1e6;

// Match only exact XY terminals. A crossing is not a connection. Reuse a
// node for both representations of a corner in a chain of separate LINEs.
export function followWires(draft,doc,changes,patches,roles=new Map()){
  const byRef=new Map(doc.entities.map(e=>[e.ref,e]));
  const moved=changes.filter(c=>dxfOutlet(byRef.get(c.ref)));
  const wires=[],unmatched=[];
  if(!moved.length)return {wires,unmatched};
  const explicit=new Set(changes.map(c=>c.ref)),nodes=new Map(),paths=[],segments=[];
  const node=p=>{
    const key=wireKey(p);
    if(!nodes.has(key))nodes.set(key,{x:p.x,y:p.y,edges:[],pins:[],moves:{},sources:new Set()});
    return nodes.get(key);
  };
  for(const e of doc.entities){
    if(e.type==='INSERT'&&e.coords)node(e.coords[0]).pins.push(e.ref);
    if((!wireLayer(e.layer)&&roles.get(e.layer)!=='wire')||!['LINE','LWPOLYLINE'].includes(e.type))continue;
    const closed=e.type==='LWPOLYLINE'&&(dxfNumber(e,70)&1);
    if(closed)continue; // Outlines and symbols are not open paths.
    const coords=e.coords??(e.type==='LINE'?[...dxfPairs(e),...dxfPairs(e,11)]:dxfPairs(e));
    const points=coords.map(node);
    const path={e,points,coords};
    paths.push(path);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      a.edges.push({other:b,path});b.edges.push({other:a,path});
      segments.push([a,b]);
      if(i<points.length-1)b.interior=true;
    }
  }
  const fail=(why)=>{throw new Error('Wiring conflict. '+why+' No changes made.')};
  let checks=0;
  function onSpan(p){
    for(const [a,b] of segments){
      if(++checks>4000000)fail('Export a smaller area to verify the connections.');
      if(p===a||p===b||p.x<Math.min(a.x,b.x)||p.x>Math.max(a.x,b.x)||p.y<Math.min(a.y,b.y)||p.y>Math.max(a.y,b.y))continue;
      if((b.x-a.x)*(p.y-a.y)===(b.y-a.y)*(p.x-a.x))return true;
    }
    return false;
  }
  function move(n,axis,delta,ref){
    if(!delta)return;
    if(n.moves[axis]!==undefined&&n.moves[axis]!==delta)fail('Two outlets require different bend positions.');
    n.moves[axis]=delta;
    n.sources.add(ref);
  }
  for(const c of moved){
    const terminal=nodes.get(c.from.join(','));
    if(terminal.interior||onSpan(terminal))fail('The outlet lies inside a wire. Split the path at its terminal first.');
    if(!terminal.edges.length){unmatched.push(c.ref);continue}
    if(terminal.pins.length!==1||terminal.edges.length>2)fail('The outlet shares a junction or another symbol.');
    const dx=c.dxMm/doc.scale,dy=c.dyMm/doc.scale;
    move(terminal,'x',dx,c.ref);move(terminal,'y',dy,c.ref);
    for(const {other:b,path} of terminal.edges){
      const other=b.edges.find(edge=>edge.other!==terminal);
      const free=b.edges.length===2&&!b.pins.length&&other&&
        other.path.e.layer.toUpperCase()===path.e.layer.toUpperCase()&&!onSpan(b);
      const next=free?other.other:b;
      const bend=draft.wireBend(b.x-terminal.x,b.y-terminal.y,next.x-b.x,next.y-b.y,dx,dy);
      if(!bend)fail('Invalid terminal segment.');
      if(bend===2)move(b,'x',dx,c.ref);
      if(bend===3)move(b,'y',dy,c.ref);
    }
  }
  const position=p=>[p.x+(p.moves.x||0),p.y+(p.moves.y||0)];
  const destinations=new Map();
  for(const n of nodes.values())if(n.sources.size){
    const dest=position(n).join(',');
    if(nodes.has(dest)||destinations.has(dest))fail('A moved point would coincide with a different node.');
    destinations.set(dest,n);
  }
  for(const {e,points,coords} of paths){
    if(!points.some(n=>n.sources.size))continue;
    if(e.locked||e.hidden||e.unsupported)fail(e.ref+' is locked, hidden or unsupported.');
    if(explicit.has(e.ref))fail('Move the outlet only. Its wire is already included.');
    const before=points.map(n=>[n.x,n.y]),after=points.map(position);
    let old=0,now=0,direct=false;
    for(let i=0;i<points.length;i++){
      const n=points[i];
      for(const [axis,value] of Object.entries(n.moves))
        patches.push({line:coords[i]['i'+axis],op:'move',value});
      if(!i)continue;
      const x=before[i][0]-before[i-1][0],y=before[i][1]-before[i-1][1];
      const u=after[i][0]-after[i-1][0],v=after[i][1]-after[i-1][1];
      const len=draft.wireLength(x,y,u,v);
      if(len<=0)fail('A wire would collapse or reverse direction.');
      if((!x||!y)&&u&&v)direct=true;
      old+=draft.wireLength(x,y,x,y);now+=len;
    }
    wires.push({ref:e.ref,type:e.type,layer:e.layer,outlets:[...new Set(points.flatMap(p=>[...p.sources]))],
      before,after,beforeMm:wireRound(old*doc.scale),afterMm:wireRound(now*doc.scale),
      deltaMm:wireRound((now-old)*doc.scale),direct});
  }
  return {wires,unmatched};
}

export function verifyWires(doc,wires){
  for(const wire of wires){
    const entity=doc.entities[Number(wire.ref.slice(1))-1];
    if(entity?.ref!==wire.ref||entity.coords.length!==wire.after.length||
        entity.coords.some(({x,y},i)=>x!==wire.after[i][0]||y!==wire.after[i][1]))
      throw new Error('Revised wire coordinates failed verification.');
  }
}
