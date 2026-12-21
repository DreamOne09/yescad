// Local DXF inspection. Keep the file's original layer names and never
// write selection marks into CAD output or the revision's clean sheets.
let dxRoles=[],dxPick=null,dxAudit,dxPage=0,dxStale=false;
const dxPlotName=()=>dxTabs.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.plot;
function dxRolePanel(){
  const panel=$('dxRoles'),list=$('dxRoleList');
  panel.hidden=true;list.replaceChildren();
  if(!dxDoc)return;
  const {roles,candidates}=layerOptions(dxDoc,dxRoles);
  if(!candidates.length)return;
  panel.hidden=false;
  const n=candidates.length-roles.size;
  $('dxRoleTitle').textContent=dxL('Layer roles · '+n+' unclassified','圖層用途 · '+n+' 個未分類');
  $('dxRoleHint').textContent=dxL('Only assign layers you recognize. Unclassified geometry stays outside routing checks. Names stay unchanged.',
    '只指定已確認的用途。未分類的幾何不納入繞線檢查，原圖層名稱會保留。');
  for(const {layer,count} of candidates){
    const label=document.createElement('label'),select=document.createElement('select');
    label.append(layer+' ('+count+')',select);
    for(const [value,en,zh] of [['','Unclassified','未分類'],['solid','Obstacle','障礙物'],['wall','Wall','牆'],['wire','Wiring','配線']])
      select.add(new Option(dxL(en,zh),value));
    select.value=roles.get(layer)||'';
    select.disabled=!!dxShared;
    select.onchange=()=>{
      const next=dxRoles.filter(r=>r.layer!==layer);
      if(select.value)next.push({layer,role:select.value});
      try{layerOptions(dxDoc,next)}catch(e){select.value=roles.get(layer)||'';dxMessage(e.message,true);return}
      dxRoles=next;dxSettingsChanged();dxRolePanel();
    };
    list.append(label);
  }
}
function dxSettingsChanged(){
  dxMessage();dxPick=null;dxPage=0;dxDetail=false;
  $('dxFilter').value='all';
  dxShow(dxSet?'changes.svg':'original.svg');
}
function dxMarkLocation(){
  const svg=$('dxPlot').querySelector('svg');
  if(!dxPick||!svg)return;
  const [x,y]=(dxSet||dxInitial).fit(dxPick.at);
  const w=310,h=w*632/1100;
  svg.setAttribute('viewBox',[x-w/2,y-h/2,w,h].join(' '));
  svg.style.aspectRatio='1100 / 632';
  for(const node of svg.querySelectorAll('polyline,[data-change]'))node.setAttribute('vector-effect','non-scaling-stroke');
  const ring=document.createElementNS(svg.namespaceURI,'circle');
  for(const [key,value] of Object.entries({cx:x,cy:y,r:13,stroke:'#0875b9','stroke-width':1.2,fill:'#0580c8','fill-opacity':.08,'data-locator':dxPick.id}))
    ring.setAttribute(key,value);
  svg.append(ring);
}
function dxPin(row,button){
  const svg=$('dxPlot').querySelector('svg');
  if(!row.at||!svg||dxPick||dxDetail||dxPlotName()==='drawing.svg'||row.status==='skipped')return;
  const [x,y]=(dxSet||dxInitial).fit(row.at);
  const group=document.createElementNS(svg.namespaceURI,'g');
  const color=({open:'#bd3b19',fixed:'#00745b',review:'#946003'})[row.status];
  const z=window.matchMedia('(max-width: 600px)').matches?1.65:1;
  group.setAttribute('data-pin',row.id);
  group.setAttribute('transform','translate('+x+' '+y+') scale('+z+')');
  const shift=x>950?-80:24;
  const above=y>80?-47:13;
  function node(type,attrs){
    const el=document.createElementNS(svg.namespaceURI,type);
    for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);
    group.append(el);return el;
  }
  node('line',{x1:0,y1:0,x2:shift+22,y2:above+16,stroke:color,'stroke-width':2});
  node('circle',{r:8,fill:color,stroke:'white','stroke-width':2.5});
  node('rect',{x:shift,y:above,width:row.ref.length*11+16,height:28,rx:5,fill:color,stroke:'white','stroke-width':1.5});
  node('text',{x:shift+8,y:above+20,fill:'white','font-family':'monospace','font-size':18,'font-weight':700}).textContent=row.ref;
  node('title',{}).textContent=button.title;
  group.onclick=()=>button.click();
  svg.append(group);
}
function dxIssueRows(){
  const list=$('dxIssueList'),filter=$('dxFilter');
  for(const pin of $('dxPlot').querySelectorAll('[data-pin]'))pin.remove();
  list.replaceChildren();
  const historical=dxPlotName()==='conflict.svg'||dxSet&&dxPlotName()==='original.svg';
  const groups={open:dxL('Open','待修'),fixed:dxL('Fixed','已修正'),review:dxL('Review','待確認'),skipped:dxL('Unchecked','未檢查')};
  const kinds={
    obstacle:dxL('Obstacle','障礙物'),outlet:dxL('Wire on outlet','配線穿過插座'),
    'self-crossing':dxL('Self-crossing','自身交叉'),'wire-crossing':dxL('Wire crossing','配線交叉'),
    'outlet-overlap':dxL('Outlet overlap','插座重疊'),'outlet-obstacle':dxL('Blocked outlet','插座受阻'),
    'no-endpoint':dxL('No matching endpoint','找不到重合端點'),unchecked:dxL('Outside check','未納入檢查')
  };
  const issues=dxAudit.issues;
  const mode=filter.value||'all';
  filter.replaceChildren();
  filter.setAttribute('aria-label',dxL('Issue status','問題狀態'));
  for(const [k,label] of Object.entries({all:dxL('All','全部'),...groups})){
    const n=k==='all'?issues.length:issues.filter(r=>r.status===k).length;
    if(n)filter.add(new Option(label+' ('+n+')',k));
  }
  filter.value=[...filter.options].some(o=>o.value===mode)?mode:'all';
  const rows=issues.filter(i=>filter.value==='all'||filter.value===i.status);
  const start=dxPage*10<rows.length?dxPage*10:0;
  dxPage=start/10;
  $('dxPaging').hidden=rows.length<=10;
  $('dxPrev').disabled=!start;
  $('dxMore').disabled=start+10>=rows.length;
  $('dxPrev').setAttribute('aria-label',dxL('Previous issues','上一頁'));
  $('dxMore').setAttribute('aria-label',dxL('Next issues','下一頁'));
  $('dxPageCount').textContent=(start+1)+'–'+Math.min(start+10,rows.length)+' / '+rows.length;
  $('dxIssueHeading').textContent=dxL('Wiring review','配線核對表');
  $('dxReport').textContent=dxL('Issues CSV ↓','核對表 CSV ↓');
  for(const row of rows.slice(start,start+10)){
    const item=document.createElement('div'),jump=document.createElement('button');
    const badge=document.createElement('span'),id=document.createElement('strong'),detail=document.createElement('span');
    item.className='dxIssue';
    badge.textContent=groups[row.status];badge.dataset.state=row.status;
    id.textContent=[row.ref,row.label,row.otherLayer,row.other].filter(Boolean).join(' · ');
    let metric=row.reason||kinds[row.kind];
    if(row.gapMm!==undefined){
      metric=dxL('Gap ','間距 ')+(row.beforeMm!==undefined?row.beforeMm+' → ':'')+row.gapMm+' mm';
      const missing=+(dxAudit.clearanceMm-row.gapMm).toFixed(6);
      if(missing>0)metric+=dxL(' · short by '+missing+' mm',' · 差 '+missing+' mm');
    }
    detail.textContent=metric;
    jump.title=[row.id,row.layer,row.at?.join(', '),row.at?dxAudit.unit:''].filter(Boolean).join(' · ');
    jump.dataset.issue=row.id;
    jump.setAttribute('aria-pressed',String(dxPick?.id===row.id));
    jump.disabled=!row.at;
    jump.append(badge,id,detail);
    jump.onclick=()=>{
      dxPick=dxPick?.id===row.id?null:row;
      dxDetail=false;
      dxShow(dxPlotName());
      $('dxPlot').scrollIntoView({block:'nearest'});
      [...list.querySelectorAll('[data-issue]')].find(b=>b.dataset.issue===row.id)?.focus({preventScroll:true});
    };
    item.append(jump);
    dxPin(row,jump);
    if(!historical&&row.repairRef&&!dxShared){
      const fix=document.createElement('button');
      fix.textContent=dxL('Fix wire','只修這條線');
      fix.dataset.fix=row.repairRef;
      fix.onclick=()=>{
        if($('dxRequest').value.trim()){dxMessage(dxL('Apply or clear the typed request before repairing one wire.','請先套用或清空輸入的需求，再單獨修正配線。'),true);return}
        if(dxBuild(false,row.repairRef)){dxPick=row;dxShow('changes.svg')}
      };
      item.append(fix);
    }
    list.append(item);
  }
}
function dxRouteStatus(name){
  const bar=$('dxRouteCheck'),section=$('dxIssues');
  bar.replaceChildren();bar.hidden=section.hidden=true;dxAudit=null;dxStale=false;
  if(!dxDoc)return;
  const report=dxSet?.summary.routing,state=dxSet?.state,unit=state?.unit??dxDoc.unit??undefined;
  const rejected=name==='conflict.svg',original=dxSet&&name==='original.svg';
  try{
    const margin=dxMarginValue();
    dxStale=!!report&&(margin!==report.clearanceMm||JSON.stringify(dxRoles)!==JSON.stringify(report.layerRoles));
    const data=dxAudit=rejected?{...report,issues:report.proposed,conflicts:report.detected}:
      original?inspectRouting(readDXF(dxSet.files['original.dxf'],unit),report?.clearanceMm??margin,state.layerRoles):
      report&&!dxStale?report:inspectRouting(state?readDXF(state.text,unit):dxDoc,margin,dxRoles);
    if(data.status!=='checked')return;
    if(!data.wireCount&&!data.issues.length&&!data.unclassified.length)return;
    const fixed=!original&&!rejected&&!dxStale?report?.repairs.length??0:0;
    const review=data.issues.filter(i=>i.status==='review').length;
    bar.hidden=false;bar.dataset.alert=String(rejected||!!data.conflicts.length||!!data.skipped.length||!!review||dxStale);
    const title=document.createElement('strong');
    title.textContent=rejected?dxL('Rejected path · review only','原路徑衝突 · 僅供比較'):
      fixed?dxL('Auto-routed · '+fixed,'自動繞線 · '+fixed+' 條'):dxL('XY conflict check','平面衝突檢查');
    const detail=document.createElement('span');
    const m=data.clearanceMm,n=data.conflicts.length;
    detail.textContent=dxL(n+' conflict'+(n===1?'':'s')+' · '+data.obstacles+' obstacle'+(data.obstacles===1?'':'s')+' · '+m+' mm margin',n+' 個衝突 · '+data.obstacles+' 個障礙物 · 間距 '+m+' mm');
    bar.append(title,detail);
    if(data.issues.length){
      const first=data.issues[0];
      if(first.otherLayer)bar.append(first.ref+' / '+first.otherLayer+' '+first.other);
      if(review||data.skipped.length){
        const extra=document.createElement('span');
        extra.textContent=dxL(review+' to review · '+data.skipped.length+' unchecked',review+' 個待確認 · '+data.skipped.length+' 個未檢查');
        bar.append(extra);
      }
      section.hidden=false;dxIssueRows();
    }
    if(data.unclassified.length){
      const layers=document.createElement('button');
      layers.textContent=dxL(data.unclassified.length+' unclassified layer'+(data.unclassified.length===1?'':'s'),data.unclassified.length+' 個未分類圖層');
      layers.onclick=()=>{$('dxRoles').open=true;$('dxRoles').scrollIntoView({block:'nearest'});$('dxRoleTitle').focus()};
      bar.append(layers);
    }
    if(dxStale){
      bar.append(dxL('Settings changed. Fix wiring or restore the saved check to download.',
        '設定已變更。請修正配線或還原上次檢查設定再下載。'));
      const reset=document.createElement('button');
      reset.textContent=dxL('Restore check','還原檢查設定');
      reset.onclick=()=>{
        $('dxMargin').value=String(report.clearanceMm);dxRoles=report.layerRoles;
        dxRolePanel();dxSettingsChanged();
      };
      bar.append(reset);
    }
  }catch(e){dxStale=true;bar.hidden=false;bar.dataset.alert='true';bar.textContent=e.message}
  finally{
    const typed=!dxShared&&!!$('dxRequest').value.trim();
    $('dxZip').disabled=dxBusy||!!dxShared&&!dxSet||dxStale&&!typed;
    $('dxCAD').disabled=$('dxPDF').disabled=!dxSet||typed||dxStale;
    $('dxContinue').hidden=!dxSet||!!dxShared||typed||dxStale;
  }
}
$('dxFilter').onchange=()=>{dxPage=0;dxPick=null;dxShow(dxPlotName())};
$('dxPrev').onclick=()=>{dxPage--;dxIssueRows()};
$('dxMore').onclick=()=>{dxPage++;dxIssueRows()};
$('dxReport').onclick=()=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([issuesCSV(dxAudit)],{type:'text/csv;charset=utf-8'}));
  link.download='issues.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
};
