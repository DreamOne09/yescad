// The file revision panel never mutates the accepted .plan workspace.
let dxDoc,dxSet,dxInitial,dxName='',dxShared,dxTimer,dxSerial=0,dxBusy=false,dxDemo=false;
const dxTabs=[...document.querySelectorAll('[data-plot]')];
const dxL=(en,zh)=>$('dxLang').value==='zh'?zh:en;
const dxSampleText=()=>dxL('Move the rightmost outlet 30 cm left and rename Meeting to Studio.','把最右邊的插座往左移 30 公分，將 Meeting 改名為 Studio。');
function switchDXF(on){
  $('dxPanel').hidden=!on;
  document.body.classList.toggle('dxfMode',on);
  $('dxfMode').setAttribute('aria-pressed',String(on));
  $('planMode').setAttribute('aria-pressed',String(!on));
  if(on)dxRefresh();
}
function dxMessage(text='',bad=false){
  if(bad&&$('dxLang').value==='zh'){
    const messages=[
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
}
function dxRefresh(){
  const active=!!dxSet;
  $('dxfMode').textContent=dxL('Revise a DXF','修改 DXF');
  $('planMode').textContent=dxL('Plan workspace','平面圖工作區');
  $('dxHeading').textContent=dxL('Revise an existing drawing.','修改既有工程圖');
  $('dxFile').textContent=dxName||dxL('Drop or choose a DXF','拖入或選取 DXF');
  $('dxDropNote').textContent=dxName?dxL('Drop or choose another DXF','拖入或選取其他 DXF'):dxL('Text DXF · up to 4 MB','文字 DXF · 最大 4 MB');
  $('dxTry').textContent=dxL('Use sample DXF','載入範例圖');
  $('dxAsk').textContent=dxL('What should change?','你想改什麼？');
  $('dxRequest').placeholder=dxSampleText();
  $('dxRequest').lang=dxL('en','zh-TW');
  $('dxHelp').textContent=dxL('Offline rules handle moves and simple text changes. For custom edits, use a connected AI agent.','離線規則可移動物件及更換簡單文字。其他需求請連接 AI 助手。');
  $('dxUnitLabel').hidden=!dxDoc||dxDoc.unitSource==='header';
  $('dxUnitTitle').textContent=dxL('Confirm source units','確認原圖單位');
  $('dxUnit').textContent=dxDoc?.unit??'';
  $('dxRun').textContent=dxL('Preview','預覽改圖');
  $('dxZip').textContent=dxL('Download ZIP ↓','下載 ZIP ↓');
  $('dxRun').disabled=!dxDoc||dxBusy||!!dxShared;
  $('dxZip').disabled=!dxDoc||dxBusy||!!dxShared&&!active;
  $('dxPrivate').hidden=!window.localWorkspace;
  $('dxSend').disabled=!dxDoc||dxBusy;
  $('dxSend').textContent=dxShared?dxL('Stop sharing','停止分享'):dxL('Share with local agent','分享給本機 AI 助手');
  $('dxPrivacy').textContent=dxL('Shares the drawing and request with your local MCP session. Your AI provider may process the data.','分享圖面與需求到本機 MCP 工作階段。AI 服務提供者可能會處理內容。');
  $('dxPDF').disabled=$('dxCAD').disabled=!active;
  $('dxContinue').hidden=!active;
  $('dxContinue').textContent=dxL('Save ZIP and keep editing the revision','儲存 ZIP 並接著修改新版');
  const titles=dxL(['Original','Changes','Revised'],['原稿','標出變更','新版']);
  dxTabs.forEach((b,i)=>b.textContent=titles[i]);
  $('dxCount').textContent=dxDoc?dxDoc.entities.length+dxL(' OBJECTS',' 個物件'):'';
  const skipped=Object.entries(dxInitial?.skipped??{}).map(([k,n])=>k+' × '+n).join(', ');
  $('dxCaution').textContent=dxDoc?(skipped?dxL('Excluded from plot, retained in DXF — ','預覽省略，DXF 仍保留 ')+skipped+'. ':'')+
    dxL('Review only. Check separate dimensions and wiring.','僅供核對，請複查獨立標註和配線。'):dxL('Processing stays on your device.','檔案留在本機。');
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
  dxSerial++;dxSet=null;dxMessage();dxRefresh();
}
function dxLoad(text,name,demo=false,unit){
  const doc=readDXF(text,unit),view=dxfPreview(doc),inventory=inspectDxf(text.replace(/^\uFEFF/,''));
  dxDoc=doc;dxName=name;dxInitial=view;dxDemo=demo;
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
function dxBuild(){
  if(!dxDoc)return;
  dxSet=null;
  try{
    dxSet=reviseDXF(draft,dxDoc,$('dxRequest').value);
    dxMessage(dxL('Revised copy ready. Original included.','已產生副本，ZIP 內含原稿。'));
  }catch(e){dxMessage(e.message,true)}
  dxRefresh();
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
  dxBusy=true;
  try{
    const data=await window.localWorkspace.dxf();
    if(id!==dxShared)return;
    if(data.id!==id)throw new Error('Attachment changed. Share the current file again.');
    if(!data.result)return;
    const {edits,units,digest}=data.result;
    const pack=reviseDXF(draft,readDXF(dxDoc.text,units),$('dxRequest').value,edits);
    const hash=await crypto.subtle.digest('SHA-256',pack.archive);
    if(id!==dxShared)return;
    if([...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')!==digest)throw new Error('The agent and browser copies differ.');
    dxSet=pack;clearInterval(dxTimer);
    dxMessage(dxL('Agent revision verified. Compare the two drawings below.','AI 助手改圖完成，已核對檔案一致。'));
  }catch(e){if(id===dxShared){clearInterval(dxTimer);dxMessage(e.message,true)}}
  finally{dxBusy=false;if(!dxShared||id===dxShared&&dxSet)dxRefresh()}
}
$('dxSend').onclick=async()=>{
  if(dxShared){dxCancelShare();dxMessage();dxRefresh();return}
  if(!dxDoc||dxBusy)return;
  const serial=dxSerial;
  dxBusy=true;dxSet=null;dxRefresh();
  try{
    const {id}=await window.localWorkspace.dxf({text:dxDoc.text,brief:$('dxRequest').value,units:dxDoc.unit??undefined});
    if(serial!==dxSerial){await window.localWorkspace.dxf({clear:id});return}
    dxShared=id;
    dxMessage(dxL('Shared. Tell your connected agent to finish the shared DXF.','已分享。請在 AI 對話中要求助手完成這份 DXF。'));
    dxTimer=setInterval(dxPoll,1200);
  }catch(e){dxMessage(e.message,true)}
  finally{dxBusy=false;dxRefresh()}
};
$('dxRequest').oninput=()=>{dxDemo=false;dxReset()};
$('dxUnits').onchange=()=>{if(dxDoc){dxDoc=readDXF(dxDoc.text,$('dxUnits').value||undefined);dxReset()}};
$('dxLang').value=$('lang').value;
$('dxLang').onchange=()=>{if(dxDemo){$('dxRequest').value=dxSampleText();dxReset()}else dxRefresh()};
$('dxfMode').onclick=()=>{if(!dxDoc)$('dxLang').value=$('lang').value;switchDXF(true)};
$('planMode').onclick=()=>switchDXF(false);
$('dxTry').onclick=()=>{try{dxLoad(dxfExample,'retrofit.dxf',true)}catch(e){dxMessage(e.message,true)}};
$('dxDrop').onclick=()=>$('file').click();
$('dxRun').onclick=dxBuild;
$('dxZip').onclick=()=>{if(!dxSet)dxBuild();dxSave()};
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
if(options.get('example')==='dxf'){switchDXF(true);$('dxTry').click();dxBuild()}
else dxRefresh();
