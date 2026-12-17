import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {deliver} from './engine.mjs';

export function completeProject(brief,source,options){
  return saveDelivery(deliver(brief,source,options));
}
export function saveDelivery({files,archive,summary}){
  // Each request owns a fresh private directory. The model cannot choose a
  // filename or overwrite a user's documents. Only the host sets the root.
  const configured=process.env.YESCAD_OUTPUT_DIR||process.env.NUDGECAD_OUTPUT_DIR;
  const root=resolve(configured||tmpdir());
  const folder=mkdtempSync(join(root,'yescad-'));
  const paths={};
  for(const [name,data] of Object.entries({'YesCAD.zip':archive,...files})){
    const path=join(folder,name);
    writeFileSync(path,data,{flag:'wx',mode:0o600});
    paths[name]=path;
  }
  return {summary,folder,files:paths,temporary:!configured,
    scope:'Concept only. Verify dimensions and routing independently. No material estimate or code review.'};
}
