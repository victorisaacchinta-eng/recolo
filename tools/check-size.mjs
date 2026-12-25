/** Every published version stays on Vercel for a while, so it has to be small. */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const sizeOf = (path) =>
  statSync(path).isDirectory() ? readdirSync(path).reduce((sum, name) => sum + sizeOf(join(path, name)), 0) : statSync(path).size;

const size = sizeOf('dist') / 1024 / 1024;
console.log(`The built page has ${size.toFixed(2)} MB. The aim is below 5, the limit is 10.`);
if (size > 10) process.exit(1);
