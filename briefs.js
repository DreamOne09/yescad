// Offline recognition is deliberately limited. A model can instead send a
// typed design or a custom plan. Unknown requirements must remain visible.
const unclear = detail => {
  throw new Error(detail+' Use a connected agent for a custom drawing. No drawing was created.');
};
function mm(value,unit='m') {
  const factor={m:1000,cm:10,mm:1,米:1000,公尺:1000,公分:10,厘米:10,毫米:1,meters:1000,metres:1000,meter:1000,metre:1000};
  const n=Number(value)*factor[unit];
  if(!Number.isSafeInteger(Math.round(n)) || Math.abs(Math.round(n)-n)>0.000001 || n<=0) unclear('Check lengths and units.');
  return Math.round(n);
}
function normalized(brief){
  const en='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
  const digits='零一二三四五六七八九';
  return brief.normalize('NFKC').toLowerCase().replace(/[’]/g,"'")
    .replace(/\b[a-z]+\b/g,w=>en.includes(w)?String(en.indexOf(w)):w)
    .replace(/[一二兩三四五六七八九十]+(?=\s*(?:名|座|個|張|間|排|位|人|席|公尺|公分|米))/g,v=>{
      const parts=v.replaceAll('兩','二').split('十');
      if(parts.some(word=>word.length>1)||parts.length>2)unclear('Use digits for this count.');
      return String(parts.length===1?digits.indexOf(parts[0]):(parts[0]?digits.indexOf(parts[0]):1)*10+digits.indexOf(parts[1]));
    });
}
function residue(text){
  const rest=text.replace(/\b(?:a|an|the|and|or|of|for|in|with|to|at|on|per|each|every|my|me|this|that|from|please|design|finish|give|make|send|provide|prepare|i|need|want|draw|draft|create|plan|concept|plans|schematic|review|layout|set|conceptual|generate|include|including|put|add|provide|all|client|return|get|package|drawings?|power|outlets?|sockets?|points?|water|drainage|services|electrical|plumbing|workstations?|desks?|student|seats?|desk|people|seat|room|floor|zip|pdf|a3|dxf|svg|csv|files?|editable|deliver|it|as|plus|total|arrange|seating|place|tables?|center|centre|central|wide|width|by|down|up|along|facing|wall|front|back|provide|report|summary|changes|revised|difference|original|unchanged|everything|else|keep|leave|other|only|their|its|together|both|attached|too|same|also|show|save|copy|list)\b/g,' ')
    .replace(/直接|請|幫我|我要|做一份|做好|完成|給我|幫忙|繪製|規劃|設計|畫|整理|產生|建立|新建|一間|一個|一份|原本|原圖|原稿|原始|保留|不要動|其他|其餘|其他的|不動|不變|改版|修改|改圖|只要|只|位置|配置|平面|概念|示意|每個|每張|每桌|每席|各|學生|桌子|座位|書桌|課桌椅|課桌|桌|插座|供電|電源|電力|點位|電源點|給排水|排水|給水|水電|個|一同|一起|跟著|隨著|同時|也|清單|圖面|圖檔|圖紙|可編輯|差異|摘要|變更|新版|更新|變動|列出|說明|結果|檔案|輸出|打包|交付|客戶|下載|並且|需要|想要|容納|附上|附|提供|排成|分成|安排|正面|前方|前面|前牆|面向|寬度|淨寬|寬|中間|中央|留出|保留|放在|設置|加上|一併|張|留|間|名|席|能|的|含|有|要|與|和|及|加|並|把|將|以|給|出|也|在|都|用|做|為|成|配|設|放|點|圖|版|後|再|可|新|請|套|上|下/g,' ')
    .replace(/[\s,;，。．：、.!?？!()「」'"/\u2014-]+/g,'');
  if(rest)unclear('Unrecognized requirement near “'+rest.slice(0,48)+'”.');
}
function takeOnce(state,pattern,key){
  const found=[...state.text.matchAll(pattern)];
  if(found.length>1)unclear('Ambiguous '+key+'.');
  if(found.length)state.text=state.text.replace(pattern,' ');
  return found[0];
}
function storageBrief(state,take){
  take(/\bwhiteboard\b|白板/g,'whiteboard')||unclear('Identify the whiteboard.');
  take(/\b(?:on (?:each|either) side|(?:on )?both sides|(?:to the )?left and right)\b|左右兩側|左右兩邊|左右|兩側|兩邊/g,'cabinet positions')||unclear('This edit adds one cabinet on each side of the whiteboard.');
  const count=take(/(\d+)\s*[- ]?(?:seats?\b|students?\b|人|席|位學生)/g,'existing seat count');
  const dimensions=take(/(\d+(?:\.\d+)?)\s*(mm|cm|metres?|meters?|m\b|公分|公尺|毫米|米)?\s*(?:x|×|by|乘)\s*(\d+(?:\.\d+)?)\s*(mm|cm|metres?|meters?|m\b|公分|公尺|毫米|米)/g,'cabinet size');
  let width,depth;
  if(dimensions){
    width=mm(dimensions[1],dimensions[2]||dimensions[4]);
    depth=mm(dimensions[3],dimensions[4]);
  }else{
    const w=take(/(\d+(?:\.\d+)?)\s*(mm|cm|meters?|metres?|m)\s+wide\b|寬(?:度)?\s*(\d+(?:\.\d+)?)\s*(公分|公尺|毫米|米|mm|cm|m)/g,'cabinet width');
    const d=take(/(\d+(?:\.\d+)?)\s*(mm|cm|meters?|metres?|m)\s+deep\b|深(?:度)?\s*(\d+(?:\.\d+)?)\s*(公分|公尺|毫米|米|mm|cm|m)/g,'cabinet depth');
    if(!w||!d)unclear('Specify cabinet width and depth, for example 1800 x 600 mm.');
    width=mm(w[1]??w[3],w[2]??w[4]);
    depth=mm(d[1]??d[3],d[2]??d[4]);
  }
  state.text=state.text
    .replace(/\bprepare\b|\beach 1(?=\s|$)/g,' ')
    .replace(/\b(?:another|version|of|the|existing|current|classroom|keep|preserve|add|give|make|each|me|i|need|and|a|an|at|on|to|place|put|please|against|along|front wall|by|all|other|everything|else|unchanged|as is|furniture|outlets|desks|sockets|seats|them|drawings?|editable|files?|zip|pdf|dxf|with|send|return|provide|original|revised|change summary)\b/g,' ')
    .replace(/\b(?:1\s+)?(?:storage\s+)?cabinets?\b/g,' ')
    .replace(/幫我|請|把|教室|另出一版|另存新版|靠前牆|前牆|各放|各加|加上|新增|各設|加裝|各|放|加|設置|1座|1個|收納櫃|儲物櫃|櫃子|原本|的|家具|和|及|插座|課桌|都|保留|其他|不變|不動|給我|可編輯|圖面|圖檔|檔案|新版|差異摘要|在|與|並|一份/g,' ')
    .replace(/[\s,;，。．：、.!?？!()「」'"/\u2014]+/g,'');
  if(state.text)unclear('Unrecognized cabinet requirement near “'+state.text.slice(0,48)+'”.');
  return {kind:'storage',cabinetWidthMm:width,cabinetDepthMm:depth,...(count?{seats:Number(count[1])}:{})};
}
export function interpret(brief){
  const state={text:normalized(brief)};
  const take=(regex,key)=>takeOnce(state,regex,key);
  if(/(?:\b(?:no|not|without|except|instead|or|less|more|only|exclude|omit)\b|不要(?!動其他)|不含|不需|無需|不設|不准|不能|禁止|除外|少於|至少|最多|最少|不可|或|僅|只|[-−]\s*\d|\d+\.\d+\s*(?:人|位|排|張|seats|people|rows|students|desks))/.test(state.text))
    unclear('A restriction or ambiguous number needs an agent.');
  if(/\bcabinets?\b|收納櫃|儲物櫃|櫃子/.test(state.text))return storageBrief(state,take);
  const moving=/\b(?:move|shift|slide)\b|移動|移到|移近|移遠|前移|後移|移/.test(state.text);
  if(moving){
    if(!/\b(?:desks?|tables?|seats?|workstations?)\b|桌|座位/.test(state.text))unclear('This edit moves desks together with their power points.');
    const row=take(/\b(front|back|last|first|rear)\s+row\b|(最後|最前|第1|第一|前|後)(?:一|1)?排/g,'row');
    const direction=take(/\b(?:toward[s]? (?:the )?(?:whiteboard|board|front)|forward[s]?|backward[s]?|toward[s]? (?:the )?(?:back|rear))\b|往前|向前|朝白板|往後|向後|前移|後移/g,'direction');
    const by=take(/(\d+(?:\.\d+)?)\s*(millimeters|millimetres|cm|mm|metres?|meters?|m|公分|公尺|毫米|厘米|米)/g,'distance');
    if(!row||!direction||!by)unclear('Specify front or back row, distance and direction.');
    if(/\b(?:front|back|up|down|water|drainage|plumbing|room|wall|electrical services|both|all)\b|給水|排水|水電|全部|所有|原位|前面|後面/.test(state.text))
      unclear('Check the objects and direction for the row change.');
    state.text=state.text.replace(/\b(?:move|shift|slide|classroom|existing|drawing|attached|file|change summary)\b|教室|現有|既有|移動|挪動|移|往|方向|公分|跟|連同/g,' ');
    residue(state.text);
    const down=/back|rear|後/.test(direction[0]);
    return {kind:'revision',row:/front|first|最前|第1|第一|^前/.test(row[0])?'front':'back',
      shiftMm:(down?-1:1)*mm(by[1],by[2].replace(/millimeters|millimetres/,'mm'))};
  }
  state.text=state.text.replace(/1間(?=辦公室|教室)|1間(?=\s*\d+)|1個(?=電源點|插座|電源)|\b1 (?=power point|outlet|socket|meeting room|pantry|whiteboard|teacher's table)/g,' ');
  const room=take(/\b(?:office|workplace|co[- ]?working|classroom|training room)\b|辦公室|辦公空間|工作室|教室/g,'space');
  if(!room)unclear('Offline layouts support offices and classrooms.');
  const kind=/classroom|training room|教室/.test(room[0])?'classroom':'office';
  const size=take(/(\d+(?:\.\d+)?)\s*(mm|cm|metres?|meters?|m|公尺|毫米|米)?\s*(?:x|×|\*|乘|by)\s*(\d+(?:\.\d+)?)\s*(mm|cm|metres?|meters?|m\b|公尺|毫米|米)?/g,'footprint');
  const count=take(/(\d+)\s*[- ]?(?:students?\b|people\b|person\b|seats?\b|desks?\b|workstations?\b|staff\b|employees?\b|人|位|名|張|個座位|席|座位|個工位)/g,'seat count');
  const request={kind};
  if(size){
    request.widthMm=mm(size[1],size[2]||size[4]);
    request.depthMm=mm(size[3],size[4]||size[2]);
  }
  if(count)request.seats=Number(count[1]);
  if(kind==='office'){
    if(/\b(?:front|back|up|down|along|facing|wall|centre|center|central|student)\b|前方|前面|前牆|後方|中央|中間|面向|學生/.test(state.text))
      unclear('A specific placement needs a custom office.');
    take(/\bmeeting room\b|(?:1間)?會議室/g,'meeting room');
    take(/\bpantry\b|(?:1間)?茶水間/g,'pantry');
  }else{
    if(/\b(?:water|drainage|plumbing|back|rear|along|wall)\b|給水|排水|水電|後面|後方/.test(state.text))unclear('This classroom has power and a front board only.');
    const rows=take(/(\d+)\s*(?:rows?\b|排)/g,'rows');
    if(rows)request.rows=Number(rows[1]);
    const aisle=take(/\baisle\b|走道|通道/g,'aisle');
    if(aisle){
      const length=take(/(\d+(?:\.\d+)?)\s*(mm|cm|meters?|metres?|m\b|公尺|公分|毫米|米)/g,'aisle width');
      if(length)request.aisleMm=mm(length[1],length[2]);
    }
    state.text=state.text.replace(/\b(?:whiteboard|board|teacher's|teacher|lectern|instructor|instructor's|students|chairs)\b|白板|講桌|教師桌|老師桌|講台|老師|講師/g,' ');
  }
  residue(state.text);
  return request;
}
