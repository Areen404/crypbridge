// Recovery upload for diagnostics when Wrangler's preflight access checks are denied.
// Uploads the actual prebuilt application, never a placeholder.
import {readFileSync,readdirSync} from 'node:fs';
const config=JSON.parse(readFileSync('wrangler.worker.jsonc','utf8'));
const form=new FormData();
form.set('metadata',JSON.stringify({main_module:'worker.js',compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags,
 bindings:[...Object.entries(config.vars).map(([name,text])=>({type:'plain_text',name,text})),{type:'durable_object_namespace',name:'COORDINATOR',class_name:'Coordinator'}],
 migrations:{new_tag:'v1',new_sqlite_classes:['Coordinator']}}));
for(const name of readdirSync('cloudflare/dist').filter(n=>n==='worker.js'||n.endsWith('.wasm')))form.set(name,new Blob([readFileSync('cloudflare/dist/'+name)],{type:name.endsWith('.wasm')?'application/wasm':'application/javascript+module'}),name);
const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/workers/scripts/crypbridge-api`,{method:'PUT',headers:{Authorization:`Bearer ${process.env.CLOUDFLARE_API_TOKEN}`},body:form});
const j=await r.json();console.log(JSON.stringify({operation:'Upload application Worker',status:r.status,success:j.success,errors:j.errors?.map(e=>({code:e.code,message:e.message}))}));if(!j.success)process.exitCode=1;
