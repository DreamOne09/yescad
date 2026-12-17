// Operations shared by the local playground, CLI, and MCP server.
export function makeTools(draft) {
  function movePoint(source, id, dx, dy) {
    const {changes,...summary}=batch(source,[{id,dx,dy}]);
    return {...summary,...changes[0]};
  }

  function schedule(report) {
    const rows = [['system','from_id','to_id','first_axis','length_mm']];
    for (const route of report.routes) {
      rows.push([route.system,route.from,route.to,route.first,route.length]);
    }
    // Guard leading hyphens when the file is opened in a spreadsheet.
    return rows.map(row => row.map(v => String(v).replace(/^-/,"'-")).join(',')).join('\r\n')+'\r\n';
  }

  // Read-only inventory. Keep numbers in drawing units and count omitted
  // entities explicitly. Do not expand INSERT references or block definitions.
  function inspectDxf(text) {
    if (typeof text!=='string' || text.length>4000000 || text.includes('\0')) {
      throw new Error('Expected a text DXF up to 4 million characters');
    }
    const rows=text.replace(/^\uFEFF/,'').trimEnd().split(/\r\n|\n|\r/);
    if (rows.length%2 || rows.length>500000) throw new Error('Expected up to 250000 DXF group pairs');
    let section='', inSection=false, sawEntities=false, end=false;
    let entity='', fields=new Map();
    const layers=new Map();
    const number=key=>{
      const raw=fields.get(key);
      if (!raw || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(+raw))
        throw new Error('Invalid LINE coordinates');
      return +raw;
    };
    function flush() {
      if (section!=='ENTITIES'||!entity) return;
      const name=fields.get(8)||'0';
      if (name.length>255) throw new Error('Layer name too long');
      if (!layers.has(name)) layers.set(name,{layer:name,lines:0,length:0,skipped:0});
      const layer=layers.get(name);
      if (entity!=='LINE' || (fields.get(67)||'0')!=='0'||(fields.get(410)||'Model').toLowerCase()!=='model') {layer.skipped++;return}
      layer.length+=Math.hypot(number(11)-number(10),number(21)-number(20));
      if (!Number.isFinite(layer.length)) throw new Error('Invalid LINE length');
      layer.lines++;
    }
    for(let i=0;i<rows.length;i+=2) {
      const key=rows[i].trim(), value=rows[i+1].trim();
      if(!/^\d+$/.test(key)) throw new Error('Invalid DXF group code');
      if(+key===999) continue;
      if(end) throw new Error('Unexpected data after EOF');
      if(inSection) {
        if(+key!==2) throw new Error('Expected a DXF section name');
        section=value;inSection=false;
        if(value==='ENTITIES') sawEntities=true;
      } else if(+key===0) {
        flush();fields.clear();entity='';
        if(value==='SECTION') {
          if(section) throw new Error('Nested DXF sections');
          inSection=true;
        } else if(value==='ENDSEC') section='';
        else if(value==='EOF') end=true;
        else entity=value;
      } else if(section==='ENTITIES') fields.set(+key,value);
    }
    if(!sawEntities||!end||section||inSection) throw new Error('Expected a complete DXF with ENTITIES and EOF');
    return {unit:'drawing units',scope:'XY lengths of model-space LINE only. Symbols made of lines count too. Other entities are skipped.',layers:[...layers.values()]};
  }
  // Resolve all offsets against one revision and validate the final drawing.
  // Moving adjacent points together may pass through a temporary collision.
  function batch(source,moves){
    if(!Array.isArray(moves)||moves.length<1||moves.length>64) throw new Error('Expected 1 to 64 moves');
    const before=draft(source).report;
    const lines=source.split('\n'), used=new Set();
    const changes=moves.map(({id,dx,dy})=>{
      if(used.has(id)) throw new Error('Only one move per point per proposal');
      used.add(id);
      if(![dx,dy].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=100000)||(!dx&&!dy))
        throw new Error('Expected nonzero movement in whole millimetres');
      const p=before.points.find(point=>point.id===id);
      if(!p) throw new Error('Unknown point ID');
      const x=p.x+dx,y=p.y+dy;
      if(x<0||y<0||x>before.width||y>before.height) throw new Error('Coordinate outside the sheet');
      lines[p.line-1]=lines[p.line-1].replace(
        /^(\s*point\s+\S+\s+\S+\s+)\+?\d+(\s+)\+?\d+/,
        (_,head,gap)=>head+x+gap+y
      );
      return {id,system:p.system,from:[p.x,p.y],to:[x,y]};
    });
    const plan=lines.join('\n');
    const after=draft(plan).report;
    const delta=Object.fromEntries(Object.keys(before.length).map(k=>[k,after.length[k]-before.length[k]]));
    return {plan,changes,unit:'mm',before:before.length,after:after.length,delta};
  }
  return {movePoint,schedule,inspectDxf,batch};
}
