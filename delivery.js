import {interpret} from './briefs.js';
import {resolveDesign,classroomPlan,reviseRow} from './layout.js';
import {addCabinets,markedDrawing} from './storage.js';

export function officePlan(design) {
  const seats=design.seats??12;
  if(seats<1||seats>40)throw new Error('The office recipe supports 1 to 40 workstations.');
  const width=design.widthMm??Math.max(12000,5900+Math.ceil(seats/4)*1400);
  const height=design.depthMm??(seats>12?9000:8000);
  if(width<10000||height<7000||width>24000||height>16000)
    throw new Error('Use an office between 10 and 24 m wide and 7 and 16 m deep, or supply a custom plan.');
  const split=width-4100, divider=Math.floor(height/2);
  const maxCols=Math.floor((split-1800)/1400),maxRows=Math.floor((height-3300)/1250);
  if(maxCols*maxRows<seats)throw new Error('The requested seats exceed this template’s grid. Use a larger footprint or a custom layout.');
  const cols=Math.max(Math.ceil(seats/maxRows),Math.min(maxCols,Math.ceil(Math.sqrt(seats*1.4)),seats));
  const rows=Math.ceil(seats/cols);
  const lines=['# Office concept / integer mm / lower left origin',
    'sheet '+width+' '+height];
  const add=(...args)=>lines.push(args.join(' '));
  const wall=(...p)=>add('wall',...p);
  wall(0,0,900,0);
  add('door',900,0,1000,'NE');
  wall(1900,0,width,0);wall(width,0,width,height);wall(0,height,0,0);
  for(const [l,r] of [[0,split],[split,width]]){
    wall(l,height,l+650,height);
    add('window',l+650,height,r-650,height);
    wall(r-650,height,r,height);
  }
  wall(split,0,split,650);
  add('door',split,650,950,'EN');
  wall(split,1600,split,divider+600);
  add('door',split,divider+600,950,'EN');
  wall(split,divider+1550,split,height);
  wall(split,divider,width,divider);
  const labelX=cols%2===0?Math.floor(split/2)+350:Math.floor(split/2)-Math.floor((split-1800)/(2*cols))+350;
  add('tag',cols===1?Math.floor(split/2)-650:labelX,height-1300,'A01','Studio');
  add('tag',split+2050,height-1100,'A02','Meeting');
  add('tag',split+1100,divider-650,'A03','Pantry');
  add('desk',split+1090,divider+1090,width-610,height-1680);
  add('box',width-720,350,width-200,divider-350);
  for(const y of [720,1660])add('box',width-645,y,width-275,y+740);
  const centers=Array.from({length:cols},(_,i)=>Math.round(900+(i+.5)*(split-1800)/cols));
  const outlets=[];
  for(let i=0;i<seats;i++){
    const cx=centers[i%cols];
    const cy=Math.round(1700+(Math.floor(i/cols)+.5)*(height-3300)/rows);
    add('seat',cx-590,cy-515,cx+590,cy+515);
    outlets.push([cx+350,cy+295]);
  }
  const power=[[520,1300],[520,height-545],...centers.map(x=>[x+350,height-545]),
    [split+650,height-545],[width-540,height-545]];
  const water=[[width-1380,550],[width-1380,1630],[width-1380,divider-600]];
  const drain=[[width-2080,550],[width-2080,1630],[width-2080,divider-1290]];
  for(const [system,prefix,coords] of [['power','E',power],['water','W',water],['drain','D',drain]]){
    const id=i=>prefix+String(i+1).padStart(2,'0');
    coords.forEach(([x,y],i)=>add('point',id(i),system,x,y));
    for(let i=1;i<coords.length;i++)add('link',id(i-1),id(i),coords[i][0]===coords[i-1][0]?'y':'x');
  }
  const deskID=i=>'S'+String(i+1).padStart(2,'0');
  outlets.forEach(([x,y],i)=>add('point',deskID(i),'power',x,y));
  for(let i=0;i<seats;i++){
    const above=i+cols<seats?deskID(i+cols):'E'+String(3+i%cols).padStart(2,'0');
    add('link',above,deskID(i),'y');
  }
  return {plan:lines.join('\n')+'\n',seats,assumedSize:!design.widthMm,assumedSeats:!design.seats};
}

// A stored ZIP with UTF-8 entry names and a reproducible timestamp.
// The browser and Node export identical bytes without a compressor dependency.
export function packFiles(files){
  const encoder=new TextEncoder();
  const bytes=value=>typeof value==='string'?encoder.encode(value):value;
  const words=(...fields)=>new Uint8Array(fields.flatMap(([value,count])=>
    Array.from({length:count},(_,j)=>(value>>>(8*j))&255)));
  const concat=parts=>{
    const data=new Uint8Array(parts.reduce((sum,v)=>sum+v.length,0));
    let cursor=0;
    for(const part of parts){data.set(part,cursor);cursor+=part.length}
    return data;
  };
  const body=[],directory=[];
  let offset=0;
  for(const [filename,value] of Object.entries(files)){
    const name=bytes(filename),data=bytes(value);
    let crc=-1;
    for(const byte of data){
      crc^=byte;
      for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const common=[[20,2],[2048,2],[0,2],[0,2],[33,2],[~crc,4],[data.length,4],[data.length,4],[name.length,2],[0,2]];
    const head=words([0x04034b50,4],...common);
    body.push(head,name,data);
    directory.push(words([0x02014b50,4],[20,2],...common,[0,2],[0,2],[0,2],[0,4],[offset,4]),name);
    offset+=head.length+name.length+data.length;
  }
  const cd=concat(directory),count=directory.length/2;
  return concat([...body,cd,words([0x06054b50,4],[0,2],[0,2],[count,2],[count,2],[cd.length,4],[offset,4],[0,2])]);
}

export function makeDelivery(draft,schedule,inspectDxf,drawingPDF,batch){
  return function deliver(brief,source,{original,design}={}){
    if(typeof brief!=='string'||!brief.trim()||brief.length>3000)throw new Error('Supply a brief of 1 to 3000 characters.');
    if(source!==undefined&&(design||original!==undefined))throw new Error('Choose a custom drawing or a design, not both.');
    const intent=source===undefined?resolveDesign(design??interpret(brief)):null;
    const editing=['revision','storage'].includes(intent?.kind);
    if(original!==undefined&&!editing)throw new Error('Use a revision request with an original plan.');
    const template=!intent?null:intent.kind==='revision'?reviseRow(original,intent,draft,batch)
      :intent.kind==='storage'?addCabinets(original,intent,draft)
      :intent.kind==='classroom'?classroomPlan(intent):officePlan(intent);
    const plan=template?template.plan:source;
    const doc=draft(plan);
    const r=doc.report;
    if(template && (r.seats.length!==template.seats||intent.widthMm&&intent.widthMm!==r.width||intent.depthMm&&intent.depthMm!==r.height))
      throw new Error('Layout did not meet the required seat count or dimensions.');
    if(template&&!editing){
      for(const {bounds:[x,y,u,v]} of r.seats){
        const matches=r.points.filter(p=>p.system==='power'&&p.x>x&&p.x<u&&p.y>y&&p.y<v&&p.connected);
        if(matches.length!==1)throw new Error('Each desk must contain one connected power point.');
      }
      if(r.points.some(p=>!p.connected))throw new Error('Unconnected point in generated plan.');
    }
    const layers=inspectDxf(doc.dxf).layers;
    for(const [system,name] of [['power','E-POWER'],['water','P-WATER'],['drain','P-DRAIN']]){
      if((layers.find(layer=>layer.layer===name)?.length??0)!==r.length[system])throw new Error('Route length check failed.');
    }
    const notes=template?.notes??(template?[
      'Office template. '+template.seats+' workstations'+(template.assumedSeats?' (assumed)':'')+', one power point per desk, one meeting room and one pantry.',
      (template.assumedSize?'Assumed footprint':'Requested footprint')+' of '+r.width/1000+' x '+r.height/1000+' m. Furniture and service locations are illustrative.'
    ]:['Based on the supplied plan. Geometry and placement have not been field verified.',
      'Only the geometry in this drawing has been measured. Check the source against the brief.']);
    const mode=!intent?'supplied-plan':editing?intent.kind:intent.kind+'-template';
    const summary={mode,notes,width:r.width,height:r.height,design:intent,
      workstations:r.seats.length,unit:'mm',length:r.length,points:r.points.length,
      ...(template?.difference?{revision:template.difference}:{}),
      isolated:r.points.filter(p=>!p.connected).map(p=>p.id)};
    const csv=['id,system,x_mm,y_mm,connected',...r.points.map(p=>[p.id.replace(/^-/,"'-"),p.system,p.x,p.y,p.connected].join(','))].join('\r\n')+'\r\n';
    const files={
      'overview.pdf':drawingPDF(doc,summary),
      'drawing.plan':plan,'drawing.svg':doc.svg,'drawing.dxf':doc.dxf,
      'routes.csv':schedule(r),'points.csv':csv,
      'report.json':JSON.stringify({...r,delivery:summary},null,2)+'\n',
      'NOTES.txt':notes.join('\n')+'\n\nOpen drawing.dxf as millimetres. Edit drawing.plan in YesCAD.\nThe PDF uses ASCII IDs for non-ASCII spaces. Full labels appear in the SVG.\nFor concept review only. No elevation, clearance, load, slope, allowance or compliance checks. Do not use for construction or procurement.\n'
    };
    if(template?.difference){
      files['original.plan']=original;
      files['changes.json']=JSON.stringify(template.difference,null,2)+'\n';
      files['changes.txt']=template.details;
      files['changes.svg']=markedDrawing(doc.svg,template.difference);
    }
    return {files,archive:packFiles(files),summary};
  };
}
