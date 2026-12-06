import { db } from '../config';
import { AppError } from '../errors';
import { Scope, locked, owned, emit, json } from './core';
export async function purchaseReport(scope: Scope, id: string, submission?: { description: string; evidence: string }) {
 const p = await db.labPurchase.findFirst({where:{id,userId:scope.userId}});
 if(!p) throw new AppError(404,'PURCHASE_NOT_FOUND','Purchase not found in this workspace');
 return locked(p.environmentId,async tx=>{
  const env=await owned(p.environmentId,scope,tx);
  const reportId=id+':mock-report';
  let report=await tx.labIncident.findUnique({where:{id:reportId}});
  if(submission && !report){
   report=await tx.labIncident.create({data:{id:reportId,environmentId:p.environmentId,purchaseId:id,classification:'USER_REPORTED_MOCK',status:'REVIEW_REQUIRED',createdAt:env.clock,
    evidence:json({mock:true,verified:false,description:submission.description,evidence:submission.evidence,submittedBy:scope.userId,submittedAt:new Date().toISOString(),executionMode:'internal-ledger',realExchangeAction:false})}});
   await emit(tx,p.environmentId,'PURCHASE_REPORTED','blue-team-user',{reportId,purchaseId:id,mock:true,verified:false},id);
  }
  const transactions=await tx.labTransaction.findMany({where:{environmentId:p.environmentId,purchaseId:id}});
  const transfers=await tx.labFlowEdge.findMany({where:{environmentId:p.environmentId,transactionId:{in:transactions.filter(t=>t.status==='SUCCESS').map(t=>t.id)}}});
  return {report,purchaseId:id,environmentId:p.environmentId,paymentStatus:p.state,executionMode:'internal-ledger',transfers,
   trackingUrl:'/platform/blockchain-tracing?environmentId='+encodeURIComponent(p.environmentId)+'&purchaseId='+encodeURIComponent(id),
   summary:transfers.length?'Recorded internal transfers available for review. Mock allegations remain unverified.':'No confirmed movement recorded for this purchase. Mock allegations remain unverified.'};
 });
}
