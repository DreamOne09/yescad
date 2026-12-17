// One A3 vector review sheet from YesCAD's own validated R12 stream.
// Input strings are internal English labels or ASCII IDs from the renderer.
export function drawingPDF(doc,summary){
  const r=doc.report,ops=[];
  const ink='0.07 0.15 0.19',muted='0.29 0.38 0.43',white='1 1 1',soft='0.94 0.96 0.96';
  const colors={'A-FURN':'0.54 0.62 0.65','A-NOTE':muted,'A-WALL':ink,'A-OPEN':muted,
    'E-POWER':'0.78 0.25 0.07','P-WATER':'0.04 0.35 0.76','P-DRAIN':'0.00 0.45 0.38'};
  const f=n=>Number(n.toFixed(3));
  const label=(x,y,t,size=12,bold=false,color=ink)=>{
    const value=String(t).replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
    ops.push('BT /'+(bold?'B':'R')+' '+f(size)+' Tf '+color+' rg '+f(x)+' '+f(y)+' Td ('+value+') Tj ET');
  };
  const rect=(x,y,w,h,c)=>ops.push(c+' rg '+x+' '+y+' '+w+' '+h+' re f');
  const stroke=(x,y,u,v,c=muted,w=1)=>ops.push(c+' RG '+w+' w '+x+' '+y+' m '+u+' '+v+' l S');
  const number=mm=>Number((mm/1000).toFixed(3));
  rect(0,0,1191,842,white);
  rect(38,755,55,55,ink);
  const accent='0.77 0.98 0.38';
  stroke(49,791,64,776,accent,5);
  stroke(64,776,83,799,accent,5);
  stroke(64,776,64,764,accent,5);
  label(110,792,'YesCAD   /   CONCEPT STUDY',11,true,muted);
  const titles={'office-template':'Office services layout','classroom-template':'Classroom layout',revision:'Revised seating layout',storage:'Classroom storage layout'};
  label(109,758,titles[summary.mode]??'Building services layout',30,true);
  label(893,792,'DRAWING  A-01     /     01 OF 01',12,true);
  label(893,767,'A3   /   NOT TO SCALE   /   UNITS IN MM',11,false,muted);
  stroke(38,734,1153,734,ink,1.6);
  rect(867,161,286,549,soft);
  label(888,676,'DRAWING SUMMARY',12,true,muted);
  label(888,638,number(r.width)+' x '+number(r.height)+' m',25,true);
  label(888,611,Number((r.width*r.height/1e6).toFixed(2))+' sq m footprint',14);
  label(888,586,r.points.length+' points   /   '+r.links+' links',14);
  stroke(888,563,1132,563,'0.74 0.80 0.81');
  label(888,535,'PROJECTED ROUTES',12,true,muted);
  let y=493;
  for(const [name,key,layer] of [['Power','power','E-POWER'],['Water','water','P-WATER'],['Drain','drain','P-DRAIN']]){
    rect(888,y+3,22,4,colors[layer]);
    label(921,y,name,14,true);
    label(1038,y,number(r.length[key])+' m',15,true);
    label(921,y-19,r.points.filter(p=>p.system===key).length+' points',11,false,muted);
    y-=62;
  }
  stroke(888,325,1132,325,'0.74 0.80 0.81');
  label(888,294,'REVIEW BEFORE USE',12,true,muted);
  ['Check all positions on site.','Lengths are XY projections only.','Overlapping runs count separately.',
    'Unlinked points     '+summary.isolated.length].forEach((line,i)=>label(888,265-i*22,line,12));
  const scale=Math.min(796/(r.width+1600),526/(r.height+1510));
  const X=x=>f(446+(+x-r.width/2+180)*scale);
  const Y=y=>f(434+(+y-r.height/2-215)*scale);
  const rows=doc.dxf.split('2\r\nENTITIES\r\n').pop().split('\r\n');
  let entity={};
  const entities=[];
  for(let i=0;i<rows.length-1;i+=2){
    if(rows[i]==='0'){
      if(entity[8])entities.push(entity);
      entity={};
    }
    entity[rows[i]]=rows[i+1];
  }
  const order=['A-FURN','A-WALL','A-OPEN','A-NOTE','E-POWER','P-WATER','P-DRAIN','E-POWER-PT','P-WATER-PT','P-DRAIN-PT'];
  entities.sort((a,b)=>order.indexOf(a[8])-order.indexOf(b[8]));
  ops.push('q 38 153 818 560 re W n 2 J');
  for(const e of entities){
    const layer=e[8],c=colors[layer.replace(/-PT$/,'')]||ink;
    const x=X(e[10]),y=Y(e[20]);
    const weight=layer==='A-WALL'?95:layer==='A-FURN'?18:layer==='A-OPEN'?24:layer==='A-NOTE'?14:layer.endsWith('-PT')?28:46;
    const width=f(Math.max(.45,weight*scale));
    if(e[0]==='LINE')stroke(x,y,X(e[11]),Y(e[21]),c,width);
    if(e[0]==='TEXT'){
      const size=Math.max(5,Number(e[40])*scale);
      const t=e[1];
      rect(f(x-1),f(y-1.5),f(t.length*size*.62+2),f(size+1.5),white);
      label(x,y,t,size,true,c);
    }
    if(e[0]==='CIRCLE'||e[0]==='ARC'){
      // Generated door arcs are always the north-east quarter circle.
      const d=e[40]*scale,k=.5522847498*d;
      const arc=(...v)=>v.map(f).join(' ')+' c';
      ops.push(c+' RG '+width+' w 1 1 1 rg '+f(x+d)+' '+y+' m',arc(x+d,y+k,x+k,y+d,x,y+d));
      if(e[0]==='ARC')ops.push('S');
      else ops.push(arc(x-k,y+d,x-d,y+k,x-d,y),arc(x-d,y-k,x-k,y-d,x,y-d),arc(x+k,y-d,x+d,y-k,x+d,y),'B');
    }
  }
  ops.push('Q');
  stroke(38,137,1153,137,ink,1.3);
  label(38,108,'DESIGN BASIS',11,true,muted);
  label(38,82,summary.notes[0],13);
  label(38,60,summary.notes[1],13);
  label(38,30,'No clearance, elevation, slope, load or code checks. Drawings may cross walls.',11,false,muted);
  rect(867,40,286,70,ink);
  label(888,83,'FOR DISCUSSION ONLY',14,true,'0.77 0.98 0.38');
  label(888,60,'Not for construction or procurement.',12,false,white);
  return vectorPDF(ops);
}

export function vectorPDF(ops,unicode=false){
  const stream=ops.join('\n')+'\n';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1191 842] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
  let pdf='%PDF-1.4\n',xref='xref\n0 7\n0000000000 65535 f \n';
  if(unicode){
    objects[2]=objects[2].replace('/B 5 0 R','/B 5 0 R /C 7 0 R');
    objects.push('<< /Type /Font /Subtype /Type0 /BaseFont /MSung-Light /Encoding /UniCNS-UCS2-H /DescendantFonts [8 0 R] >>',
      '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /MSung-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (CNS1) /Supplement 4 >> /FontDescriptor 9 0 R /DW 1000 >>',
      '<< /Type /FontDescriptor /FontName /MSung-Light /FontBBox [-160 -260 1100 1050] /Flags 6 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 /ItalicAngle 0 >>');
    xref=xref.replace('0 7\n','0 10\n');
  }
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return new TextEncoder().encode(pdf+xref+'trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}
