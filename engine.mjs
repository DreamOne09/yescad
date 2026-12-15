import {readFileSync} from 'node:fs';
import {makeEngine} from './bridge.js';
import {makeTools} from './tools.js';

const read = file => readFileSync(new URL(file,import.meta.url));
export const sample = read('examples/office.plan').toString('utf8');
export const draft = makeEngine(read('dist/nudgecad.wasm'));
export const {movePoint, schedule, inspectDxf, batch} = makeTools(draft);
