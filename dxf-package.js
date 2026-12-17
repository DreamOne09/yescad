import {editDXF} from './dxf-edit.js';
import {dxfSheets} from './dxf-view.js';
import {packFiles} from './delivery.js';

export function describeDXFChange(c){
  const target=c.block?c.block+' '+c.attributes.join(' '):c.type;
  const description=[target.trim()+' on '+c.layer];
  if(c.dxMm||c.dyMm)description.push('XY shift '+c.dxMm+', '+c.dyMm+' mm');
  if(c.label!==undefined)description.push(c.oldLabel+' → '+c.label);
  return description.join('  ·  ');
}
export function reviseDXF(draft,doc,brief,edits){
  const {updated,changes,changedFields}=editDXF(draft,doc,brief,edits);
  const sheets=dxfSheets(doc,updated,changes);
  const omitted=Object.entries(sheets.skipped).map(([key,count])=>key+' ('+count+')').join(', ')||'none';
  const notes=[
    'The original is included byte for byte. Only the listed model-space fields changed.',
    'Units: '+(doc.unit||'unknown')+' ('+doc.unitSource+'). Coordinates below use drawing units. Offsets use mm.',
    'Plot omissions: '+omitted+'. Omitted geometry stays in the DXF.',
    'The PDF and SVG are simplified XY reviews. Text placement, fonts, line types and plot styles can differ.',
    'No automatic updates to separate wiring, attached dimensions, layouts or schedules. No engineering or collision checks.',
    'Review the revised DXF in the originating CAD application before use. Not for construction.'
  ];
  const summary={mode:'dxf-revision',unit:doc.unit,unitSource:doc.unitSource,version:doc.version,
    sourceObjects:doc.entities.length,changedFields,changes,omitted:sheets.skipped,notes};
  const csvCell=v=>{
    if(typeof v==='number')return String(v);
    const s=String(v??'');
    return '"'+(/^\s*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
  };
  const rows=[['ref','type','layer','block','attributes','old_x','old_y','new_x','new_y','dx_mm','dy_mm','old_text','new_text'],
    ...changes.map(c=>[c.ref,c.type,c.layer,c.block,c.attributes?.join(' | '),...c.from,...c.to,c.dxMm,c.dyMm,c.oldLabel,c.label])];
  const files={'original.dxf':doc.text,'revised.dxf':updated.text,'overview.pdf':sheets.pdf,
    'original.svg':sheets.original,'drawing.svg':sheets.final,'changes.svg':sheets.marked,
    'changes.csv':rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n',
    'report.json':JSON.stringify(summary,null,2)+'\n',
    'NOTES.txt':['YesCAD   /   DXF revision','',...changes.map(describeDXFChange),'',...notes].join('\n')+'\n'};
  return {files,summary,archive:packFiles(files)};
}
