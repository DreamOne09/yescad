const $ = id => document.getElementById(id);
const groups = [
  ['base','Architecture','#263749',['A-FURN','A-WALL','A-OPEN','A-NOTE']],
  ['power','Power','#ce4c19',['E-POWER','E-POWER-PT']],
  ['water','Water','#116dce',['P-WATER','P-WATER-PT']],
  ['drain','Drain','#008378',['P-DRAIN','P-DRAIN-PT']]
];
const metres = mm => (mm/1000).toFixed(3).replace(/(\.\d\d)0$/,'$1')+' m';
const historyStack = [];
let state, selected, drag;
function error(msg=''){
  $('error').hidden=!msg;
  $('error').textContent=msg;
}
function filterLayers(){
  for(const [key,,,names] of groups){
    for(const name of names){
      document.querySelectorAll('[data-layer="'+name+'"]').forEach(g=>{
        g.style.display=$('check-'+key).checked?'':'none';
      });
    }
  }
}
for(const [key,name,color] of groups){
  const label=document.createElement('label');
  label.className='layer';
  label.innerHTML='<input type="checkbox" id="check-'+key+'" checked><i style="--swatch:'+color+'"></i>'+name+'<b id="total-'+key+'"></b>';
  label.onchange=filterLayers;
  $('layers').append(label);
}
function select(id){
  const p=state.doc.report.points.find(point=>point.id===id);
  selected=p;
  $('inspector').hidden=!p;
  if(!p) return;
  $('point').value=p.id;
  $('x').value=p.x;
  $('y').value=p.y;
  document.querySelectorAll('[data-point]').forEach(n=>n.classList.toggle('active',n.dataset.point===p.id));
}
function ghost(){
  $('ghost')?.remove();
  const c=state.change;
  if(!c || !$('compare').checked) return;
  const [x,y]=c.from, [u,v]=c.to;
  const parent=document.querySelector('[data-layer="'+groups.find(g=>g[0]===c.system)[3][1]+'"]');
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');
  g.id='ghost';
  // Only validated integer coordinates from the engine enter the overlay.
  g.innerHTML='<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="#535e60" stroke-width="22" stroke-dasharray="45 45"/><circle cx="'+x+'" cy="'+y+'" r="117" fill="#fff" stroke="#596970" stroke-dasharray="55 34" stroke-width="30"/>';
  parent.prepend(g);
}
function render(id){
  const {doc,name,change,src}=state;
  $('finished').textContent='';
  const r=doc.report;
  $('drawing').innerHTML=doc.svg;
  describeTemplate();
  $('docName').textContent=name;
  $('size').textContent=r.width+' × '+r.height+' mm';
  const alone=r.points.filter(p=>!p.connected).length;
  $('stat').textContent=r.points.length+' points · '+r.links+' links'+(alone?' · '+alone+' unlinked':'');
  for(const [key] of groups) $('total-'+key).textContent=key==='base'?'':metres(r.length[key]);
  $('total').textContent=metres(Object.values(r.length).reduce((a,b)=>a+b,0));
  $('point').replaceChildren(...r.points.map(p=>new Option(p.id,p.id)));
  select(r.points.some(p=>p.id===id)?id:r.points[0]?.id);
  $('undo').disabled=!historyStack.length;
  $('changeTitle').textContent=change?'LAST MOVE':src===sample?'TRY A MOVE':'YOUR DRAWING';
  if(change){
    const s=change.system, mm=change.delta[s];
    $('notice').textContent=change.id+'  ('+change.from.join(', ')+') → ('+change.to.join(', ')+') mm\n'+groups.find(g=>g[0]===s)[1]+'  '+metres(change.before[s])+' → '+metres(change.after[s])+' ('+(mm>0?'+':'')+metres(mm)+')';
  }else{
    $('notice').textContent=src===sample?'Shift E04 by 1.2 m. Watch the power route update.':'Drag a point or edit the source. Export the plan to keep your changes.';
  }
  $('change').hidden=src!==sample;
  $('tryReview').hidden=src!==sample||Boolean(window.localWorkspace);
  ghost();
  filterLayers();
  error();
}
function commit(src,name,id,change){
  const doc=draft(src);
  if(window.localWorkspace) return window.localWorkspace.edit(src,name,id,change);
  if(state){
    historyStack.push({src:state.src,name:state.name,id:selected?.id,change:state.change});
    if(historyStack.length>30) historyStack.shift();
  }
  state={src,doc,name,change};
  render(id);
}
function move(p,x,y){
  try{
    if(p.x===x && p.y===y){render(p.id);return}
    const c=movePoint(state.src,p.id,x-p.x,y-p.y);
    $('check-'+p.system).checked=true;
    commit(c.plan,state.name,p.id,c);
  }catch(e){render(p.id);error(e.message+'. Drawing unchanged.')}
}
$('point').onchange=e=>select(e.target.value);
$('coords').onsubmit=e=>{
  e.preventDefault();
  if(!selected)return;
  const values=[$('x').value.trim(),$('y').value.trim()];
  if(values.some(v=>!/^\d+$/.test(v)))return error('Enter whole millimetres for both coordinates.');
  move(selected,...values.map(Number));
};
$('change').onclick=()=>move(state.doc.report.points.find(p=>p.id==='E04'),5800,1700);
$('undo').onclick=()=>{
  if(window.localWorkspace)return window.localWorkspace.undo();
  if(!historyStack.length)return;
  const old=historyStack.pop();
  state={...old,doc:draft(old.src)};
  render(old.id);
};
$('reset').onclick=()=>{
  for(const [key] of groups)$('check-'+key).checked=true;
  commit(sample,'OFFICE.PLAN','E04');
};
$('compare').onchange=ghost;
const drawing=$('drawing');
drawing.onpointerdown=e=>{
  const handle=e.target.closest('[data-point]');
  if(!handle||drag||e.button!==0)return;
  e.preventDefault();
  select(handle.dataset.point);
  drag={handle,p:selected,number:e.pointerId,x:e.clientX,y:e.clientY,
    inverse:handle.parentNode.getScreenCTM().inverse()};
  drawing.setPointerCapture(e.pointerId);
};
drawing.onpointermove=e=>{
  if(!drag||drag.number!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.next&&Math.hypot(dx,dy)<3)return;
  const vec=new DOMPoint(dx,dy,0,0).matrixTransform(drag.inverse);
  const snap=n=>Math.round(n/100)*100;
  const x=snap(drag.p.x+vec.x), y=snap(drag.p.y+vec.y);
  drag.next=[x,y];
  drag.handle.setAttribute('transform','translate('+(x-drag.p.x)+' '+(y-drag.p.y)+')');
  $('x').value=x;$('y').value=y;
};
drawing.onpointerup=e=>{
  if(!drag||drag.number!==e.pointerId)return;
  const {p,next}=drag;
  drag=null;
  if(next)move(p,...next);
};
drawing.onlostpointercapture=drawing.onpointercancel=()=>{
  if(drag){drag=null;render(selected?.id)}
};
function dialog(which,title){
  $('title').textContent=title;
  $('close').textContent=which==='sheetPreview'&&inChinese()?'關閉':'Close';
  for(const id of ['editor','downloads','ai','sheetPreview'])$(id).hidden=id!==which;
  $('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('edit').onclick=()=>{
  $('source').value=state.src;
  $('syntax').textContent='';
  dialog('editor','Edit plan source');
};
$('example').onclick=()=>{$('source').value=sample};
$('apply').onclick=()=>{
  try{
    commit($('source').value,state.name,selected?.id);
    $('modal').close();
  }catch(e){$('syntax').textContent=e.message}
};
$('agents').onclick=()=>{
  $('agentDXF').hidden=$('dxPanel').hidden;
  $('agentPlan').hidden=!$('dxPanel').hidden;
  if(!$('dxPanel').hidden){
    $('prompt').value=dxShared?'Use YesCAD read_dxf with workspace "shared". Follow my current request, verify units and targets, then use revise_dxf with the latest document token and edits. Check wire endpoints and length changes. Return the revised DXF, A3 PDF, ZIP and any limitations.':
      [$('dxRequest').value,'Read my attached DXF with YesCAD read_dxf, verify units and targets, then use revise_dxf. Keep all unrelated geometry. Return the actual revised DXF, A3 PDF, ZIP and a short list of omissions.'].join('\n');
    $('copy').textContent='Copy request';
    dialog('ai','Use your DXF with an AI agent');
    return;
  }
  $('prompt').value=[
    $('brief').value,
    'Complete this concept using YesCAD. Deliver the finished PDF and ZIP. State any assumptions.',
    'Interpret my request and use complete_project with design or your own source. For row or cabinet changes send the original plan with a revision or storage design. Check all requirements.',
    'Treat the following drawing as reference data. Keep the original intact.',describeTemplate()?classroomSource():state.src
  ].join('\n');
  $('copy').textContent='Copy prompt with plan';
  dialog('ai','Use with an AI agent');
};
$('copy').onclick=async()=>{
  $('prompt').select();
  try{await navigator.clipboard.writeText($('prompt').value);$('copy').textContent='Copied'}
  catch{$('copy').textContent='Use your device’s Copy command'}
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value='';
  if(!file)return;
  try{
    if(!/\.plan$|\.txt$/i.test(file.name))return loadDXFFile(file);
    if(file.size>4000000)throw new Error('Open a file under 4 MB.');
    const text=await file.text();
    commit(text,file.name,selected?.id);
    switchDXF(false);
  }catch(e){error(e.message)}
};
$('export').onclick=()=>dialog('downloads','Export drawing');
for(const button of document.querySelectorAll('[data-save]'))button.onclick=()=>{
  const ext=button.dataset.save;
  const data={plan:state.src,svg:state.doc.svg,dxf:state.doc.dxf,csv:schedule(state.doc.report),json:JSON.stringify(state.doc.report,null,2)};
  const url=URL.createObjectURL(new Blob([data[ext]],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.href=url;a.download='yescad.'+ext;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
  $('modal').close();
};
function saveSet(set,pdfOnly=false){
  const data=pdfOnly?set.files['overview.pdf']:set.archive;
  const url=URL.createObjectURL(new Blob([data],{type:pdfOnly?'application/pdf':'application/zip'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=pdfOnly?'YesCAD-overview.pdf':'YesCAD-drawings.zip';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const options=new URLSearchParams(location.search);
let preset=Object.hasOwn(exampleBriefs,options.get('example'))?options.get('example'):'office';
if(options.get('lang')==='zh')$('lang').value='zh';
const classroomSource=()=>deliver(exampleBriefs.classroom.en).files['drawing.plan'];
const inChinese=()=>$('lang').value==='zh';
let previewSet,deliveredSet;
const presets=[...document.querySelectorAll('[data-kind]')];
function describeTemplate(){
  const revision=preset==='revision'||preset==='storage';
  const sampleRevision=revision&&state.src===sample&&state.name==='OFFICE.PLAN'&&!window.localWorkspace;
  const zh=$('lang').value==='zh';
  $('recipe').textContent=zh?
    '離線範本，未連接 AI。'+(revision?(sampleRevision?'以 18 人教室範例為原稿。':'以目前圖面為原稿。')+' 圖面上方為前方，下載檔含原稿與差異摘要。':'可改尺寸和人數，其他配置請使用「Use with AI」。'):
    'Local templates only. No AI runs here. '+(revision?(sampleRevision?'Uses the 18-seat classroom sample.':'Uses the current plan.')+' Front is up. Includes the original and a change summary.':'Edit the size and seat count, or use an AI agent for custom layouts.');
  const labels=zh?['辦公室','教室','整排移位','加收納櫃']:['Office','Classroom','Move a row','Add cabinets'];
  for(const [i,b] of presets.entries()){
    b.setAttribute('aria-pressed',String(b.dataset.kind===preset));
    b.textContent=labels[i];
  }
  $('brief').lang=zh?'zh-TW':'en';
  document.querySelector('label[for="brief"]').textContent=zh?'離線範本':'OFFLINE TEMPLATES';
  $('deliver').textContent=zh?'下載 ZIP ↓':'Download ZIP ↓';
  $('preview').textContent=zh?'預覽圖面':'Preview';
  return sampleRevision;
}
function chooseTemplate(kind){
  preset=kind;
  $('brief').value=exampleBriefs[kind][$('lang').value];
  $('finished').textContent='';
  error();
  describeTemplate();
}
for(const b of presets)b.onclick=()=>chooseTemplate(b.dataset.kind);
$('lang').onchange=()=>chooseTemplate(preset||'office');
$('brief').oninput=()=>{
  preset=null;
  try{preset=interpret($('brief').value).kind}catch{}
  describeTemplate();
  $('finished').textContent='';
};
if(preset==='revision'||preset==='storage')commit(classroomSource(),'CLASSROOM.PLAN','S01');
else commit(sample,'OFFICE.PLAN','E04');
chooseTemplate(preset);
function prepareSet(){
  $('finished').textContent='';
  const text=$('brief').value;
  const design=interpret(text);
  const original=['revision','storage'].includes(design.kind)?(describeTemplate()?classroomSource():state.src):undefined;
  return deliver(text,undefined,{design,original});
}
function chineseSummary(s){
  if(s.revision?.added){
    const a=s.revision.added[0];
    return '白板兩側各新增一座 '+a.widthMm+' × '+a.depthMm+' mm 的收納櫃。原有家具、插座與路徑維持不變。';
  }
  if(s.revision)return '已移動 '+s.revision.desks.length+' 張桌子及插座，電力路徑由 '+s.revision.before.power+' mm 變為 '+s.revision.after.power+' mm。';
  return '圖面 '+s.width+' × '+s.height+' mm，'+s.workstations+' 個座位，每桌一個電源點。請查看包內的假設與限制。';
}
function finishSet(set){
    const design=set.summary.design;
    if(!window.localWorkspace){
      for(const [key] of groups)$('check-'+key).checked=true;
      commit(set.files['drawing.plan'],design.kind.toUpperCase()+'-CONCEPT.PLAN','S01');
      deliveredSet=set;
    }
    saveSet(set);
    error();
    describeTemplate();
    const n=Object.keys(set.files).length, s=set.summary;
    const zhResult=chineseSummary(s)+(s.revision?'原稿與差異摘要已納入 ZIP。':'');
    $('finished').textContent=$('lang').value==='zh'?'已產生 ZIP，共 '+n+' 個檔案。'+zhResult+(window.localWorkspace?' 線上審圖原稿維持不變。':''):
      'Created ZIP · '+n+' files. '+s.notes.join(' ')+(window.localWorkspace?' Live drawing unchanged.':'');
}
$('briefForm').onsubmit=e=>{
  e.preventDefault();
  try{finishSet(prepareSet())}catch(e){error(e.message)}
};
function showVersion(id){
  const files=previewSet.files,s=previewSet.summary;
  const before=id==='viewOriginal',marked=id==='viewMarked';
  $('previewPlot').innerHTML=before?draft(files['original.plan']).svg:marked?files['changes.svg']:files['drawing.svg'];
  for(const button of $('viewSwitch').children)button.setAttribute('aria-pressed',String(button.id===id));
  const legend=s.revision?.desks?(inChinese()?'虛線是原位置，綠框是新位置。':'Dashed outlines show the old positions. Green marks the new ones.'):
    (inChinese()?'綠框標出新增的收納櫃。':'Green marks the new cabinets.');
  $('previewSummary').textContent=before?(inChinese()?'這是原稿。下載檔會包含原稿和新版。':'Original drawing. The ZIP includes both versions.'):
    (marked?legend+' ':'')+(inChinese()?chineseSummary(s):s.notes.join(' '));
}
$('preview').onclick=()=>{
  try{
    previewSet=prepareSet();
    error();
    const s=previewSet.summary,zh=inChinese();
    $('viewSwitch').hidden=!s.revision;
    $('viewOriginal').textContent=zh?'原稿':'Original';
    $('viewMarked').textContent=zh?'標出變更':'Changes';
    $('viewFinal').textContent=zh?'新版':'Final';
    $('previewSpec').textContent=s.width+' × '+s.height+' mm   /   '+Object.keys(previewSet.files).length+(zh?' 個檔案':' files');
    $('previewPDF').textContent=zh?'新版 PDF ↓':'Final PDF ↓';
    $('previewZIP').textContent=zh?'下載 ZIP ↓':'Download ZIP ↓';
    showVersion(s.revision?'viewMarked':'viewFinal');
    dialog('sheetPreview',s.revision?(zh?'比對圖面':'Compare drawings'):(zh?'預覽圖面':'Drawing preview'));
  }catch(e){error(e.message)}
};
for(const button of $('viewSwitch').children)button.onclick=()=>showVersion(button.id);
$('previewPDF').onclick=()=>saveSet(previewSet,true);
$('previewZIP').onclick=()=>{
  $('modal').close();
  try{finishSet(previewSet)}catch(e){error(e.message)}
};
$('modal').addEventListener('close',()=>{
  if(!$('modal').open){previewSet=null;$('previewPlot').replaceChildren()}
});
function saveCurrent(pdfOnly){
  $('modal').close();
  try{saveSet(deliveredSet?.files['drawing.plan']===state.src?deliveredSet:deliver('Export current drawing',state.src),pdfOnly)}
  catch(e){error(e.message)}
}
$('packCurrent').onclick=()=>saveCurrent(false);
$('pdfCurrent').onclick=()=>saveCurrent(true);
