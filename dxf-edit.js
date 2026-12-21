import {readDXF,dxfCoords,dxfLabel,dxfValue} from './dxf-reader.js';
import {dxfOutlet,followWires,verifyWires} from './wiring.js';
import {routeDrawing} from './routing.js';
import {layerOptions} from './audit.js';

function exactlyOne(items,name){
  if(items.length!==1)throw new Error(items.length?'Multiple matches for '+name+'. Specify the location or label.':'No exact match for '+name+'.');
  return items[0];
}
function dxfClean(s){return s.trim().replace(/^["“「](.*)["”」]$/u,'$1').trim()}
function dxfTargets(doc,phrase,focus){
  const target=dxfClean(phrase.replace(/^(?:the\s+|把|將)/i,''));
  if(/^(?:it|that one|same outlet|that outlet|它|剛剛那個|剛才那個|那個|那個插座|剛剛那個插座|剛才那個插座)$/i.test(target)){
    const last=doc.entities.find(e=>e.ref===focus);
    if(!last||(/outlet|插座/i.test(target)&&!dxfOutlet(last)))throw new Error('No single previous target. Name the outlet or object.');
    return [last];
  }
  const location=target.match(/^(?:(rightmost|leftmost|topmost|bottommost|all)\s+|(最右|最左|最上|最下|所有|全部)(?:邊|側|方)?(?:的)?)?(?:(?:power |electrical )?(?:outlets?|sockets?)|(?:電源)?插座)$/i);
  const eq=s=>s.trim().toLowerCase()===target.toLowerCase();
  if(!location){
    const matches=doc.entities.filter(e=>e.type==='INSERT'&&(eq(e.name)||e.attrs.some(a=>eq(dxfLabel(a)))));
    if(matches.length)return [exactlyOne(matches,target)];
    const literal=target.match(/^(?:text\s+|文字\s*)(.+)$/i);
    if(literal)return [exactlyOne(doc.entities.filter(e=>['TEXT','MTEXT'].includes(e.type)&&dxfLabel(e)===dxfClean(literal[1])),target)];
    throw new Error('Could not identify “'+target.slice(0,60)+'”. Use an exact block label or ask a connected agent.');
  }
  const hits=doc.entities.filter(dxfOutlet);
  const pick=(location[1]??location[2]??'').toLowerCase();
  if(!pick||!hits.length)return [exactlyOne(hits,target)];
  if(hits.some(e=>!e.coords))throw new Error('A matching outlet cannot be located reliably.');
  if(['all','所有','全部'].includes(pick))return hits;
  const axis=/right|left|右|左/.test(pick)?'x':'y';
  const extreme=(/right|top|右|上/.test(pick)?Math.max:Math.min)(...hits.map(e=>e.coords[0][axis]));
  return [exactlyOne(hits.filter(e=>Math.abs(e.coords[0][axis]-extreme)<1e-8),target)];
}

// Restricted local grammar. A connected agent can resolve arbitrary wording
// against the paginated model inventory and send its own checked object list.
export function dxfIntent(doc,brief,focus){
  const parts=brief.trim().replace(/[。.]$/,'').split(/\s*(?:[;,；，]|\s+and\s+(?=move|shift|rename|change)|並(?:且)?(?=將|把|移))\s*/i);
  return parts.flatMap(raw=>{
    const s=raw.trim().replace(/^(?:please\s+|and\s+|請幫我|請|幫我|再)/i,'').trim()
      .replace(/^(?=往|向)/,'它').replace(/再(?=往|向)/,'')
      .replace(/^(move|shift) it (?:another )?/i,'move it ').replace(/^(up|down|left|right)\s+/i,'move it $1 ')
      .replace(/^(move it (?:up|down|left|right)) another /i,'$1 ');
    const rename=s.match(/^(?:rename|change)\s+(?:the\s+)?(?:text\s+)?(.+?)\s+to\s+(.+)$/i)||
      s.match(/^(?:把|將)?\s*(?:文字)?\s*(.+?)\s*(?:改名為|改為|改成|更名為)\s*(.+)$/);
    if(rename){
      const old=dxfClean(rename[1]),label=dxfClean(rename[2]);
      if(!old||!label||/\s+(?:and|then|except)\s+|[，。]|並且|再把|然後|另外|同時|以及|其他不動/i.test(label))
        throw new Error('Use one clear replacement label per change.');
      const hit=exactlyOne(doc.entities.filter(e=>['TEXT','MTEXT'].includes(e.type)&&dxfLabel(e).trim()===old),old);
      return [{ref:hit.ref,label}];
    }
    const a=s.match(/^(?:move|shift)\s+(.+?)\s+(left|right|up|down)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s*(mm|cm|m)$/i)||
      s.match(/^(?:把|將)?\s*(.+?)\s*(?:往|向)(左|右|上|下)\s*(?:移動|移|挪)?\s*(\d+(?:\.\d+)?)\s*(毫米|公釐|公分|公尺|米|mm|cm|m)$/i);
    const b=s.match(/^(?:move|shift)\s+(.+?)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s*(mm|cm|m)\s+(?:to the )?(left|right|up|down)$/i);
    if(!a&&!b)throw new Error('Unsupported request. Try “Move P03 left 30 cm” or use a connected agent. No changes made.');
    const [,target,direction,distance,unit]=a??[b[0],b[1],b[4],b[2],b[3]];
    const n=+distance*({mm:1,cm:10,m:1000,毫米:1,公釐:1,公分:10,公尺:1000,米:1000})[unit.toLowerCase()];
    if(Math.abs(n-Math.round(n))>1e-7)throw new Error('Use whole millimetres.');
    const delta=Math.round(n)*(/left|down|左|下/i.test(direction)?-1:1);
    return dxfTargets(doc,target,focus).map(e=>({ref:e.ref,...(/left|right|左|右/i.test(direction)?{dxMm:delta}:{dyMm:delta})}));
  });
}
export function repairInstruction(brief){
  const instruction=brief.trim().replace(/[.。]$/,'');
  const match=instruction.match(/(?:^|\s+and\s+|[,，；;]\s*|並)(?:(?:please )?(?:check and (?:fix|repair)|fix|repair) (?:all |the )?wiring(?: conflicts)?|(?:請幫我|幫我|請)?(?:檢查並)?(?:修正|修好|修復)(?:(?:整張圖|這張圖)的|所有)?配線(?:衝突)?)$/i);
  return match?instruction.slice(0,match.index).trim():null;
}
export function editDXF(draft,doc,brief,edits,focus,options={}){
  if(typeof brief!=='string'||!brief.trim()||brief.length>3000)throw new Error('Describe the change in 1–3000 characters.');
  const {repairRef,layerRoles}=options;
  const moveOnly=repairInstruction(brief);
  const repair=options.routing==='all'||(!repairRef&&!edits&&moveOnly==='');
  const {roles}=layerOptions(doc,layerRoles);
  const requests=edits??(repair||repairRef?[]:dxfIntent(doc,moveOnly??brief,focus));
  if(!Array.isArray(requests)||(!requests.length&&!repair&&!repairRef)||requests.length>128)throw new Error('Supply 1–128 edits.');
  const patches=[],changes=[],seen=new Set();
  const entities=new Map(doc.entities.map(e=>[e.ref,e]));
  for(const move of requests){
    if(!move||Object.keys(move).some(k=>!['ref','dxMm','dyMm','label'].includes(k)))throw new Error('Unexpected edit field.');
    const {ref,dxMm=0,dyMm=0,label}=move;
    const e=entities.get(ref);
    if(!e||seen.has(ref))throw new Error('Unknown or repeated object. Combine changes to the same object.');
    seen.add(ref);
    if(e.hidden||e.locked||e.unsupported)throw new Error(ref+' is read-only ('+(e.unsupported||(e.locked?'locked':'hidden'))+').');
    if(![dxMm,dyMm].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000))throw new Error('Offsets must be whole millimetres up to 1 km.');
    if(!dxMm&&!dyMm&&label===undefined)throw new Error('Empty edit.');
    const before=e.coords[0];
    const change={ref,type:e.type,layer:e.layer,from:[before.x,before.y],dxMm,dyMm};
    if(e.type==='INSERT'){
      change.block=e.name;
      change.attributes=e.attrs.map(a=>dxfLabel(a));
    }
    if(dxMm||dyMm){
      if(!doc.scale)throw new Error('Missing drawing units. Confirm the source units before moving anything.');
      for(const item of [e,...e.attrs]){
        for(const p of dxfCoords(item)){
          if(dxMm)patches.push({line:p.ix,op:'move',value:dxMm/doc.scale});
          if(dyMm)patches.push({line:p.iy,op:'move',value:dyMm/doc.scale});
        }
      }
    }
    if(label!==undefined){
      const old=dxfLabel(e);
      if(!['TEXT','MTEXT'].includes(e.type)||e.fields.get(1)?.length!==1||e.fields.has(3)||e.fields.has(101)||
         /\\|[{}]|%%|%<|[\r\n]/.test(old))throw new Error('Only simple single-part TEXT and MTEXT labels can be renamed.');
      if(typeof label!=='string'||!label.trim()||label.trim()!==label||label===old||new TextEncoder().encode(label).length>250||
         /[\u0000-\u001f\u007f\\{}]|%%|%<|[\ud800-\udfff]/u.test(label))throw new Error('Provide a different, plain single-line label.');
      if(/[^\x20-\x7e]/.test(label)&&!(Number(doc.version.slice(2))>=1021))
        throw new Error('Use DXF 2007 or later for Unicode labels.');
      change.oldLabel=old;change.label=label;
      patches.push({line:e.fields.get(1)[0].line,op:'label',value:label});
    }
    changes.push(change);
  }
  const {wires,unmatched}=followWires(draft,doc,changes,patches,roles);
  const text=patches.length?draft.patchDXF(doc.text,patches):doc.text;
  const updated=readDXF(text,doc.unit??undefined);
  verifyWires(updated,wires);
  const before=doc.text.split('\n'),after=text.split('\n');
  const expected=new Map(patches.map(p=>[p.line,p]));
  if(before.length!==after.length||updated.entities.length!==doc.entities.length)throw new Error('Unexpected DXF structure change.');
  for(const [i,old] of before.entries()){
    const patch=expected.get(i);
    const valid=!patch?after[i]===old:patch.op==='label'?after[i].replace(/\r$/,'')===patch.value:
      +after[i]!==+old&&Math.abs(+after[i]-(+old+patch.value))<1e-8;
    if(!valid)throw new Error('DXF verification failed on line '+(i+1));
  }
  const byRef=new Map(updated.entities.map(e=>[e.ref,e]));
  for(const c of changes){
    const e=byRef.get(c.ref),p=e.coords[0];
    c.to=[p.x,p.y];
    if(c.label!==undefined&&dxfValue(e,1)!==c.label)throw new Error('Text verification failed.');
  }
  const routed=routeDrawing(draft,doc,updated,wires,changes,options.clearanceMm,repair||(!repairRef&&!edits&&moveOnly!==null),layerRoles,repairRef);
  return {...routed,changes,changedFields:patches.length,wires,unmatched};
}
