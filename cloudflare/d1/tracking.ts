import {Env,id,ensure,mutate,load,ledger,event,fail,EPOCH,record,atomic} from './store';
import {purchase,arm,approve} from './domain';
export async function startTracking(env:Env,sandbox:string,products:any[],value:string,delayMs:number){
 atomic(value);const stateId=id();await ensure(env,sandbox,stateId,'BASELINE');
 const dueAt=Date.now()+delayMs;
 await mutate(env,sandbox,stateId,s=>{
  ledger(s,'buyer',BigInt(value)-50000000n,'ISOLATED_TEST_ALLOCATION','allocation:'+stateId);
  const product={...products.find(p=>p.id==='ai-security-report'),amount:value,name:'Tracking test funds'};
  const p=purchase(s,[product],product.id,'tracking-purchase');arm(s,{category:'wrong-recipient',config:{},arm:true});approve(s,p);
  s.tracking={dueAt,startedAt:Date.now(),status:'TRACKING'};event(s,'SCAM_RESPONSE_STARTED',{dueAt,delayMs,executionMode:'internal-ledger'});event(s,'SCAM_EVIDENCE_SUBMITTED',{mock:true,realExchangeAction:false,purchaseId:p.id,generator:'Deterministic recorded evidence; no AI model invoked'});
 });
 const target=env.COORDINATOR.get(env.COORDINATOR.idFromName('d1-timer:'+stateId));await target.fetch(new Request('https://internal/schedule',{method:'POST',body:JSON.stringify({sandbox,stateId,dueAt})}));
 return trackingStatus(env,sandbox,stateId);
}
export async function finishTracking(env:Env,sandbox:string,stateId:string){return mutate(env,sandbox,stateId,s=>{
 if(!s.tracking)fail(404,'TRACKING_NOT_FOUND','Tracking scenario not found');if(s.tracking.status==='HOLD_APPROVED'||Date.now()<s.tracking.dueAt)return;
 const from=s.wallets.find((w:any)=>w.role==='attacker'),to=s.wallets.find((w:any)=>w.role==='custodian'),value=from.usdcAtomic;
 const tx={id:id(),reference:'ledger:'+id(),status:'SUCCESS',tokenSender:from.address,tokenRecipient:to.address,tokenAmount:value,timestamp:Date.now()-EPOCH,executionMode:'internal-ledger',operation:'CONTROLLED_CUSTODIAL_DEPOSIT',purchaseId:s.purchases[0]?.id};
 ledger(s,'attacker',-BigInt(value),'CONTROLLED_TRANSFER',tx.reference,tx.id);ledger(s,'custodian',BigInt(value),'CONTROLLED_TRANSFER',tx.reference,tx.id);s.movements=[...(s.movements||[]),tx];s.flows.push({id:id(),transactionId:tx.id,sender:from.address,recipient:to.address,amount:value,timestamp:tx.timestamp,evidence:{reference:tx.reference,executionMode:'internal-ledger'}});
 event(s,'SCAM_CUSTODIAL_DEPOSIT',{transactionId:tx.id,amount:value,processedAt:Date.now(),dueAt:s.tracking.dueAt,realExchangeAction:false});
 const incident=s.incidents[0];s.exchangeCases.push({id:id(),environmentId:stateId,incidentId:incident.id,destination:to.address,status:'HOLD_APPROVED',request:{mock:true,evidence:incident.evidence,transfers:s.flows},response:{simulation:true,realExchangeAction:false,explanation:'Controlled baseline incident and recorded deposit satisfy the internal test policy.'}});s.tracking.status='HOLD_APPROVED';event(s,'SIMULATED_EXCHANGE_HOLD_APPROVED',{simulation:true,realExchangeAction:false});
 });}
export async function trackingStatus(env:Env,sandbox:string,stateId:string){
 let s=(await load(env,sandbox,stateId)).state;if(!s.tracking)fail(404,'TRACKING_NOT_FOUND','Tracking scenario not found');
 if(s.tracking.status!=='HOLD_APPROVED'){
  if(Date.now()>=s.tracking.dueAt)await finishTracking(env,sandbox,stateId);
  else await mutate(env,sandbox,stateId,s=>{for(const sec of [5,10])if(Date.now()-s.tracking.startedAt>=sec*1000&&!s.events.some((e:any)=>e.type==='TRACKING_CHECKPOINT'&&e.metadata.elapsedSeconds===sec))event(s,'TRACKING_CHECKPOINT',{elapsedSeconds:sec,observedAt:Date.now(),message:'Monitoring recorded test funds'});});
  s=(await load(env,sandbox,stateId)).state;
 }
 return {environmentId:stateId,dueAt:s.tracking.dueAt,status:s.tracking.status,report:{title:'Mock scam evidence report',generator:'Deterministic evidence compiler; no AI model invoked',executionMode:'internal-ledger',incident:s.incidents[0],transfers:s.flows,timeline:s.events,realExchangeAction:false},record:record(s)};
}
