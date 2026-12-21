import {dxfCoords,dxfValue,dxfNumber,dxfLabel,dxfUnsupported} from './dxf-reader.js';
import {vectorPDF} from './pdf.js';

// A review plot, independent of the original file's layouts and plot styles.
// Keep marks in a second SVG. Never put them back into the source drawing.
export function dxfShapes(doc){
  const shapes=[],skipped=new Map(Object.entries(doc.omitted));
  let budget=100000,visits=0;
  const skip=kind=>skipped.set(kind,(skipped.get(kind)||0)+1);
  const identity=([x,y])=>[x,y];
  function draw(e,ref,transform=identity,layer=e.layer,angle=0,scale=1,depth=0){
    if(++visits>50000)throw new Error('Too many nested objects for a review plot.');
    const unknown=dxfUnsupported(e);
    if(unknown||depth>6){skip(unknown||'deep block');return}
    if(doc.layers.get(layer.toUpperCase())?.hidden||dxfNumber(e,60)){skip('hidden');return}
    const points=dxfCoords(e),{x,y}=points[0],rotation=dxfNumber(e,50);
    const plot=(list,extra={})=>{
      if((budget-=list.length)<0)throw new Error('Plot too complex. Export just the relevant area.');
      const coords=list.map(transform);
      if(coords.some(p=>p.some(n=>!Number.isFinite(n)||Math.abs(n)>1e13)))throw new Error('Plot outside supported coordinate range.');
      shapes.push({ref,layer,coords,...extra});
    };
    if(e.type==='INSERT'){
      const block=doc.blocks.get(e.name.toUpperCase());
      if(!block||block.external||e.name.startsWith('*')){skip('unresolved block');return}
      const sx=dxfNumber(e,41,1),sy=dxfNumber(e,42,1),rad=rotation*Math.PI/180;
      const apply=([u,v])=>{
        const a=(u-block.base[0])*sx,b=(v-block.base[1])*sy;
        return transform([x+a*Math.cos(rad)-b*Math.sin(rad),y+a*Math.sin(rad)+b*Math.cos(rad)]);
      };
      const start=shapes.length;
      for(const member of block.items)
        draw(member,ref,apply,member.layer==='0'?layer:member.layer,angle+rotation,scale*Math.abs(sy),depth+1);
      if(shapes.length===start)skip('empty block');
      for(const attr of e.attrs)if(!(dxfNumber(attr,70)&1))
        draw(attr,ref,transform,attr.layer==='0'?layer:attr.layer,angle,scale,depth+1);
    }else if(['TEXT','MTEXT','ATTRIB'].includes(e.type)){
      const label=dxfLabel(e);
      if(!label.trim())return;
      if(label.length>300||/\\|[{}]|%%|%</.test(label)){skip('formatted text');return}
      const h=dxfNumber(e,40)*scale;
      if(!Number.isFinite(h)||h<=0||h>1e11){skip('text height');return}
      let origin=[x,y],tilt=angle+rotation;
      if(e.type==='MTEXT'){
        if(e.fields.has(11))tilt=angle+Math.atan2(dxfNumber(e,21),dxfNumber(e,11))*180/Math.PI;
        origin=[x,y-dxfNumber(e,40)];
      }else if(points.length>1&&(dxfNumber(e,72)||dxfNumber(e,e.type==='ATTRIB'?74:73))){
        origin=[points[1].x,points[1].y];
        if([1,2].includes(dxfNumber(e,72)))origin[0]-=dxfNumber(e,40)*label.length*.55*dxfNumber(e,72)/2;
      }
      plot([origin],{label,h,tilt});
    }else if(e.type==='LINE'||e.type==='LWPOLYLINE'){
      const list=points.map(p=>[p.x,p.y]);
      if(e.type==='LWPOLYLINE'&&(dxfNumber(e,70)&1))list.push(list[0]);
      plot(list);
    }else if(e.type==='POINT')plot([[x,y]],{dot:true});
    else if(e.type==='CIRCLE'||e.type==='ARC'){
      const radius=dxfNumber(e,40),start=e.type==='ARC'?rotation:0;
      const arc=e.type==='ARC'?((dxfNumber(e,51)-start)%360+360)%360||360:360;
      const n=Math.max(6,Math.ceil(arc/7.5));
      if(radius<=0)throw new Error('Invalid arc or circle radius.');
      plot(Array.from({length:n+1},(_,i)=>{
        const a=(start+arc*i/n)*Math.PI/180;
        return [x+radius*Math.cos(a),y+radius*Math.sin(a)];
      }));
    }
  }
  for(const e of doc.entities)if(!e.hidden&&!e.unsupported)draw(e,e.ref);
  if(!shapes.length)throw new Error('No supported model geometry to plot. Keep the original DXF.');
  return {shapes,skipped:Object.fromEntries(skipped)};
}
function dxfFit(sets){
  let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
  for(const {shapes} of sets)for(const s of shapes)for(const [x,y] of s.coords){
    l=Math.min(l,x);r=Math.max(r,x+(s.label?s.h*s.label.length*.68:0));
    t=Math.max(t,y+(s.h||0));b=Math.min(b,y);
  }
  const scale=Math.min(1020/Math.max(1,r-l),576/Math.max(1,t-b));
  return ([x,y])=>[+(550+(x-(l+r)/2)*scale).toFixed(3),+(316-(y-(t+b)/2)*scale).toFixed(3),scale];
}
function dxfPaint(layer){
  if(/COL|OBST|KEEP[-_ ]?OUT|NO[-_ ]?WIRE|柱|禁佈線/i.test(layer))return ['#c75b28',3];
  if(/^(?:E-)?(?:WIRE|CIRCUIT|WIRING|配線)/i.test(layer))return ['#9a5ba8',2];
  if(/^(E-|ELEC)|POWER|OUTLET|SOCKET/i.test(layer))return ['#bd471a',1.8];
  if(/WALL|STRUCT/i.test(layer))return ['#122631',3.4];
  if(/HVAC|WATER|GLAZ|PLUMB/i.test(layer))return ['#107d86',1.5];
  if(/FURN|GRID/i.test(layer))return ['#758896',1.1];
  return ['#324955',1.45];
}
function dxfXml(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function dxfRender(set,fit,changed=new Set(),old=null,detours=new Set()){
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 632" role="img" aria-label="DXF model space review"><rect width="1100" height="632" fill="white"/>'];
  const ops=['q 1 0 0 -1 46 737 cm 1 J 1 j'],regions=new Map();
  function include(ref,x,y,u=x,v=y){
    const [a,b,c,d]=regions.get(ref)??[x,y,x,y];
    regions.set(ref,[Math.min(a,x),Math.min(b,y),Math.max(c,u),Math.max(d,v)]);
  }
  function paint(s,ghost){
    const [ink,width]=dxfPaint(s.layer),selected=changed.has(s.ref);
    const col=ghost?'#ac5625':selected?'#008168':ink;
    const coords=s.coords.map(fit),[x,y,scale]=coords[0];
    const rgb=col.slice(1).match(/../g).map(n=>(parseInt(n,16)/255).toFixed(3)).join(' ');
    if(ghost&&s.label)return;
    if(s.label){
      const height=+Math.min(62,Math.max(5.5,s.h*scale)).toFixed(2);
      const label=s.label.replace(/[\x00-\x1f]/g,' '),angle=-s.tilt;
      svg.push('<text transform="translate('+x+' '+y+') rotate('+angle+')" font-size="'+height+'" font-family="Arial, sans-serif" fill="'+col+'">'+dxfXml(label)+'</text>');
      const ascii=/^[\x20-\x7e]+$/.test(label);
      const pdfText=ascii?'('+label.replace(/[\\()]/g,'\\$&')+')':'<'+label.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('')+'>';
      const cos=Math.cos(angle*Math.PI/180).toFixed(6),sin=Math.sin(angle*Math.PI/180).toFixed(6);
      ops.push('BT /'+(ascii?'R':'C')+' '+height+' Tf '+rgb+' rg '+[cos,sin,sin,-cos,x,y].join(' ')+' Tm '+pdfText+' Tj ET');
      if(selected)include(s.ref,x,y-height,x+height*label.length*.63,y+3);
      return;
    }
    const line=s.dot?[[x-3,y],[x+3,y],[x,y],[x,y-3],[x,y+3]]:coords;
    const routed=!ghost&&detours.has(s.ref);
    svg.push('<polyline points="'+line.map(([a,b])=>a+','+b).join(' ')+'" stroke="'+col+'" fill="none" stroke-width="'+(routed?3.4:width)+'"'+(ghost?' stroke-dasharray="5 4"':'')+(routed?' data-change="'+s.ref+'"':'')+'/>');
    if(routed)for(const [u,v] of line.slice(1,-1))svg.push('<circle cx="'+u+'" cy="'+v+'" r="4.5" fill="'+col+'"/>');
    if(!ghost){
      ops.push(rgb+' RG '+width+' w '+line.map(([a,b],i)=>a+' '+b+(i?' l':' m')).join(' ')+' S');
      if(selected)for(const [a,b] of line)include(s.ref,a,b);
    }
  }
  if(old)for(const s of old.shapes)if(changed.has(s.ref))paint(s,true);
  for(const s of set.shapes)paint(s,false);
  for(const [ref,[x,y,u,v]] of regions)if(!detours.has(ref))
    svg.push('<rect data-change="'+ref+'" x="'+(x-8)+'" y="'+(y-8)+'" width="'+(u-x+16)+'" height="'+(v-y+16)+'" stroke="#00765e" fill="#19b894" fill-opacity=".10" stroke-width="2"/>');
  svg.push('</svg>');ops.push('Q');
  return {svg:svg.join(''),ops,regions};
}
export function dxfPreview(doc){
  const set=dxfShapes(doc);
  const fit=dxfFit([set]);
  return {svg:dxfRender(set,fit).svg,skipped:set.skipped,fit};
}
export function dxfSheets(doc,updated,changes,proposal,routing){
  const base=dxfShapes(doc),next=dxfShapes(updated),fit=dxfFit([base,next]);
  const original=dxfRender(base,fit),final=dxfRender(next,fit);
  const detours=new Set(changes.filter(c=>c.rerouted).map(c=>c.ref));
  const marked=dxfRender(next,fit,new Set(changes.map(c=>c.ref)),base,detours);
  if(changes.some(c=>!marked.regions.has(c.ref)))throw new Error('One edited object could not be drawn in the review. No files written.');
  // Use the same frame for each tab. Centre on the user-selected symbols,
  // even if the attached wire reaches across the entire floor.
  let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
  for(const c of changes)if(c.from||c.rerouted){
    const [a,b,u,v]=marked.regions.get(c.ref),[x,y]=fit(c.from??c.before[0]);
    x1=Math.min(x1,a,x);y1=Math.min(y1,b,y);
    x2=Math.max(x2,u,x);y2=Math.max(y2,v,y);
  }
  const w=Math.min(1100,Math.max(176,x2-x1+90,(y2-y1+65)*1100/632)),h=w*632/1100;
  const detail=[Math.min(1100-w,Math.max(0,(x1+x2-w)/2)),Math.min(632-h,Math.max(0,(y1+y2-h)/2)),w,h];
  const count=Object.values(next.skipped).reduce((a,b)=>a+b,0);
  const text=(x,y,t,size=12,font='R')=>'BT /'+font+' '+size+' Tf '+x+' '+y+' Td ('+t+') Tj ET';
  const ops=['0.07 0.15 0.19 rg 0 756 1191 86 re f','0.77 0.98 0.38 rg',
    text(44,790,'YesCAD',25,'B'),'1 1 1 rg',text(189,791,'DXF revision',23,'B'),
    text(920,792,'MODEL SPACE   /   A3   /   REVIEW',12,'B'),...final.ops,
    '0.85 0.89 0.88 RG 1 w 45 92 m 1146 92 l S','0.07 0.15 0.19 rg',
    text(46,65,changes.length+' edited object'+(changes.length===1?'':'s')+'    /    '+doc.entities.length+' source objects    /    Units: '+(doc.unit||'unknown')+'    /    '+count+' plot omission'+(count===1?'':'s'),14,'B'),
    text(46,38,'Partial review only. Check the revised DXF for original layers, plot styles, unsupported objects and dimensions. Not for construction.',12)];
  if(routing?.issues.length){
    const n=status=>routing.issues.filter(row=>row.status===status).length;
    ops.push(text(628,65,'XY  /  '+routing.clearanceMm+' mm margin    '+n('fixed')+' fixed    '+n('open')+' open    '+
      n('review')+' to review    '+n('skipped')+' unchecked    '+routing.unclassified.length+' unclassified layers',11,'B'));
  }
  const rejected=proposal?dxfRender(dxfShapes(proposal),fit,detours,null,detours).svg
    .replaceAll('#008168','#cf3b18').replaceAll('#00765e','#cf3b18').replaceAll('#19b894','#ff7244'):undefined;
  return {original:original.svg,final:final.svg,marked:marked.svg,rejected,skipped:next.skipped,detail,fit,pdf:vectorPDF(ops,true)};
}
