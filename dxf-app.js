// The file revision panel never mutates the accepted .plan workspace.
let dxDoc,dxSet,dxInitial,dxName='',dxShared,dxTimer,dxSerial=0,dxBusy=false,dxDemo=false;
const dxTabs=[...document.querySelectorAll('[data-plot]')];
let dxDetail=false;
const dxL=(en,zh)=>$('dxLang').value==='zh'?zh:en;
const dxSampleText=()=>dxName==='routing.dxf'?dxL('Move P03 left 160 cm.','把 P03 往左移 160 公分。'):
  dxName==='wiring.dxf'?dxL('Move the rightmost outlet 30 cm left.','把最右邊的插座往左移 30 公分。'):
  dxL('Move the rightmost outlet 30 cm left and rename Meeting to Studio.','把最右邊的插座往左移 30 公分，將 Meeting 改名為 Studio。');
const dxNextText=()=>dxL('Move it down 5 cm.','再往下移 5 公分。');
function switchDXF(on){
  $('dxPanel').hidden=!on;
  document.body.classList.toggle('dxfMode',on);
  $('dxfMode').setAttribute('aria-pressed',String(on));
  $('planMode').setAttribute('aria-pressed',String(!on));
  if(on)dxRefresh();
}
function dxMessage(text='',bad=false){
  if(bad&&$('dxLang').value==='zh'){
    if(text.startsWith('Route blocked.'))text='無法安全繞線，修改未套用。請檢查端點、障礙物或共用接點。 '+text.split('. ')[1];
    const messages=[
      [/^No wiring conflicts/,'目前可檢查的範圍內沒有配線衝突，圖面維持原狀。'],
      [/^Use a drawing margin/,'請輸入 0 至 5000 的整數毫米。'],
      [/^Routing limit/,'圖面過於複雜，請匯出較小的範圍再試一次。'],
      [/^Wiring conflict/,'配線可能有共用接點、鎖定圖層或線段反折。已停止修改，請檢查接線與移動距離。'],
      [/^No single previous/,'上一輪沒有唯一的移動目標，請指定物件或插座標籤。'],
      [/^Multiple matches/,'找到多個符合的物件，請指定位置或圖塊標籤。'],
      [/^No exact match|^Could not identify/,'找不到唯一符合的物件。請核對圖塊標籤、位置或原始文字。'],
      [/^Unsupported request/,'離線模式無法解讀這個需求。請試試「把 P03 往左移 30 公分」，或請已連接的 AI 助手處理。'],
      [/^Describe the/,'請先輸入修改需求。'],
      [/^Missing drawing units/,'原圖未指定單位。請先確認原圖單位，再移動物件。'],
      [/^Use whole|^Offsets must/,'請使用整數毫米，單次移動最多 1 公里。'],
      [/^Use DXF 2007/,'若要輸入中文，請匯出為 2007 版以上的 UTF-8 DXF。'],
      [/^Legacy encoding/,'請以 UTF-8 文字格式重新匯出 2007 版以上的 DXF。'],
      [/^E\d+ is read-only/,'這個物件已鎖定、隱藏，或為尚未支援的幾何類型，無法修改。'],
      [/^No supported model/,'找不到可預覽的模型空間物件，請保留原稿並檢查圖面。']
    ];
    text=messages.find(([pattern])=>pattern.test(text))?.[1]??text;
  }
  $('dxError').hidden=!bad;
  $('dxError').textContent=bad?text:'';
  $('dxMessage').textContent=bad?'':text;
}
function dxShow(name){
  const plot=dxSet?.files[name]??dxInitial?.svg;
  if(plot)$('dxPlot').innerHTML=plot;
  else $('dxPlot').textContent=dxL('Drop a DXF here or try the sample drawing.','拖入 DXF，或試用範例圖面。');
  for(const tab of dxTabs){
    tab.disabled=!dxDoc||(!dxSet&&tab.dataset.plot!=='original.svg');
    tab.setAttribute('aria-pressed',String(name===tab.dataset.plot));
  }
  dxRouteStatus(name);
  $('dxZoom').hidden=!dxSet;
  $('dxZoom').textContent=dxDetail?dxL('Full plan','完整圖面'):dxL('Zoom to edit','放大修改處');
  $('dxZoom').setAttribute('aria-pressed',String(dxDetail));
  if(dxSet&&dxDetail){
    const svg=$('dxPlot').querySelector('svg');
    const [x,y,w,h]=dxSet.detail;
    svg.setAttribute('viewBox',[x,y,w,h].join(' '));
    for(const node of svg.querySelectorAll('polyline,[data-change]'))node.setAttribute('vector-effect','non-scaling-stroke');
    svg.style.aspectRatio='1100 / 632';
  }
}
function dxMarginValue(){
  const n=$('dxMargin').valueAsNumber;
  if(!Number.isInteger(n)||n<0||n>5000)throw new Error('Use a drawing margin of 0–5000 whole mm.');
  return n;
}
function dxRouteStatus(name){
  const bar=$('dxRouteCheck');
  bar.replaceChildren();bar.hidden=true;
  if(!dxDoc)return;
  const rejected=name==='conflict.svg';
  const original=name==='original.svg';
  const state=dxSet?.state;
  try{
    const report=dxSet?.summary.routing;
    const unit=state?.unit??dxDoc.unit??undefined;
    const margin=dxMarginValue();
    const data=original&&dxSet?inspectRouting(readDXF(dxSet.files['original.dxf'],unit),margin):
      report&&report.clearanceMm===margin?report:inspectRouting(state?readDXF(state.text,unit):dxDoc,margin);
    if(data.status!=='checked'||!data.wireCount&&!data.conflicts.length&&!data.skipped.length)return;
    const conflicts=rejected&&report?report.detected:data.conflicts;
    const fixed=!original&&!rejected?report?.repairs.length??0:0;
    bar.hidden=false;bar.dataset.alert=String(rejected||!!conflicts.length||!!data.skipped.length);
    const title=document.createElement('strong');
    title.textContent=rejected?dxL('Rejected path · review only','原路徑衝突 · 僅供比較'):
      fixed?dxL('Auto-routed · '+fixed,'自動繞線 · '+fixed+' 條'):dxL('XY conflict check','平面衝突檢查');
    const detail=document.createElement('span');
    detail.textContent=dxL(conflicts.length+' conflicts · '+data.obstacles+' obstacles · '+margin+' mm margin',
      conflicts.length+' 個衝突 · '+data.obstacles+' 個障礙物 · 間距 '+margin+' mm');
    bar.append(title,detail);
    const refs=conflicts.length?conflicts:fixed?report.detected:[];
    if(refs.length)bar.append(refs.slice(0,3).map(c=>(c.wire||c.outlet)+' / '+c.layer+' '+c.other).join(' · '));
    if(data.skipped.length)bar.append(dxL('Outside check · ','未納入檢查 · ')+data.skipped.join(', '));
  }catch(e){bar.hidden=false;bar.dataset.alert='true';bar.textContent=e.message}
}
function dxHistory(){
  const list=$('dxHistory'),bar=$('dxWire');
  list.replaceChildren();bar.replaceChildren();bar.hidden=true;
  for(const turn of dxSet?.state.history??[]){
    const item=document.createElement('li'),tag=document.createElement('strong');
    tag.textContent='R'+String(turn.revision).padStart(2,'0');
    const moves=turn.changes.map(c=>{
      const target=c.attributes?.[0]||c.block||c.ref;
      return [c.dxMm||c.dyMm?[target,c.dxMm?(c.dxMm>0?'→':'←')+' '+Math.abs(c.dxMm):'',c.dyMm?(c.dyMm>0?'↑':'↓')+' '+Math.abs(c.dyMm):'','mm'].filter(Boolean).join(' '):'',
        c.label?c.oldLabel+' → '+c.label:''].filter(Boolean).join(' · ');
    });
    item.append(tag,moves.join(' · ')||dxL('Repair wiring','修正配線'));list.append(item);
  }
  list.scrollTop=list.scrollHeight;
  if(!dxSet)return;
  const {wires,unmatched}=dxSet.summary;
  bar.hidden=!wires.length&&!unmatched.length;
  const direct=wires.some(w=>w.direct);
  bar.dataset.alert=String(direct||!!unmatched.length);
  if(wires.length){
    const sum=k=>Number(wires.reduce((n,w)=>n+w[k],0).toFixed(3));
    const numbers=document.createElement('strong'),delta=sum('deltaMm');
    numbers.textContent=sum('beforeMm')+' → '+sum('afterMm')+' mm  ('+(delta>0?'+':'')+delta+' mm)';
    bar.append(dxL('Connected wiring · ','連動配線 · ')+wires.length+dxL(' updated',' 個物件'),numbers);
  }
  if(direct)bar.append(dxL('Check the new diagonal connection.','請核對新增的斜向連線。'));
  if(unmatched.length)bar.append(dxL('No matching wire endpoint for ','找不到對應配線端點 ')+unmatched.map(ref=>
    dxSet.summary.changes.find(c=>c.ref===ref)?.attributes?.[0]||ref).join(', '));
}
function dxRefresh(){
  const active=!!dxSet;
  const round=dxSet?.summary.revision??0;
  dxHistory();
  $('dxfMode').textContent=dxL('Revise a DXF','修改 DXF');
  $('planMode').textContent=dxL('Plan workspace','平面圖工作區');
  $('dxHeading').textContent=dxL('Revise an existing drawing.','修改既有工程圖');
  $('dxFile').textContent=dxName||dxL('Drop or choose a DXF','拖入或選取 DXF');
  $('dxDropNote').textContent=dxName?dxL('Drop or choose another DXF','拖入或選取其他 DXF'):dxL('Text DXF · up to 4 MB','文字 DXF · 最大 4 MB');
  $('dxTry').textContent=dxL('Try auto-routing','試用自動繞線');
  $('dxRule').hidden=!dxDoc;
  $('dxMargin').disabled=!!dxShared;
  $('dxMarginLabel').textContent=dxL('Margin (mm)','間距 (mm)');
  $('dxRepair').textContent=dxL('Fix wiring','修正配線');
  $('dxRepair').hidden=!!dxShared;
  $('dxAsk').textContent=active?dxL('What should change next?','接著要改什麼？'):dxL('What should change?','你想改什麼？');
  $('dxRequest').placeholder=active&&dxSet.state.focus?dxNextText():dxSampleText();
  $('dxRequest').readOnly=!!dxShared;
  $('dxRequest').hidden=$('dxAsk').hidden=!!dxShared&&active;
  $('dxNext').hidden=!!dxShared||!active||round!==1||!dxSet.state.focus||!dxDemo;
  $('dxNext').textContent=dxL('Try “Move it down 5 cm” →','試試「再往下移 5 公分」→');
  $('dxRequest').lang=dxL('en','zh-TW');
  $('dxHelp').textContent=dxShared?dxL('Continue in your AI chat. Verified updates appear here.','請在 AI 對話中接著改圖，這裡會顯示核對過的新版。'):
    dxL('Local rules handle moves and labels. Use a connected AI agent for free-form requests.','離線規則支援移動和改名。自然對話請使用已連接的 AI 助手。');
  $('dxUnitLabel').hidden=!dxDoc||dxDoc.unitSource==='header'||!!dxShared||!!dxSet?.state.unit;
  $('dxUnitTitle').textContent=dxL('Confirm source units','確認原圖單位');
  $('dxUnit').textContent=dxSet?.state.unit??dxDoc?.unit??'';
  $('dxRun').textContent=active?dxL('Apply edit','套用修改'):dxL('Preview','預覽改圖');
  $('dxRun').hidden=!!dxShared;
  $('dxZip').textContent=dxL('Download ZIP ↓','下載 ZIP ↓');
  $('dxRun').disabled=!dxDoc||dxBusy||!!dxShared;
  $('dxZip').disabled=!dxDoc||dxBusy||!!dxShared&&!active;
  $('dxPrivate').hidden=!window.localWorkspace||active&&!dxShared;
  $('dxSend').disabled=!dxDoc||dxBusy;
  $('dxSend').textContent=dxShared?dxL('Stop sharing','停止分享'):dxL('Share with local agent','分享給本機 AI 助手');
  $('dxPrivacy').textContent=dxL('Shares the drawing and request with your local MCP session. Your AI provider may process the data.','分享圖面與需求到本機 MCP 工作階段。AI 服務提供者可能會處理內容。');
  $('dxPDF').disabled=$('dxCAD').disabled=!active||!dxShared&&!!$('dxRequest').value.trim();
  $('dxContinue').hidden=!active||!!dxShared||!!$('dxRequest').value.trim();
  $('dxContinue').textContent=dxL('Save ZIP and start a new session','儲存 ZIP 並以新版開始新對話');
  const titles=dxL(['Original','Conflict','Changes','Revised'],['原稿','衝突','標出變更','新版']);
  $('dxBlocked').hidden=!dxSet?.files['conflict.svg'];
  if(round>1)titles[0]=dxL('Previous','上一版');
  dxTabs.forEach((b,i)=>b.textContent=titles[i]);
  $('dxCount').textContent=dxDoc?(active?'R'+String(round).padStart(2,'0')+'  /  ':'')+dxDoc.entities.length+dxL(' OBJECTS',' 個物件'):'';
  const skipped=Object.entries(dxInitial?.skipped??{}).map(([k,n])=>k+' × '+n).join(', ');
  $('dxCaution').textContent=dxDoc?(skipped?dxL('Excluded from plot, retained in DXF — ','預覽省略，DXF 仍保留 ')+skipped+'. ':'')+
    dxL('XY review only. Verify wiring and dimensions in CAD.','僅供平面核對，請在 CAD 中複查配線和尺寸。'):dxL('Processing stays on your device.','檔案留在本機。');
  $('dxLayers').hidden=!dxDoc;
  $('dxLayersLabel').textContent=dxL('Layers and line lengths','圖層與直線長度');
  $('dxDiff').replaceChildren();
  for(const c of dxSet?.summary.changes??[]){
    const item=document.createElement('li');
    item.textContent=dxL(describeDXFChange(c),[c.block||c.type,...(c.attributes||[]),c.layer,
      c.dxMm||c.dyMm?'偏移 X '+c.dxMm+'、Y '+c.dyMm+' mm':'',c.label?c.oldLabel+' → '+c.label:''].filter(Boolean).join(' · '));
    $('dxDiff').append(item);
  }
  dxShow(active?'changes.svg':'original.svg');
}
function dxCancelShare(){
  clearInterval(dxTimer);
  const id=dxShared;
  dxShared=null;
  if(id)window.localWorkspace.dxf({clear:id}).catch(()=>dxMessage(dxL('Could not confirm removal. Check the local session.','無法確認移除，請檢查本機工作階段。'),true));
}
function dxReset(){
  dxCancelShare();
  dxSerial++;dxSet=null;dxDetail=false;dxMessage();dxRefresh();
}
function dxLoad(text,name,demo=false,unit){
  const doc=readDXF(text,unit),view=dxfPreview(doc),inventory=inspectDxf(text.replace(/^\uFEFF/,''));
  dxDoc=doc;dxName=name;dxInitial=view;dxDemo=demo;
  $('dxMargin').value='50';
  $('dxUnits').value=unit||'';
  $('dxRequest').value=demo?dxSampleText():'';
  $('dxStats').textContent=dxL('Layer  /  LINE count  /  XY length (source units)','圖層  /  LINE 數量  /  XY 長度（原圖單位）')+'\n'+inventory.layers.slice(0,500).map(l=>[l.layer,l.lines,Number(l.length.toFixed(4))].join('   ')).join('\n');
  dxReset();
}
async function loadDXFFile(file){
  switchDXF(true);
  dxName='';dxDoc=dxInitial=null;dxDemo=false;
  $('dxRequest').value=$('dxStats').textContent='';
  dxReset();
  const serial=dxSerial;
  try{
    if(!/\.dxf$/i.test(file.name))throw new Error(dxL('Choose an ASCII or UTF-8 DXF. DWG, PDFs and scans cannot be edited here.','請選用文字 DXF。目前無法直接編輯 DWG、PDF 或掃描圖。'));
    if(file.size>4000000)throw new Error(dxL('Choose a DXF up to 4 MB.','請選用 4 MB 以內的 DXF。'));
    const bytes=await file.arrayBuffer();
    if(serial===dxSerial)dxLoad(decodeDXF(bytes),file.name);
  }catch(e){if(serial===dxSerial)dxMessage(e.message,true)}
}
function dxBuild(repair=false){
  if(!dxDoc||dxShared)return false;
  try{
    const prior=dxSet?.state;
    const doc=prior?readDXF(prior.text,prior.unit??dxDoc.unit??undefined):dxDoc;
    const typed=$('dxRequest').value.trim();
    const brief=repair&&!typed?'Fix wiring':typed;
    const edits=repair&&typed&&!/^(?:check and fix wiring|fix wiring|repair wiring|檢查並修正配線|修正配線)[.。]?$/i.test(typed)?dxfIntent(doc,typed,prior?.focus):undefined;
    dxSet=reviseDXF(draft,doc,brief,edits,prior,{clearanceMm:dxMarginValue(),routing:repair?'all':'affected'});
    $('dxRequest').value='';
    dxMessage(dxL('Revised copy ready. Original included.','已產生副本，ZIP 內含原稿。'));
  }catch(e){dxMessage(e.message,true);return false}
  dxRefresh();return true;
}
function dxSave(file){
  if(!dxSet)return;
  const body=file?dxSet.files[file]:dxSet.archive;
  const url=URL.createObjectURL(new Blob([body],{type:file==='overview.pdf'?'application/pdf':file?'application/dxf':'application/zip'}));
  const link=document.createElement('a');
  link.href=url;link.download=file||'YesCAD-revision.zip';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
async function dxPoll(){
  const id=dxShared;
  if(!id||dxBusy)return;
  dxBusy=true;let changed=false;
  try{
    const data=await window.localWorkspace.dxf(undefined,dxSet?.summary.revision??0);
    if(id!==dxShared)return;
    if(data.id!==id)throw new Error('Attachment changed. Share the current file again.');
    for(const {edits,units,digest,revision,routing,clearanceMm} of data.results??[]){
      const prior=dxSet?.state;
      const pack=reviseDXF(draft,readDXF(prior?.text??dxDoc.text,units),'Verify agent changes',edits,prior,{routing,clearanceMm});
      const hash=await crypto.subtle.digest('SHA-256',pack.archive);
      if(id!==dxShared)return;
      if(revision!==pack.summary.revision||[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')!==digest)
        throw new Error('The agent and browser copies differ.');
      dxSet=pack;changed=true;$('dxRequest').value='';$('dxMargin').value=String(clearanceMm);
      dxMessage(dxL('Agent revision verified.','AI 助手改圖完成，已核對檔案一致。'));
    }
  }catch(e){if(id===dxShared){clearInterval(dxTimer);dxMessage(e.message,true)}}
  finally{dxBusy=false;if(!dxShared||id===dxShared&&changed)dxRefresh()}
}
$('dxSend').onclick=async()=>{
  if(dxShared){dxCancelShare();dxMessage();dxRefresh();return}
  if(!dxDoc||dxBusy)return;
  const serial=dxSerial;
  dxBusy=true;dxSet=null;dxRefresh();
  try{
    const {id}=await window.localWorkspace.dxf({text:dxDoc.text,brief:$('dxRequest').value,units:dxDoc.unit??undefined,clearanceMm:dxMarginValue()});
    if(serial!==dxSerial){await window.localWorkspace.dxf({clear:id});return}
    dxShared=id;
    dxMessage(dxL('Shared. Tell your connected agent to finish the shared DXF.','已分享。請在 AI 對話中要求助手完成這份 DXF。'));
    dxTimer=setInterval(dxPoll,1200);
  }catch(e){dxMessage(e.message,true)}
  finally{dxBusy=false;dxRefresh()}
};
$('dxRequest').oninput=()=>{
  dxDemo=false;dxSerial++;dxMessage();$('dxNext').hidden=true;
  $('dxPDF').disabled=$('dxCAD').disabled=!dxSet||!!$('dxRequest').value.trim();
  $('dxContinue').hidden=!dxSet||!!$('dxRequest').value.trim();
};
$('dxRequest').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!dxShared){e.preventDefault();dxBuild()}
};
$('dxUnits').onchange=()=>{if(dxDoc){dxDoc=readDXF(dxDoc.text,$('dxUnits').value||undefined);dxRefresh()}};
$('dxLang').value=$('lang').value;
$('dxLang').onchange=()=>{if(dxDemo&&!dxSet&&!dxShared)$('dxRequest').value=dxSampleText();dxRefresh()};
$('dxfMode').onclick=()=>{if(!dxDoc)$('dxLang').value=$('lang').value;switchDXF(true)};
$('planMode').onclick=()=>switchDXF(false);
$('dxTry').onclick=()=>{try{dxLoad(routeExample,'routing.dxf',true)}catch(e){dxMessage(e.message,true)}};
$('dxNext').onclick=()=>{$('dxRequest').value=dxNextText();dxBuild()};
$('dxDrop').onclick=()=>$('file').click();
$('dxRun').onclick=()=>dxBuild();
$('dxRepair').onclick=()=>dxBuild(true);
$('dxMargin').onchange=()=>dxRouteStatus(dxTabs.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.plot);
$('dxZoom').onclick=()=>{
  dxDetail=!dxDetail;
  dxShow(dxTabs.find(tab=>tab.getAttribute('aria-pressed')==='true').dataset.plot);
};
$('dxZip').onclick=()=>{if((!dxSet||!dxShared&&$('dxRequest').value.trim())&&!dxBuild())return;dxSave()};
$('dxCAD').onclick=()=>dxSave('revised.dxf');
$('dxPDF').onclick=()=>dxSave('overview.pdf');
$('dxContinue').onclick=()=>{
  if(!dxSet)return;
  dxSave();
  try{
    dxLoad(dxSet.files['revised.dxf'],'revised.dxf',false,dxSet.summary.unit??undefined);
    dxMessage(dxL('The revised DXF is now your starting drawing.','已將新版設為下一次修改的原稿。'));
    $('dxRequest').focus();
  }catch(e){dxMessage(e.message,true)}
};
for(const b of dxTabs)b.onclick=()=>dxShow(b.dataset.plot);
document.addEventListener('dragover',event=>{
  if(!event.dataTransfer.types.includes('Files'))return;
  event.preventDefault();event.dataTransfer.dropEffect='copy';
});
document.addEventListener('drop',event=>{
  if(!event.dataTransfer.files.length)return;
  event.preventDefault();
  if($('modal').open||$('dxPanel').inert)return;
  if(event.dataTransfer.files.length!==1){switchDXF(true);dxMessage(dxL('Drop one drawing at a time.','一次請拖入一份圖面。'),true);return}
  loadDXFFile(event.dataTransfer.files[0]);
});
if(options.get('example')==='dxf'){switchDXF(true);dxLoad(dxfExample,'retrofit.dxf',true);dxBuild()}
else if(options.get('example')==='wiring'){
  switchDXF(true);dxLoad(wireExample,'wiring.dxf',true);dxBuild();
  if(options.get('step')==='2')$('dxNext').click();
}
else if(options.get('example')==='routing'){switchDXF(true);$('dxTry').click();dxBuild()}
else if(options.get('example')==='conflict'){switchDXF(true);dxLoad(clashExample,'conflict.dxf')}
else dxRefresh();
