import {sample,batch} from './engine.mjs';
const moves=[
  {id:'E03',dx:600,dy:0},
  {id:'E04',dx:600,dy:0},
  {id:'W03',dx:0,dy:-300}
];
const result=batch(sample,moves);
const bytes=params=>Buffer.byteLength(JSON.stringify(params),'utf8');
const fullPlan=bytes({name:'draft_plan',arguments:{source:result.plan}});
const liveEdit=bytes({name:'propose_edit',arguments:{revision:1,moves}});
console.log(JSON.stringify({
  measure:'UTF-8 bytes of one compact tools/call params object',
  fullPlan,liveEdit,deltaMillimetres:result.delta
},null,2));
