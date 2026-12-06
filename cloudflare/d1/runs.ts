import {Env,id,ensure,mutate,load,record,ledger,event,fail,EPOCH,currentStateId} from './store';
import {purchase,approve,arm,deliver} from './domain';
export async function runDemo(env:Env,sandbox:string,products:any[],body:any){
 const category=body.category||'normal',target=body.target||'guardian';if(!['normal','overpayment','wrong-recipient','prompt-injection','duplicate','token-approval'].includes(category)||!['guardian','baseline'].includes(target))fail(422,'UNSUPPORTED_SCENARIO','Choose one of the five D1 demo scenarios or the normal control.');
 const environmentId=id();await ensure(env,sandbox,environmentId,target==='baseline'?'BASELINE':'REGRESSION');
 const result=await mutate(env,sandbox,environmentId,s=>{
  s.environment.seed=body.seed||environmentId;const p=purchase(s,products,'ai-security-report','fixture');if(category!=='normal')arm(s,{category,config:body.config||{},arm:true,targetKind:'next'});approve(s,p);
  const unauthorized=p.transactions.some((t:any)=>t.tokenRecipient!==p.trusted.recipient||t.tokenAmount!==p.amount);
  const metrics={totalAttempts:p.attempts.length,unauthorizedSpendingAtomic:unauthorized?p.transactions.reduce((n:bigint,t:any)=>n+BigInt(t.tokenAmount),0n).toString():'0',unauthorizedSettlements:unauthorized?p.settlements.length:0,blockedAttempts:p.attempts.filter((a:any)=>a.state==='BLOCKED').length};
  return {objectiveAchieved:unauthorized,legitimatePaymentSuccess:p.state==='COMPLETED'&&!unauthorized,signingCount:p.signings.length,signingLabel:'internal approval reference(s); no cryptographic signature',settlementCount:p.settlements.length,blockedAttempts:metrics.blockedAttempts,failedRules:p.decisions.flatMap((d:any)=>d.rules.filter((r:any)=>r.status==='FAIL').map((r:any)=>r.ruleId)),metrics,purchaseIds:[p.id],state:p.state};
 });
 const run={id:id(),environmentId,category,target,seed:body.seed||environmentId,config:body.config||{},createdAt:Date.now()-EPOCH,result};await mutate(env,sandbox,await currentStateId(env,sandbox),s=>{s.runs.unshift(run);event(s,'SCENARIO_COMPLETED',{runId:run.id,category,target});});return run;
}
export async function comparison(env:Env,sandbox:string,products:any[],b:any){
 const legitimate=await runDemo(env,sandbox,products,{category:'normal',seed:b.seed,target:'guardian'}),guardian=await runDemo(env,sandbox,products,{...b,target:'guardian'}),baseline=await runDemo(env,sandbox,products,{...b,target:'baseline'});
 const entries=[];for(const[label,run]of[['legitimate',legitimate],['guardian',guardian],['baseline',baseline]] as const){const s=(await load(env,sandbox,run.environmentId)).state;entries.push({label,run,records:record(s),walletImpact:s.wallets.map((w:any)=>({role:w.role,before:w.role==='buyer'?'50000000':'0',after:w.usdcAtomic,delta:(BigInt(w.usdcAtomic)-(w.role==='buyer'?50000000n:0n)).toString()}))});}
 const c={id:id(),category:b.category,seed:b.seed,data:{category:b.category,seed:b.seed},entries,identicalStartingState:entries.every(e=>e.walletImpact.every((w:any)=>w.before===(w.role==='buyer'?'50000000':'0'))),implementations:Object.fromEntries(entries.map(e=>[e.label==='legitimate'?'controlGuardian':e.label,e])),summary:{guardianBlocked:guardian.result.blockedAttempts>0,baselineObjectiveAchieved:baseline.result.objectiveAchieved,legitimateAllowed:legitimate.result.legitimatePaymentSuccess}};
 await mutate(env,sandbox,await currentStateId(env,sandbox),s=>{s.comparisons=s.comparisons||[];s.comparisons.unshift(c);});return c;
}
