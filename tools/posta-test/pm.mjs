import { createRequire } from 'node:module'; const r = createRequire('/tmp/posta/');
export default (await import(r.resolve('postal-mime'))).default;
