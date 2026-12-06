import {db,withDatabase} from '../server/cloudflare-database';
import {environment,Scope} from '../server/lab/core';
import {notification,notificationTypes} from '../server/lab/routes';
export async function events(request:Request,url:string,scope:Scope,expiresAt:number,ctx:ExecutionContext){
 const env=await environment(scope);const last=request.headers.get('Last-Event-ID')||new URL(request.url).searchParams.get('after')||'';
 let cursor=last.startsWith(env.id+'/')?Number(last.split('/')[1])||0:0,stopped=false;
 const encoder=new TextEncoder();
 const body=new ReadableStream<Uint8Array>({start(controller){
  ctx.waitUntil((async()=>{
   controller.enqueue(encoder.encode('retry: 1000\n\n'));
   const started=Date.now();
   while(!stopped&&Date.now()<expiresAt&&Date.now()-started<300000){
    const result=await withDatabase(url,async()=>{
     const workspace=await db.labWorkspace.findUnique({where:{userId_sandboxId:scope}});
     if(workspace?.environmentId!==env.id)return null;
     return db.labEvent.findMany({where:{environmentId:env.id,sequence:{gt:cursor}},orderBy:{sequence:'asc'},take:250});
    });
    if(stopped)break;
    if(!result){controller.enqueue(encoder.encode('event: reset\ndata: {"simulation":true}\n\n'));break;}
    for(const event of result){cursor=event.sequence;if(notificationTypes.includes(event.type))controller.enqueue(encoder.encode(`id: ${env.id}/${event.sequence}\ndata: ${JSON.stringify(notification(event))}\n\n`));}
    controller.enqueue(encoder.encode(': persisted event heartbeat\n\n'));
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   if(!stopped)controller.close();
  })().catch(()=>{if(!stopped)controller.close();}));
 },cancel(){stopped=true;}});
 return new Response(body,{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-store','X-Accel-Buffering':'no'}});
}
