export function resolveDesign(input) {
  const limits={widthMm:[8000,24000],depthMm:[6500,16000],seats:[1,48],
    rows:[1,8],aisleMm:[800,3000],shiftMm:[-5000,5000]};
  const allowed={
    office:['widthMm','depthMm','seats'],
    classroom:['widthMm','depthMm','seats','rows','aisleMm'],
    revision:['row','shiftMm']
  };
  if(!input||!Object.hasOwn(allowed,input.kind))throw new Error('Unknown design kind.');
  for(const [k,v] of Object.entries(input)){
    if(k==='kind')continue;
    if(!allowed[input.kind].includes(k))throw new Error('Unsupported parameter for this layout: '+k);
    if(k==='row'){
      if(!['front','back'].includes(v))throw new Error('Choose the front or back row.');
    }else if(!Number.isSafeInteger(v)||v<limits[k][0]||v>limits[k][1])
      throw new Error(k+' must be a whole number between '+limits[k].join(' and ')+'.');
  }
  if(input.kind==='revision'){
    if(!input.row||!input.shiftMm)throw new Error('Specify a row and a non-zero shift.');
  }else if((input.widthMm===undefined)!==(input.depthMm===undefined)){
    throw new Error('Provide both dimensions or leave the footprint unspecified.');
  }
  return {...input};
}

export function classroomPlan(design){
  const {widthMm:w=12000,depthMm:h=9000,seats=18,aisleMm:aisle=1400}=design;
  const rows=design.rows??[3,4,2,5,6,1,7,8].find(n=>seats%(2*n)===0 && seats/n<=10);
  if(!rows||seats%(2*rows)!==0)throw new Error('This layout requires the same number of desks on both sides of every row.');
  const half=seats/(rows*2);
  const left=Math.floor((w-aisle)/2),right=left+aisle;
  const pitch=(left-1050)/half;
  const dy=rows===1?0:(h-5100)/(rows-1);
  if(pitch<1180 || (rows>1&&dy<1170))throw new Error('Too little room for this desk grid. Change the footprint or row count.');
  const lines=['# Classroom / front at the top / dimensions in mm'];
  const add=(...parts)=>lines.push(parts.join(' '));
  const mid=Math.floor(w/2);
  add('sheet',w,h);
  add('wall',0,0,mid-500,0);add('door',mid-500,0,1000,'NE');
  add('wall',mid+500,0,w,0);add('wall',0,h,w,h);
  for(const x of [0,w]){
    add('wall',x,0,x,1500);add('window',x,1500,x,h-2200);add('wall',x,h-2200,x,h);
  }
  add('box',mid-1950,h-580,mid+1950,h-140);
  add('tag',mid,h-360,'B1','Whiteboard');
  add('box',mid-1250,h-1730,mid+1250,h-930);
  add('tag',mid,h-1330,'T1','Teacher');
  add('tag',Math.round(w*.22),645,'C1','Aisle-'+aisle+'mm');
  const centers=[];
  for(let i=0;i<half;i++)centers.push(Math.round(left-510-i*pitch));
  centers.reverse();
  for(let i=0;i<half;i++)centers.push(Math.round(right+510+i*pitch));
  const n=centers.length;
  const powerX=i=>centers[i]+(i<half?-270:270);
  const sid=i=>'S'+String(i+1).padStart(2,'0');
  for(let col=0;col<n;col++){
    add('point','P'+(col+1),'power',powerX(col),h-2160);
    if(col)add('link','P'+col,'P'+(col+1),'x');
  }
  for(let row=0;row<rows;row++){
    const y=rows===1?Math.round((h-1500)/2):Math.round(1800+row*dy);
    for(const [col,x] of centers.entries()){
      const i=row*n+col;
      add('seat',x-510,y-420,x+510,y+420);
      add('point',sid(i),'power',powerX(col),y+270);
    }
  }
  for(let i=0;i<seats;i++)add('link',i+n<seats?sid(i+n):'P'+(1+i%n),sid(i),'y');
  const assumptions=['widthMm','depthMm','seats','rows','aisleMm'].filter(k=>design[k]===undefined);
  const dims=design.widthMm?'Requested':'Assumed';
  return {plan:lines.join('\n')+'\n',seats,rows,aisle,assumptions,
    notes:[seats+' student desks in '+rows+' rows. '+aisle+' mm centre aisle. One outlet per desk. Whiteboard and teacher table at front.',
      dims+' footprint of '+w/1000+' x '+h/1000+' m. '+(assumptions.length?'Defaults used for '+assumptions.join(', ')+'.':'Furniture sizes and electrical paths are illustrative.')]};
}

// Associate each seat with the sole power point inside its original bounds.
// The original text (including CRLF and comments) is carried into the archive.
export function reviseRow(original,design,draft,batch){
  if(typeof original!=='string'||!original)throw new Error('Supply the original editable plan to revise a row.');
  const old=draft(original).report;
  if(!old.seats.length)throw new Error('No individual desks found. Supply a plan containing seat records.');
  const center=s=>s.bounds[1]+s.bounds[3];
  const y=(design.row==='back'?Math.min:Math.max)(...old.seats.map(center));
  const row=old.seats.filter(s=>center(s)===y);
  const ids=new Set();
  const within=(p,[x,y,u,v])=>p.x>=x&&p.x<=u&&p.y>=y&&p.y<=v;
  const moves=row.map(seat=>{
    const inside=old.points.filter(p=>within(p,seat.bounds));
    if(inside.length!==1||inside[0].system!=='power'||!inside[0].connected||ids.has(inside[0].id))
      throw new Error('Each selected desk must have one unambiguous power point.');
    ids.add(inside[0].id);
    return {id:inside[0].id,dx:0,dy:design.shiftMm};
  });
  const moved=batch(original,moves);
  const lines=moved.plan.split('\n');
  const furniture=[];
  for(const [i,line] of lines.entries()){
    const [kind,x,y,u,v]=line.split('#')[0].trim().split(/\s+/);
    if(kind==='box'||kind==='desk')furniture.push([+x,+y,+u,+v]);
    if(kind==='door')furniture.push([+x,+y,+x+Number(u),+y+Number(u)]);
    if(kind==='wall'||kind==='window')furniture.push([Math.min(+x,+u),Math.min(+y,+v),Math.max(+x,+u),Math.max(+y,+v)]);
    if(kind==='seat'&&!row.some(s=>s.line===i+1))furniture.push([+x,+y,+u,+v]);
  }
  const desks=row.map(({bounds,line})=>{
    const [x,y,u,v]=bounds;
    const to=[x,y+design.shiftMm,u,v+design.shiftMm];
    const low=Math.min(y,to[1]),high=Math.max(v,to[3]);
    if(to[1]<0||to[3]>old.height||furniture.some(([a,b,c,d])=>x<c&&u>a&&low<d&&high>b) ||
       old.points.some(p=>!ids.has(p.id)&&within(p,[x,low,u,high])))
      throw new Error('Desk movement conflicts with another object. No drawing changed.');
    lines[line-1]=lines[line-1].replace(/^(\s*seat\s+\+?\d+\s+)\+?\d+(\s+\+?\d+\s+)\+?\d+/,(_,a,b)=>a+to[1]+b+to[3]);
    return {line,from:bounds,to};
  });
  const plan=lines.join('\n');
  const after=draft(plan).report;
  if(after.seats.length!==old.seats.length || after.links!==old.links ||
      moved.changes.some(c=>!after.points.some(p=>p.id===c.id&&p.x===c.to[0]&&p.y===c.to[1]&&p.connected)) ||
      desks.some(d=>!after.seats.some(s=>s.line===d.line&&s.bounds.every((v,i)=>v===d.to[i]))))
    throw new Error('Revision verification failed.');
  const {changes,before,delta}=moved;
  const action='Moved '+desks.length+' '+design.row+'-row desks and their power points '+Math.abs(design.shiftMm)+' mm '+(design.shiftMm>0?'forward':'backward')+'.';
  const difference={unit:'mm',action,desks,points:changes,before,after:after.length,delta};
  const details=[action,'Front is the top of the drawing. All other source lines were retained.',
    ...Object.keys(before).map(k=>k+'   '+before[k]+' -> '+after.length[k]+' mm   ('+(delta[k]>0?'+':'')+delta[k]+' mm)'),
    ...desks.map(d=>'Desk on source line '+d.line+'   '+d.from.join(', ')+' -> '+d.to.join(', ')),
    ...changes.map(c=>c.id+'   '+c.from.join(', ')+' -> '+c.to.join(', '))].join('\n')+'\n';
  return {plan,difference,details,seats:after.seats.length,
    notes:[action,'Front is at top. Power length changed by '+delta.power+' mm. Other plan records are unchanged.']};
}
