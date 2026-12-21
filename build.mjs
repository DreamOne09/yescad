import {readFileSync as read, writeFileSync as save, mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
execFileSync('cargo',['build','--lib','--offline','--locked','--release','--target','wasm32-unknown-unknown'],{stdio:'inherit'});
for (const dir of ['dist','docs']) mkdirSync(dir,{recursive:true});
const wasm = read('target/wasm32-unknown-unknown/release/yescad.wasm');
save('dist/yescad.wasm',wasm);
const source = file => read(file,'utf8').replaceAll('\r\n','\n');
const demo = JSON.stringify(source('examples/office.plan')).replaceAll('<','\\u003c');
const inline = file => source(file).replace(/^import .*;\n/gm,'').replace(/^export function /gm,'function ');
const core = [
  inline('bridge.js'),inline('tools.js'),inline('pdf.js'),inline('briefs.js'),inline('layout.js'),inline('storage.js'),inline('delivery.js'),
  inline('dxf-reader.js'),inline('wiring.js'),inline('audit.js'),inline('route-dxf.js'),inline('routing.js'),inline('dxf-edit.js'),inline('dxf-view.js'),inline('dxf-package.js'),
  "const draft = makeEngine(Uint8Array.from(atob('"+wasm.toString('base64')+"'),c=>c.charCodeAt(0)));",
  'const {movePoint,schedule,inspectDxf,batch} = makeTools(draft);',
  'const deliver=makeDelivery(draft,schedule,inspectDxf,drawingPDF,batch);',
  'const sample = '+demo+';',
  'const exampleBriefs = '+source('examples/briefs.json').trim().replaceAll('<','\\u003c')+';',
  'exampleBriefs.storage = '+source('examples/custom-briefs.json').trim().replaceAll('<','\\u003c')+';',
  'const dxfExample = '+JSON.stringify(read('examples/retrofit.dxf','utf8')).replaceAll('<','\\u003c')+';',
  'const wireExample = '+JSON.stringify(read('examples/wiring.dxf','utf8')).replaceAll('<','\\u003c')+';',
  'const routeExample = '+JSON.stringify(read('examples/routing.dxf','utf8')).replaceAll('<','\\u003c')+';',
  'const clashExample = '+JSON.stringify(read('examples/conflict.dxf','utf8')).replaceAll('<','\\u003c')+';',
  'const auditExample = '+JSON.stringify(read('examples/audit.dxf','utf8')).replaceAll('<','\\u003c')+';',
  source('app.js'),source('review.js'),source('audit-app.js'),source('dxf-app.js')
].join('\n');
save('docs/index.html',source('web.html')
  .replace('/*LICENSE*/',()=>source('LICENSE').trim())
  .replace('/*STYLES*/',()=>source('app.css'))
  .replace('/*APP*/',()=>core));
