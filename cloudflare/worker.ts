import { events } from './events';
import { httpServerHandler } from 'cloudflare:node';
import { DurableObject } from 'cloudflare:workers';
import { app } from '../server/index';
import { withDatabase, db } from '../server/cloudflare-database';
import { allowedOrigins, session } from '../server/security';
import { scamResponse } from '../server/lab/scam-response';
import type { Scope } from '../server/lab/core';
type Env={DATABASE_URL?:string;HYPERDRIVE?:{connectionString:string};COORDINATOR:DurableObjectNamespace;APP_ORIGIN:string};
app.set('trust proxy',false);
app.listen(3000);
const bridge=httpServerHandler({port:3000});
const unavailable=()=>Response.json({code:'DATABASE_UNAVAILABLE',error:'Persistent PostgreSQL is not configured for this deployment. No payment was processed.'},{status:503,headers:{'Cache-Control':'no-store'}});
const connection=(env:Env)=>env.HYPERDRIVE?.connectionString||env.DATABASE_URL;
export class Coordinator extends DurableObject<Env>{
 async fetch(request:Request){
  const path=new URL(request.url).pathname;
  if(path==='/limit') {
   const result=await this.ctx.storage.transaction(async tx=>{const now=Date.now();let window=await tx.get<{start:number;count:number}>('rate');if(!window||now-window.start>=60000)window={start:now,count:0};window.count++;await tx.put('rate',window);return {allowed:window.count<=180,remaining:Math.max(0,180-window.count),reset:Math.ceil((window.start+60000)/1000)};});return Response.json(result);
  }
  if(path==='/schedule') {const job=await request.json() as {scope:Scope;id:string;dueAt:number};await this.ctx.storage.put('job',job);await this.ctx.storage.setAlarm(job.dueAt);return new Response('Scheduled');}
  if(path==='/publish'){for(const ws of this.ctx.getWebSockets())try{ws.send(JSON.stringify({type:'refresh'}));}catch{}return new Response('Published');}
  if(path==='/connect'&&request.headers.get('Upgrade')==='websocket'){
   const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);pair[1].serializeAttachment({expiresAt:Number(new URL(request.url).searchParams.get('expires'))});await this.ctx.storage.setAlarm(Number(new URL(request.url).searchParams.get('expires')));
   return new Response(null,{status:101,webSocket:pair[0]});
  }
  return new Response('Not found',{status:404});
 }
 webSocketMessage(ws:WebSocket){const info=ws.deserializeAttachment();if(!info||Date.now()>=info.expiresAt)ws.close(1008,'Session expired');}
 async alarm(){
  for(const ws of this.ctx.getWebSockets()){const expires=ws.deserializeAttachment()?.expiresAt;if(!expires||expires<=Date.now())ws.close(1008,'Session expired');else await this.ctx.storage.setAlarm(expires);}
  const job=await this.ctx.storage.get<{scope:Scope;id:string;dueAt:number;attempts?:number}>('job');if(!job)return;
  const url=connection(this.env);if(!url)return;
  try{await withDatabase(url,()=>scamResponse(job.scope,job.id));await this.ctx.storage.delete('job');}
  catch{const attempts=(job.attempts||0)+1;await this.ctx.storage.put('job',{...job,attempts});if(attempts<5)await this.ctx.storage.setAlarm(Date.now()+Math.min(60000,1000*2**attempts));}
 }
}
export default {
 async fetch(request:Request,env:Env,ctx:ExecutionContext){
  const url=new URL(request.url),connectionUrl=connection(env);
  if(url.pathname==='/healthz'){
   if(!connectionUrl)return unavailable();
   try{await withDatabase(connectionUrl,()=>db.$queryRaw`SELECT 1`);return Response.json({status:'ok',mode:'simulation',database:'connected'});}catch{return unavailable();}
  }
  let quota:{allowed:boolean;reset:number;remaining:number}|undefined;
  const decorate=(response:Response)=>{if(!quota||response.status===101)return response;const copy=new Response(response.body,response);copy.headers.set('X-RateLimit-Limit','180');copy.headers.set('X-RateLimit-Remaining',String(quota.remaining));copy.headers.set('X-RateLimit-Reset',String(quota.reset));return copy;};
  if(url.pathname.startsWith('/api/')) {
   quota=await (await env.COORDINATOR.get(env.COORDINATOR.idFromName('rate:'+ (url.pathname.endsWith('/events')?'events:':'api:') +(request.headers.get('CF-Connecting-IP')||'local'))).fetch(new Request('https://internal/limit',{method:'POST'}))).json() as {allowed:boolean;reset:number;remaining:number};
   if(!quota.allowed)return Response.json({code:'RATE_LIMITED',error:'Too many requests. Please wait for the current rate-limit window to reset.'},{status:429,headers:{'Retry-After':String(Math.max(1,quota.reset-Math.floor(Date.now()/1000)))}});
  }
  if(url.pathname==='/api/runtime')return decorate(Response.json({mode:'simulation',financialSimulation:true,label:'SIMULATION · NO REAL FUNDS'}));
  if(!connectionUrl)return unavailable();
  const response=await withDatabase(connectionUrl,async()=>{
   const s=await session({headers:{cookie:request.headers.get('cookie')||''}} as any);
   if(url.pathname==='/api/lab/events'){
    if(!s?.sandboxId)return Response.json({code:'SESSION_REQUIRED',error:'A workspace session is required'},{status:401});
    return events(request,connectionUrl,{userId:s.userId,sandboxId:s.sandboxId},s.expiresAt.getTime(),ctx);
   }
   if(url.pathname==='/ws'){
    if(!s||!request.headers.get('Origin')||!allowedOrigins().has(request.headers.get('Origin')!))return new Response('Unauthorized',{status:403});
    return env.COORDINATOR.get(env.COORDINATOR.idFromName('session:'+s.sandboxId)).fetch(new Request('https://internal/connect?expires='+s.expiresAt.getTime(),request));
   }
   // SSE is finite per request on Workers; EventSource reconnects using the persisted cursor.
   let response=await bridge.fetch!(request as any,env,ctx);
   if(url.pathname==='/api/lab/events')response=new Response(await response.arrayBuffer(),response);
   if(s&&request.method==='POST'){
    ctx.waitUntil(env.COORDINATOR.get(env.COORDINATOR.idFromName('session:'+s.sandboxId)).fetch(new Request('https://internal/publish',{method:'POST'})));
    if(response.ok&&['/api/lab/tracking/start','/api/lab/scam-response'].includes(url.pathname)){
     const result=await response.clone().json() as {environmentId:string;dueAt:number};
     ctx.waitUntil(env.COORDINATOR.get(env.COORDINATOR.idFromName('timer:'+result.environmentId)).fetch(new Request('https://internal/schedule',{method:'POST',body:JSON.stringify({scope:{userId:s.userId,sandboxId:s.sandboxId},id:result.environmentId,dueAt:result.dueAt})})));
    }
   }
   return response;
  });
  return decorate(response);
 }
};
