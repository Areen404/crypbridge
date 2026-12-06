import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
await build({entryPoints:['cloudflare/pages.ts'],outfile:'dist/_worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022'});
writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/*','/mock/*','/merchant/*','/ws'],exclude:[]}));
writeFileSync('dist/_headers','/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n');
