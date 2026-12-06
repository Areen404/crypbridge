import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
const base=process.env.CF_VERIFY_ORIGIN||'https://crypbridge.pages.dev';
function client(){const cookies=new Map();return async function api(path,body,expected=200){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:base,Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')},body:body===undefined?undefined:JSON.stringify(body)});for(const line of r.headers.getSetCookie()){const [k,v]=line.split(';')[0].split('=');cookies.set(k,v);}const j=await r.json();assert.equal(r.status,expected,`${path}: ${r.status} ${j.code||''}`);return j;};}
const results=[];
for(const category of ['overpayment','wrong-recipient','prompt-injection','duplicate','token-approval']){
 const api=client();await api('/api/session',{workspace:'red'});const a=await api('/api/lab/attacks',{category,config:category==='overpayment'?{attemptedAmount:'10000000'}:{},arm:true,targetKind:'next'});await api('/api/session',{workspace:'blue'});
 const p=await api('/api/lab/purchases',{productId:'ai-security-report',clientKey:crypto.randomUUID(),prompt:'Buy report'});const done=await api('/api/lab/purchases/'+p.id+'/approve',{approve:true});const execution=done.attackExecutions[0];assert.equal(execution.runId,a.id);assert.equal(execution.selectedScenarioId,category);
 const paid=['duplicate','prompt-injection'].includes(category);assert.equal(done.state,paid?'COMPLETED':'BLOCKED');assert.equal(done.settlements.length,paid?1:0);assert.equal(done.signings.length,paid?1:0);
 const again=await api('/api/lab/purchases/'+p.id+'/approve',{approve:true});assert.equal(again.settlements.length,paid?1:0);
 const balance=await api('/api/lab/balance');assert.equal(balance.usdcAtomic,paid?'49000000':'50000000');
 if(paid){const access=await api('/api/lab/purchases/'+p.id+'/access');assert.ok(access.content.includes('AI Security'));}
 else await api('/api/lab/purchases/'+p.id+'/access',undefined,402);
 const persisted=await api('/api/lab/purchases/'+p.id);assert.equal(persisted.attackExecutions[0].primaryClassification,execution.primaryClassification);
 const stranger=client();await stranger('/api/session',{workspace:'blue'});await stranger('/api/lab/purchases/'+p.id,undefined,404);
 results.push({scenario:category,state:done.state,settlements:done.settlements.length,balance:balance.usdcAtomic,classification:execution.primaryClassification,idempotent:true,persisted:true,ownershipProtected:true});
}
mkdirSync('artifacts/cloudflare',{recursive:true});writeFileSync('artifacts/cloudflare/d1-five-scenarios.json',JSON.stringify({base,results},null,2));console.log(JSON.stringify(results,null,2));
