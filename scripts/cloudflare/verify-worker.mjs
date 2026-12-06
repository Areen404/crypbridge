import WebSocket from 'ws';
const base=process.env.CF_VERIFY_ORIGIN||'http://localhost:8787';let cookie='';
async function api(path,body){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:base,Cookie:cookie},body:body===undefined?undefined:JSON.stringify(body)});if(r.headers.getSetCookie().length)cookie=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');const data=await r.json();if(!r.ok)throw Error(`${path}: HTTP ${r.status} ${data.code}`);return data;}
const session=await api('/api/session',{workspace:'blue'});
const ws=new WebSocket(base.replace(/^http/,'ws')+'/ws',{headers:{Origin:base,Cookie:cookie}});
await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
const message=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('WebSocket refresh timed out')),10000);ws.once('message',data=>{clearTimeout(timer);resolve(JSON.parse(data.toString()));});});
await api('/api/lab/wallet/funds/add',{amountAtomic:'1000000',clientKey:crypto.randomUUID()});
const event=await message;if(event.type!=='refresh')throw Error('Unexpected websocket event');ws.close();
const start=await api('/api/lab/tracking/start',{amountAtomic:'7250000'});
// No tracking polls: the Durable Object alarm must perform settlement without a live browser.
await new Promise(resolve=>setTimeout(resolve,16500));
const recent=await api('/api/lab/environments/'+start.environmentId);
const deposit=recent.events.filter(e=>e.type==='SCAM_CUSTODIAL_DEPOSIT');
if(deposit.length!==1||recent.wallets.find(w=>w.role==='custodian').usdcAtomic!=='7250000')throw Error('Durable alarm did not persist one exact deposit');
console.log(JSON.stringify({runtime:'workerd',session:true,websocketRefresh:true,durableAlarmWithoutPolling:true,oneDeposit:true,mode:'simulation'}));
