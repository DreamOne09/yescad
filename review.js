// The static site has no network transport. Only the local MCP process
// serves the version with localMode enabled and a same-origin connection.
const localMode = false;
let review=null;
let original=false;
function lock(active){
  for(const node of document.querySelectorAll('.work,.mainbar,nav,.modeSwitch,#dxPanel'))node.inert=active;
}
function showProposal(c){
  if(!$('dxPanel').hidden)switchDXF(false);
  review=c;
  original=false;
  lock(true);
  $('review').hidden=false;
  $('proposalTitle').textContent=localMode?'Agent proposal · awaiting review':'Example proposal · no model connected';
  $('delta').textContent=groups.slice(1).map(([key,name])=>{
    const d=c.delta[key];
    return name+' '+metres(c.before[key])+' → '+metres(c.after[key])+' ('+(d>0?'+':'')+metres(d)+')';
  }).join('   ·   ');
  $('count').textContent=c.changes.length+' point changes in mm';
  $('moves').textContent=c.changes.map(p=>p.id+'   ('+p.from.join(', ')+') → ('+p.to.join(', ')+')').join('\n');
  compareProposal();
}
function compareProposal(){
  const doc=original?state.doc:draft(review.plan);
  $('drawing').innerHTML=doc.svg;
  $('before').textContent=original?'Show proposed':'Show original';
  $('changeTitle').textContent=original?'ORIGINAL':'PROPOSED';
  $('notice').textContent='Review '+review.changes.map(c=>c.id).join(', ')+'. No edits are saved until you apply.';
  $('change').hidden=true;
  $('tryReview').hidden=true;
  $('inspector').hidden=true;
  for(const [key] of groups.slice(1))$('total-'+key).textContent=metres(doc.report.length[key]);
  $('total').textContent=metres(Object.values(doc.report.length).reduce((a,b)=>a+b,0));
  for(const c of review.changes){
    const point=document.querySelector('[data-point="'+c.id+'"]');
    point.classList.add('active');
    if(!original){
      const mark=document.createElementNS('http://www.w3.org/2000/svg','g');
      const [x,y]=c.from,[u,v]=c.to;
      mark.innerHTML='<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="#546570" stroke-width="22" stroke-dasharray="45 45"/><circle cx="'+x+'" cy="'+y+'" r="117" fill="white" stroke="#546570" stroke-dasharray="55 34" stroke-width="30"/>';
      point.parentNode.prepend(mark);
    }
  }
}
function clearProposal(){
  review=null;
  $('review').hidden=true;
  lock(false);
}
$('tryReview').onclick=()=>showProposal(batch(state.src,[
  {id:'E03',dx:600,dy:0},{id:'E04',dx:600,dy:0},{id:'W03',dx:0,dy:-300}
]));
$('before').onclick=()=>{original=!original;compareProposal()};
function decide(accept){
  if(!review)return;
  if(localMode)return window.localWorkspace.decide(accept);
  const plan=review.plan;
  clearProposal();
  if(accept)commit(plan,state.name,selected?.id);
  else render(selected?.id);
}
$('accept').onclick=()=>decide(true);
$('decline').onclick=()=>decide(false);

function connect(){
  const key=location.hash.slice(1);
  $('session').hidden=false;
  const message=text=>{$('session').textContent=text};
  lock(true);
  if(!/^[0-9a-f]{64}$/.test(key)){
    message('Open the complete private URL returned by open_workspace.');
    return;
  }
  let version=0,writing=false,reading=false;
  function sync(data,id,change){
    if(data.revision<version)return;
    version=data.revision;
    clearProposal();
    state={name:'LOCAL SESSION',src:data.plan,doc:draft(data.plan),change};
    render(id??selected?.id);
    $('undo').disabled=!data.canUndo;
    if(data.pending)showProposal(data.pending);
    message('Connected to local MCP · revision '+version+' · '+data.status+'. Your agent can read this plan. Keep this URL private.');
  }
  async function request(body){
    const headers={Authorization:'Bearer '+key};
    if(!body && version)headers['If-None-Match']='"'+version+'"';
    const settings={headers,cache:'no-store',signal:AbortSignal.timeout(5000)};
    if(body){
      headers['Content-Type']='application/json';
      settings.method='POST';
      settings.body=JSON.stringify({...body,base:version});
    }
    const res=await fetch('/session',settings);
    if(res.status===304)return null;
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Session unavailable');
    return data;
  }
  async function refresh(){
    if(reading||writing||drag||$('modal').open)return;
    reading=true;
    try{
      const data=await request();
      if(data&&!writing&&!drag&&!$('modal').open&&data.revision>version)sync(data);
    }catch{
      message('Local connection lost. Check the MCP process and reopen its private URL.');
    }finally{reading=false}
  }
  async function edit(action,source,id,change){
    if(writing||!version)return;
    writing=true;
    lock(true);
    $('review').inert=true;
    try{sync(await request({action,source}),id,change)}
    catch(e){
      if(!review)render(selected?.id);
      error(e.message+'. Check the current workspace before trying again.');
      lock(Boolean(review));
    }finally{writing=false;$('review').inert=false}
  }
  window.localWorkspace={
    async dxf(body,revision=0){
      const res=await fetch('/dxf',{method:body?'POST':'GET',cache:'no-store',
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','X-YesCAD-Revision':String(revision)},
        body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
      const data=await res.json();
      if(!res.ok)throw new Error(data.error||'Private connection unavailable.');
      return data;
    },
    edit:(src,name,id,change)=>edit('edit',src,id,change),
    undo:()=>edit('undo'),
    decide:accept=>edit(accept?'accept':'discard')
  };
  message('Connecting to your local agent…');
  refresh();
  setInterval(refresh,800);
}
if(localMode)connect();
