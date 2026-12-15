import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {deliver} from './engine.mjs';

export function completeProject(brief,source,options){
  const {files,archive,summary}=deliver(brief,source,options);
  // Each request owns a fresh private directory. The model cannot choose a
  // filename or overwrite a user's documents. Only the host sets the root.
  const root=resolve(process.env.NUDGECAD_OUTPUT_DIR||tmpdir());
  const folder=mkdtempSync(join(root,'nudgecad-'));
  const paths={};
  for(const [name,data] of Object.entries({'NudgeCAD.zip':archive,...files})){
    const path=join(folder,name);
    writeFileSync(path,data,{flag:'wx',mode:0o600});
    paths[name]=path;
  }
  return {summary,folder,files:paths,temporary:!process.env.NUDGECAD_OUTPUT_DIR,
    scope:'Concept only. Verify dimensions and routing independently. No material estimate or code review.'};
}
