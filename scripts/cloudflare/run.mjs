import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const secrets=['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','DATABASE_URL','CLOUDFLARE_DATABASE_URL'].map(k=>process.env[k]).filter(Boolean);
const redact=s=>secrets.reduce((out,key)=>out.split(key).join('[REDACTED]'),s);
const command=process.argv[2];
async function run(args,input){return new Promise((resolve,reject)=>{const child=spawn('npx',['-y','node@22','node_modules/wrangler/bin/wrangler.js',...args],{env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'},stdio:['pipe','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',d=>{output+=d.toString();});if(input)child.stdin.write(input);child.stdin.end();child.on('close',code=>{process.stdout.write(redact(output));code===0?resolve(output):reject(Error('Cloudflare command failed; see redacted diagnostics above.'));});});}
if(!process.env.CLOUDFLARE_API_TOKEN||!process.env.CLOUDFLARE_ACCOUNT_ID)throw Error('Cloudflare deployment environment variables are required');
if(command==='build-worker'){
 await run(['deploy','--config','wrangler.worker.jsonc','--dry-run']);
}else if(command==='worker'){
 await run(['deploy','--config','wrangler.worker.jsonc']);
 if(JSON.parse(readFileSync('wrangler.worker.jsonc','utf8')).vars?.DEMO_STORAGE !== 'd1' && process.env.CLOUDFLARE_DATABASE_URL)await run(['secret','bulk','--config','wrangler.worker.jsonc'],JSON.stringify({DATABASE_URL:process.env.CLOUDFLARE_DATABASE_URL}));
}else if(command==='d1-migrate'){
 await run(['d1','migrations','apply','crypbridge-demo','--remote','--config','wrangler.worker.jsonc']);
}else if(command==='d1-seed'){
 await run(['d1','execute','crypbridge-demo','--remote','--config','wrangler.worker.jsonc','--file','generated/d1-seed.sql']);
}else if(command==='pages'){
 const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'));
 // Only bind a Worker which exists. Missing backend remains an explicit HTTP 503.
 const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/workers/scripts`,{headers:{Authorization:`Bearer ${process.env.CLOUDFLARE_API_TOKEN}`}});
 const data=await response.json();
 if(data.success&&data.result.some(w=>w.id==='crypbridge-api'))cfg.services=[{binding:'API',service:'crypbridge-api'}];
 writeFileSync('wrangler.jsonc',JSON.stringify(cfg,null,2)+'\n');
 await run(['pages','deploy','dist','--project-name',cfg.name,'--branch','main','--commit-dirty=true']);
}else throw Error('Expected worker or pages');
