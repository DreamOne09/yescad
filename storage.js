// A front wall is the top edge of the drawing. All geometry is the Rust
// parser's normalized output. The caller never supplies an object ID.
function routeBounds(report){
  const byId=new Map(report.points.map(p=>[p.id,p]));
  const segment=(a,b)=>[Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y)];
  return report.routes.flatMap(r=>{
    const a=byId.get(r.from),b=byId.get(r.to);
    const corner=r.first==='x'?{x:b.x,y:a.y}:{x:a.x,y:b.y};
    return [segment(a,corner),segment(corner,b)];
  });
}

function frontWallSpans(report,depth){
  const h=report.height,wall=[],obstacles=[];
  for(const {kind,bounds:b} of report.objects){
    if(kind==='wall'&&b[1]===h&&b[3]===h)wall.push([b[0],b[2]]);
    else obstacles.push(b);
  }
  // Merge adjacent wall fragments before removing blocked spans.
  let free=[];
  for(const [x,u] of wall.sort((a,b)=>a[0]-b[0])){
    const prev=free.at(-1);
    if(prev&&x<=prev[1])prev[1]=Math.max(u,prev[1]);
    else free.push([x,u]);
  }
  obstacles.push(...report.seats.map(s=>s.bounds),...routeBounds(report));
  for(const {x,y} of [...report.points,...report.tags])obstacles.push([x,y,x,y]);
  for(const [x,,u,v] of obstacles){
    if(v<h-depth)continue;
    // Keep point and line obstacles out of the closed cabinet rectangle.
    free=free.flatMap(([l,r])=>[[l,Math.min(r,x-1)],[Math.max(l,u+1),r]].filter(([a,b])=>a<b));
  }
  return free;
}

export function addCabinets(original,design,draft){
  if(typeof original!=='string'||!original)throw new Error('Open an editable classroom plan with a whiteboard first.');
  const r=draft(original).report,h=r.height;
  const {cabinetWidthMm:w,cabinetDepthMm:d}=design;
  if(design.seats!==undefined&&r.seats.length!==design.seats)
    throw new Error('The original has '+r.seats.length+' desks. Your brief specifies '+design.seats+'.');
  const labels=r.tags.filter(t=>/^(?:whiteboard|白板)$/i.test(t.label));
  if(labels.length!==1)throw new Error('Expected exactly one Whiteboard or 白板 label.');
  const [label]=labels;
  const boxes=r.objects.filter(({kind,bounds:[x,y,u,v]})=>
    kind==='box'&&label.x>x&&label.x<u&&label.y>y&&label.y<v);
  if(boxes.length!==1||boxes[0].bounds[1]<h/2)throw new Error('The whiteboard must be inside a single box at the front of the plan.');
  if(r.tags.some(t=>/^(?:storage|cabinet|收納櫃|儲物櫃)$/i.test(t.label)&&t.y>=h-d))
    throw new Error('Storage already exists along the front wall. Check the current plan.');
  const [left,,right]=boxes[0].bounds;
  const free=frontWallSpans(r,d);
  const used=new Set([...r.points,...r.tags].map(p=>p.id));
  let counter=1;
  const choose=(side,a,b)=>{
    const target=Math.round((a+b-w)/2);
    const candidates=[];
    for(const [start,end] of free){
      const low=Math.max(start,a+(side==='right'?1:0)),high=Math.min(end,b-(side==='left'?1:0))-w;
      if(low<=high)candidates.push(Math.max(low,Math.min(high,target)));
    }
    if(!candidates.length)throw new Error('No clear '+w+' × '+d+' mm position on the '+side+' side of the whiteboard. No drawing changed.');
    const x=candidates.sort((i,j)=>Math.abs(i-target)-Math.abs(j-target)||i-j)[0];
    while(used.has('K'+counter))counter++;
    return {id:'K'+counter++,side,bounds:[x,h-d,x+w,h],widthMm:w,depthMm:d};
  };
  const added=[choose('left',0,left),choose('right',right,r.width)];
  const nl=original.includes('\r\n')?'\r\n':'\n';
  const records=['# Storage / front wall / dimensions in mm'];
  for(const {id,bounds:[x,y,u,v]} of added){
    records.push(['box',x,y,u,v].join(' '),['tag',Math.round((x+u)/2),Math.round((y+v)/2),id,'Storage'].join(' '));
  }
  const plan=original+(original.endsWith('\n')?'':nl)+records.join(nl)+nl;
  const after=draft(plan).report;
  if(['points','routes','length','seats'].some(k=>JSON.stringify(r[k])!==JSON.stringify(after[k]))||
     added.some(({bounds},i)=>!bounds.every((n,j)=>after.objects[r.objects.length+i]?.bounds[j]===n)))
    throw new Error('The storage edit failed geometry verification.');
  const action='Added two '+w+' x '+d+' mm cabinets, one on each side of the whiteboard.';
  const difference={unit:'mm',action,added,before:r.length,after:after.length,delta:{power:0,water:0,drain:0}};
  const notes=[action,'Front is at top. Existing furniture, outlets and routing are unchanged. Check clearances on site.'];
  const details=[...notes,...added.map(c=>c.id+'   '+c.side+'   '+c.bounds.join(', ')+' mm'),
    'The original is included. All earlier source lines were retained.'].join('\n')+'\n';
  return {plan,seats:r.seats.length,notes,difference,details};
}

// A separate markup drawing keeps the editable plan and DXF free of overlays.
export function markedDrawing(svg,difference){
  const region=([x,y,u,v],before=false)=>{
    const color=before?'#a54b0d':'#006c55';
    const dash=before?' stroke-dasharray="86 55"':'';
    return '<rect x="'+x+'" y="'+y+'" width="'+(u-x)+'" height="'+(v-y)+'" fill="'+color+'" fill-opacity="'+(before?0.03:0.13)+'" stroke="'+color+'" stroke-width="42"'+dash+'/>';
  };
  const marks=difference.added?difference.added.map(a=>region(a.bounds)):
    difference.desks.flatMap(d=>[region(d.from,true),region(d.to)]);
  const end=svg.lastIndexOf('</g>');
  if(end<0)throw new Error('Drawing cannot be annotated.');
  return svg.slice(0,end)+'<g data-changes="true" pointer-events="none">'+marks.join('')+'</g>'+svg.slice(end);
}
