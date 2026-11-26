// Install only benchmark runtime dependencies; do not run lifecycle scripts.
import { mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const destination = process.env.MANIFOLD_REVIEW_DEPS || '/private/tmp/manifold-review-deps';
await mkdir(destination,{recursive:true});
for(const name of ['package.json','package-lock.json']) await copyFile(fileURLToPath(new URL(`./dependencies/${name}`,import.meta.url)),`${destination}/${name}`);
const result=spawnSync('npm',['ci','--ignore-scripts','--no-audit','--no-fund','--prefix',destination],{stdio:'inherit'});
process.exitCode=result.status??1;
