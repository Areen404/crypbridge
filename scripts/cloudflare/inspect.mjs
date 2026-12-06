const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
if(!token||!account)throw Error('Cloudflare environment variables missing');
for(const [label,path] of [['token','/user/tokens/verify'],['pages',`/accounts/${account}/pages/projects`],['workers',`/accounts/${account}/workers/scripts`],['subdomain',`/accounts/${account}/workers/subdomain`],['hyperdrive',`/accounts/${account}/hyperdrive/configs`]]){
 const r=await fetch('https://api.cloudflare.com/client/v4'+path,{headers:{Authorization:`Bearer ${token}`}});const data=await r.json();
 console.log(JSON.stringify({label,status:r.status,success:data.success,errors:data.errors?.map(e=>({code:e.code,message:e.message})),result:label==='token'?{status:data.result?.status}:label==='subdomain'?{subdomain:data.result?.subdomain}:Array.isArray(data.result)?data.result.map(x=>({name:x.name||x.id,...(label==='hyperdrive'?{id:x.id,originHost:x.origin?.host}:{}),...(label==='pages'?{subdomain:x.subdomain}:{} )})):undefined}));
}
