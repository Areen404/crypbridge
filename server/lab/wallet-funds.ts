import { Scope, locked, owned, amount, journal, emit } from './core';
import { AppError } from '../errors';
export async function setTestFunds(scope:Scope,environmentId:string,target:string,clientKey:string){
 return locked(environmentId,async tx=>{
  await owned(environmentId,scope,tx);
  const existing=await tx.labEvent.findFirst({where:{environmentId,type:'MANUAL_TEST_FUNDS',relatedId:clientKey}});
  if(existing){if((existing.metadata as any).target!==target)throw new AppError(409,'IDEMPOTENCY_CONFLICT','This adjustment key already used another amount');return existing.metadata;}
  if(!/^(0|[1-9][0-9]{0,18})$/.test(target))throw new AppError(400,'INVALID_AMOUNT','Enter a valid test USDC amount');
  const pending=await tx.labPurchase.findMany({where:{environmentId,state:'PENDING'}});
  const reserved=pending.reduce((n,p)=>n+BigInt(p.amount),0n);
  if(BigInt(target)<reserved)throw new AppError(409,'RESERVED_FUNDS','Balance cannot be lower than funds reserved for pending purchases. Reconcile pending payments first.');
  const previous=await amount(tx,environmentId,'buyer');
  const delta=BigInt(target)-previous;
  if(delta!==0n)await journal(tx,environmentId,'buyer','USDC',delta,'MANUAL_TEST_FUNDS');
  const result={previous:previous.toString(),target,delta:delta.toString(),reserved:reserved.toString(),executionMode:'internal-ledger'};
  await emit(tx,environmentId,'MANUAL_TEST_FUNDS','blue-team-user',result,undefined,clientKey);
  return result;
 });
}

export async function addTestFunds(scope:Scope,environmentId:string,value:string,clientKey:string){
 return locked(environmentId,async tx=>{
  await owned(environmentId,scope,tx);
  if(!/^[1-9][0-9]{0,18}$/.test(value))throw new AppError(400,'INVALID_AMOUNT','Enter a positive test USDC amount');
  const existing=await tx.labEvent.findFirst({where:{environmentId,type:'ADD_TEST_USDC',relatedId:clientKey}});
  if(existing){if((existing.metadata as any).added!==value)throw new AppError(409,'IDEMPOTENCY_CONFLICT','This adjustment key already used another amount');return existing.metadata;}
  const previous=await amount(tx,environmentId,'buyer');
  await journal(tx,environmentId,'buyer','USDC',BigInt(value),'ADD_TEST_USDC');
  const result={previous:previous.toString(),added:value,total:(previous+BigInt(value)).toString(),executionMode:'internal-ledger'};
  await emit(tx,environmentId,'ADD_TEST_USDC','blue-team-user',result,undefined,clientKey);
  return result;
 });
}
