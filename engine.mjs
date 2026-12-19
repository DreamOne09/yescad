import {readFileSync} from 'node:fs';
import {makeEngine} from './bridge.js';
import {makeTools} from './tools.js';
import {makeDelivery} from './delivery.js';
import {drawingPDF} from './pdf.js';

const read = file => readFileSync(new URL(file,import.meta.url));
export const sample = read('examples/office.plan').toString('utf8');
export const draft = makeEngine(read('dist/yescad.wasm'));
export const {movePoint, schedule, inspectDxf, batch} = makeTools(draft);
export const deliver=makeDelivery(draft,schedule,inspectDxf,drawingPDF,batch);
export {readDXF,decodeDXF,dxfInventory} from './dxf-reader.js';
export {reviseDXF} from './dxf-package.js';
export {inspectRouting} from './routing.js';
