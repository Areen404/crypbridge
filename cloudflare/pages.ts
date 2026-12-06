interface PagesEnv { ASSETS:Fetcher; API?:Fetcher }
export default {async fetch(request:Request,env:PagesEnv){
 const path=new URL(request.url).pathname;
 if(/^\/(api|mock|merchant)(\/|$)/.test(path)||path==='/ws'){
  if(!env.API)return Response.json({code:'BACKEND_UNAVAILABLE',error:'The CrypBridge backend deployment is awaiting its Cloudflare Worker binding. No payment was processed.'},{status:503,headers:{'Cache-Control':'no-store'}});
  return env.API.fetch(request);
 }
 const response=await env.ASSETS.fetch(request);
 if(response.status===404&&!path.split('/').at(-1)?.includes('.'))return env.ASSETS.fetch(new Request(new URL('/index.html',request.url),request));
 return response;
}};
