import {editDXF} from './dxf-edit.js';
import {dxfSheets} from './dxf-view.js';
import {packFiles} from './delivery.js';
import {csvCell,issuesCSV} from './audit.js';

export function describeDXFChange(c){
  const target=c.block?c.block+' '+c.attributes.join(' '):c.type;
  const description=[target.trim()+' on '+c.layer];
  if(c.dxMm||c.dyMm)description.push('XY shift '+c.dxMm+', '+c.dyMm+' mm');
  if(c.label!==undefined)description.push(c.oldLabel+' → '+c.label);
  return description.join('  ·  ');
}
export function reviseDXF(draft,doc,brief,edits,prior,options={}){
  if(prior&&(prior.text!==doc.text||prior.unit&&prior.unit!==doc.unit))throw new Error('Revision does not match the drawing.');
  const revision=(prior?.history.length??0)+1;
  if(revision>50)throw new Error('Save this drawing and start another session after 50 edits.');
  const layerRoles=options.layerRoles??prior?.layerRoles??[];
  const {updated,changes,changedFields,wires,unmatched,routing,proposal}=editDXF(draft,doc,brief,edits,prior?.focus,{...options,layerRoles});
  const sheets=dxfSheets(doc,updated,[...changes,...wires],proposal,routing);
  const omitted=Object.entries(sheets.skipped).map(([key,count])=>key+' ('+count+')').join(', ')||'none';
  const notes=[
    'The original is included byte for byte. Only the listed model-space fields changed.',
    'Units: '+(doc.unit||'unknown')+' ('+doc.unitSource+'). Coordinates below use drawing units. Offsets use mm.',
    'Plot omissions: '+omitted+'. Omitted geometry stays in the DXF.',
    'The PDF and SVG are simplified XY reviews. Text placement, fonts, line types and plot styles can differ.',
    ...(routing?['XY routing review at '+routing.clearanceMm+' mm drawing margin. '+routing.detected.length+' candidate conflicts, '+routing.repairs.length+' rerouted paths, '+routing.conflicts.length+' remaining conflicts, '+routing.skipped.length+' skipped objects.',
      'The margin is a drawing preference. Verify clearances, dimensions and connectivity in CAD. No electrical or code checks.',
      ...(routing.repairs.length?['conflict.svg shows the rejected path for comparison. Use revised.dxf for the edited geometry.']:[])]:[]),
    ...(wires.length?['Updated '+wires.length+' wire objects. Check the reported vertices and lengths. Independent dimensions, layouts and schedules stay unchanged.',
      ...wires.map(w=>w.ref+' '+w.layer+' '+w.beforeMm+' -> '+w.afterMm+' mm'+(w.direct?' (direct diagonal, check routing)':''))]:
      ['No changes to separate wiring, attached dimensions, layouts or schedules.']),
    ...(unmatched.length?['No recognized wire endpoint at '+unmatched.join(', ')+'. Check the source drawing.']:[]),
    'Review the revised DXF in the originating CAD application before use. Not for construction.'
  ];
  const moved=changes.filter(c=>c.dxMm||c.dyMm);
  const focus=moved.length===1?moved[0].ref:!changes.length?prior?.focus??null:null;
  const summary={mode:'dxf-revision',unit:doc.unit,unitSource:doc.unitSource,version:doc.version,
    sourceObjects:doc.entities.length,revision,focus,changedFields,changes,wires,unmatched,routing,omitted:sheets.skipped,notes};
  const record={revision,changes,wires:wires.map(({ref,beforeMm,afterMm,deltaMm,rerouted})=>({ref,beforeMm,afterMm,deltaMm,rerouted})),unmatched};
  const state={initial:prior?.initial??doc.text,text:updated.text,unit:doc.unit,focus,layerRoles,history:[...(prior?.history??[]),record]};
  const rows=[['ref','type','layer','block','attributes','old_x','old_y','new_x','new_y','dx_mm','dy_mm','old_text','new_text'],
    ...changes.map(c=>[c.ref,c.type,c.layer,c.block,c.attributes?.join(' | '),...c.from,...c.to,c.dxMm,c.dyMm,c.oldLabel,c.label])];
  const files={'original.dxf':doc.text,'revised.dxf':updated.text,'overview.pdf':sheets.pdf,
    'original.svg':sheets.original,'drawing.svg':sheets.final,'changes.svg':sheets.marked,
    'changes.csv':rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n',
    'report.json':JSON.stringify(summary,null,2)+'\n',
    'NOTES.txt':['YesCAD   /   DXF revision','',...changes.map(describeDXFChange),'',...notes].join('\n')+'\n'};
  if(sheets.rejected)files['conflict.svg']=sheets.rejected;
  if(routing)files['issues.csv']=issuesCSV(routing);
  if(wires.length){
    const lengths=[['ref','layer','outlets','before_mm','after_mm','delta_mm','direct_diagonal'],
      ...wires.map(w=>[w.ref,w.layer,w.outlets.join(' | '),w.beforeMm,w.afterMm,w.deltaMm,w.direct])];
    files['wiring.csv']=lengths.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
  }
  if(revision>1){
    files['initial.dxf']=state.initial;
    files['history.json']=JSON.stringify(state.history,null,2)+'\n';
  }
  return {files,summary,archive:packFiles(files),state,detail:sheets.detail,fit:sheets.fit};
}
