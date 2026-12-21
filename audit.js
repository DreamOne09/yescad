import {dxfLabel} from './dxf-reader.js';
import {wireLayer,dxfOutlet} from './wiring.js';

const wallPattern=/(^|[-_. ])(?:WALLS?|PARTITION)(?:$|[-_. ])|牆/iu;
const solidPattern=/(^|[-_. ])(?:COLUMNS?|COLS?|PILLAR|OBSTACLES?|OBST|KEEP[-_ ]?OUT|NO[-_ ]?WIRE|EQUIP(?:MENT)?)(?:$|[-_. ])|柱|障礙物|禁佈線|設備/iu;

// Keep classification separate from the customer's actual DXF layer names.
export function layerOptions(doc,layerRoles=[]){
  const candidates=new Map();
  for(const e of doc.entities){
    const name=e.layer;
    if(wallPattern.test(name)||solidPattern.test(name)||wireLayer(name)||dxfOutlet(e)||
      e.type==='INSERT'&&solidPattern.test(e.name)||['TEXT','MTEXT','ATTRIB','POINT'].includes(e.type))continue;
    if(!candidates.has(name))candidates.set(name,{layer:name,count:0});
    candidates.get(name).count++;
  }
  if(!Array.isArray(layerRoles)||layerRoles.length>64)throw new Error('Supply up to 64 custom layers.');
  const roles=new Map();
  for(const {layer,role} of layerRoles){
    if(!candidates.has(layer)||roles.has(layer)||!['solid','wall','wire'].includes(role))
      throw new Error('Choose each unclassified layer once with a valid role.');
    roles.set(layer,role);
  }
  return {roles,candidates:[...candidates.values()]};
}
export function routingKind(e,roles){
  if(wallPattern.test(e.layer))return 'wall';
  if(solidPattern.test(e.layer)||e.type==='INSERT'&&solidPattern.test(e.name))return 'solid';
  if(wireLayer(e.layer))return 'wire';
  return roles.get(e.layer);
}
export function issueKey(c){
  return [c.kind,...[c.wire??c.outlet??c.ref,c.other].filter(Boolean).sort()].join('/');
}
const auditRound=n=>Math.round(n*1e6)/1e6;
const clampAudit=(v,a,b)=>Math.max(a,Math.min(b,v));
export function crossingPoint(a,b,c,d){
  const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1],det=x*v-y*u;
  if(!det)return overlapCenter([a[0],a[1],b[0],b[1]],[c[0],c[1],d[0],d[1]]);
  const t=((c[0]-a[0])*v-(c[1]-a[1])*u)/det;
  return [a[0]+t*x,a[1]+t*y];
}
export function overlapCenter(a,b){
  return [0,1].map(i=>(Math.max(Math.min(a[i],a[i+2]),Math.min(b[i],b[i+2]))+
    Math.min(Math.max(a[i],a[i+2]),Math.max(b[i],b[i+2])))/2);
}

// Closest point on the wire to an unpadded obstacle envelope. The square
// routing margin remains independent of this Euclidean measurement.
function segmentGap(a,b,box){
  const [l,bottom,r,top]=box;
  const dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;
  let start=0,end=1;
  for(let i=0;i<2;i++){
    const d=b[i]-a[i];
    if(!d){if(a[i]<box[i]||a[i]>box[i+2])end=-1;continue}
    const u=(box[i]-a[i])/d,v=(box[i+2]-a[i])/d;
    start=Math.max(start,Math.min(u,v));end=Math.min(end,Math.max(u,v));
  }
  if(start<=end)return {gap:0,at:[a[0]+dx*(start+end)/2,a[1]+dy*(start+end)/2]};
  let best;
  function test(t){
    const x=a[0]+dx*t,y=a[1]+dy*t;
    const gap=Math.hypot(x-clampAudit(x,l,r),y-clampAudit(y,bottom,top));
    if(!best||gap<best.gap)best={gap,at:[x,y]};
  }
  test(0);test(1);
  if(length2)for(const x of [l,r])for(const y of [bottom,top])
    test(clampAudit(((x-a[0])*dx+(y-a[1])*dy)/length2,0,1));
  return best;
}

export function auditRows(doc,scene,conflicts,previous=[],countCheck){
  const groups=new Map(),terminals=new Map(),wired=new Set();
  const issues=[],open=new Set(conflicts.map(issueKey));
  for(const box of scene.boxes){
    if(!groups.has(box.ref))groups.set(box.ref,[]);
    groups.get(box.ref).push(box.raw);
  }
  const entity=ref=>doc.entities[Number(ref.slice(1))-1];
  for(const o of scene.outlets){
    const key=o.xy.join(',');
    if(!terminals.has(key))terminals.set(key,[]);
    terminals.get(key).push(o);
  }
  const tags=new Map();
  for(const line of scene.lines.values()){
    const labels=new Set();
    for(const p of [line.pts[0],line.pts.at(-1)])for(const o of terminals.get(p.join(','))??[]){
      countCheck(scene);
      wired.add(o.ref);
      labels.add(entity(o.ref).attrs.map(dxfLabel).find(Boolean)?.slice(0,100)||o.ref);
    }
    tags.set(line.ref,[...labels].join(' / '));
  }
  function append(c,status){
    const ref=c.wire??c.outlet??c.ref,source=entity(ref);
    const row={id:issueKey(c),status,kind:c.kind,ref,layer:source.layer,other:c.other,otherLayer:c.layer,
      label:tags.get(ref)||source.attrs.map(dxfLabel).find(Boolean)?.slice(0,100),at:c.at};
    if(c.kind==='obstacle'){
      const pts=scene.lines.get(ref).pts;
      let nearest;
      for(const box of groups.get(c.other))for(let j=1;j<pts.length;j++){
        countCheck(scene);
        const m=segmentGap(pts[j-1],pts[j],box);
        if(!nearest||m.gap<nearest.gap)nearest=m;
      }
      row.gapMm=auditRound(nearest.gap*doc.scale);
      if(status==='fixed')row.beforeMm=c.gapMm;
      else row.at=nearest.at;
    }
    if(row.at)row.at=row.at.map(auditRound);
    if(status==='open'){c.at=row.at;c.gapMm=row.gapMm}
    if(c.wire&&status==='open'){
      const line=scene.lines.get(ref);
      if(!line.e.locked)row.repairRef=ref;
      else if(c.kind==='wire-crossing'&&!scene.lines.get(c.other).e.locked)row.repairRef=c.other;
    }
    issues.push(row);
  }
  for(const c of conflicts)append(c,'open');
  for(const c of previous)if(!open.has(issueKey(c)))append(c,'fixed');
  for(const o of scene.outlets)if(!wired.has(o.ref))append({kind:'no-endpoint',outlet:o.ref,at:o.xy},'review');
  for(const ref of scene.skipped){
    const e=entity(ref),p=e.coords?.[0];
    append({kind:'unchecked',ref,at:p?[p.x,p.y]:undefined},'skipped');
    issues.at(-1).reason=e.hidden?'hidden':e.unsupported||e.type;
  }
  return issues;
}

export function csvCell(v){
  if(typeof v==='number')return String(v);
  const s=String(v??'');
  return '"'+(/^\s*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
}
export function issuesCSV(audit){
  const rows=[['issue','status','kind','ref','layer','label','other','other_layer','x','y','unit','margin_mm','before_gap_mm','gap_mm','reason'],
    ...audit.issues.map(i=>[i.id,i.status,i.kind,i.ref,i.layer,i.label,i.other,i.otherLayer,i.at?.[0],i.at?.[1],audit.unit,
      audit.clearanceMm,i.beforeMm,i.gapMm,i.reason])];
  return rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
