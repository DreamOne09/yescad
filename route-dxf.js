import {readDXF,dxfNumber,dxfValue} from './dxf-reader.js';

// Geometry can grow or shrink, so verify ordinary field patches first, then
// splice only the validated wire records. Keep the original handle, owner,
// entity attributes, layer, style and any untouched source bytes in place.
export function writeRoutes(doc,replacements){
  const lines=doc.text.split('\n'),out=[];
  let index=0;
  for(const e of doc.entities){
    const path=replacements.get(e.ref);
    if(!path)continue;
    const fail=()=>{throw new Error('Protected wire '+e.ref+'. Use a simple planar LINE or open LWPOLYLINE in a modern DXF.')};
    if(!e.end||e.start<index||e.locked||e.hidden||e.unsupported||!['LINE','LWPOLYLINE'].includes(e.type))fail();
    if(doc.version&&Number(doc.version.slice(2))<1015)fail();
    if(!path.every(p=>p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e12)))fail();
    if([91,102,360].some(k=>e.fields.has(k))||[40,41,42].some(k=>e.fields.get(k)?.some(p=>Number(p.value)!==0)))fail();
    if(e.type==='LWPOLYLINE'&&((dxfNumber(e,70)&1)||e.fields.get(90)?.length!==1))fail();
    const subclasses=e.fields.get(100)?.map(p=>p.value)??[];
    if(subclasses.length&&subclasses.join('/')!=='AcDbEntity/'+(e.type==='LINE'?'AcDbLine':'AcDbPolyline'))fail();
    const cr=lines[e.start].endsWith('\r')?'\r':'';
    const emit=(key,value)=>out.push(String(key).padStart(3)+cr,String(value)+cr);
    for(;index<e.start;index++)out.push(lines[index]);
    let vertices=false;
    for(;index<e.end;index+=2){
      const key=Number(lines[index]),value=lines[index+1].trim();
      if(key===0&&e.type==='LINE'){out.push(lines[index],'LWPOLYLINE'+cr);continue}
      if(key===100&&value==='AcDbLine'){out.push(lines[index],'AcDbPolyline'+cr);continue}
      if(key===90&&e.type==='LWPOLYLINE'){out.push(lines[index],String(path.length)+cr);continue}
      if(key===10&&!vertices){
        if(e.type==='LINE'){emit(90,path.length);emit(70,0)}
        for(const [x,y] of path){emit(10,x);emit(20,y)}
        vertices=true;
      }
      if([10,20,30,11,21,31,40,41,42].includes(key))continue;
      out.push(lines[index],lines[index+1]);
    }
    if(!vertices)fail();
  }
  for(;index<lines.length;index++)out.push(lines[index]);
  const result=readDXF(out.join('\n'),doc.unit??undefined);
  if(result.entities.length!==doc.entities.length)throw new Error('Unexpected object count after routing.');
  for(const [i,old] of doc.entities.entries()){
    const e=result.entities[i];
    if(old.layer!==e.layer||dxfValue(old,5)!==dxfValue(e,5)||dxfValue(old,330)!==dxfValue(e,330)||
        e.type!==(replacements.has(old.ref)?'LWPOLYLINE':old.type))throw new Error('Unexpected DXF object change.');
  }
  return result;
}
