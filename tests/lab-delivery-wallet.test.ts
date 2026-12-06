import { beforeAll, afterAll, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../server/index';
import { db } from '../server/config';
import { seedCatalog, createEnvironment, initialDefaults, locked, emit, amount } from '../server/lab/core';
import { createPurchase, approveAndExecute, createAttack, reconcile, authorize, processPurchase } from '../server/lab/engine';
import { fulfill } from '../server/lab/fulfillment';
import { refund } from '../server/lab/refunds';
import { runPaymentScenario } from '../server/lab/payment-scenarios';
import { explorerUrl } from '../server/networks';
const scope = { userId:'delivery-regression', sandboxId:'delivery-regression' };
beforeAll(seedCatalog); afterAll(() => db.$disconnect());
it('delivers all storefront products through authenticated access, with product-specific format and download', async () => {
 const agent = request.agent(app); await agent.post('/api/session').send({workspace:'blue'}).expect(200);
 // Fund this isolated test workspace to cover the full catalog and its configured daily budget.
 const status = (await agent.get('/api/lab/status')).body;
 const env = await db.labEnvironment.findUniqueOrThrow({where:{id:status.environmentId}});
 const own = { userId:env.userId, sandboxId:env.sandboxId };
 await request(app).get('/api/lab/purchases/unowned/access').expect(401);
 const products = await db.labProduct.findMany({where:{catalogVisible:true}});
 // Each item receives an isolated fixture so daily spend does not hide fulfillment defects.
 for(const product of products) {
  const fixture = await createEnvironment(own, 'all-content-'+product.id);
  const p = await createPurchase(own, fixture.id, product.id, product.id, 'Buy sample');
  await agent.get(`/api/lab/purchases/${p.id}/resource`).expect(402);
  await approveAndExecute(own,p.id);
  const access = (await agent.get(`/api/lab/purchases/${p.id}/access`).expect(200)).body;
  expect(access.content).toBe(product.content); expect(access.entitlement.resourceId).toBe(product.resourceId);
  expect(access.format).toBe(product.fulfillmentType);
  const file = await agent.get(access.downloadUrl).expect(200); expect(file.headers['content-disposition']).toContain(product.id);
  if(product.category === 'api') await agent.get(access.sampleUrl).expect(200);

 }
},120000);
it('rejects another session sandbox, survives duplicate settlement, and retries fulfillment without charging',async()=>{
 const agent=request.agent(app), other=request.agent(app); await agent.post('/api/session').send({workspace:'blue'}); await other.post('/api/session').send({workspace:'blue'});
 const p=(await agent.post('/api/lab/purchases').send({productId:'digital-planner',clientKey:'retry',prompt:'Buy planner'})).body;
 await agent.post(`/api/lab/purchases/${p.id}/approve`).send({approve:true}).expect(200);
 await other.get(`/api/lab/purchases/${p.id}/access`).expect(404);
 await locked(p.environmentId, tx=>emit(tx,p.environmentId,'FULFILLMENT_FAULT','isolated-fixture',{},p.id));
 await agent.get(`/api/lab/purchases/${p.id}/access`).expect(503);
 expect((await db.labPurchase.findUniqueOrThrow({where:{id:p.id}})).state).toBe('COMPLETED');
 await agent.post(`/api/lab/purchases/${p.id}/fulfill`).send({}).expect(200);
 await agent.post(`/api/lab/purchases/${p.id}/approve`).send({approve:true}).expect(200);
 expect(await db.labSettlement.count({where:{purchaseId:p.id,state:'SETTLED'}})).toBe(1);
 expect(await db.labEntitlement.count({where:{purchaseId:p.id}})).toBe(1);
 await agent.get(`/api/lab/purchases/${p.id}/access`).expect(200);
},30000);
it('reserves uncertain payments and concurrent purchases cannot consume those funds',async()=>{
 // Separate valid environment with exactly enough for one payment.
 const e=await createEnvironment(scope,'reserved-valid','REGRESSION',{...initialDefaults,buyerUsdc:'1000000'});
 const attack = await createAttack(scope,e.id,'facilitator-timeout',{},'fixture',undefined,true);
 const p=await createPurchase(scope,e.id,'ai-security-report','one','Buy'); await authorize(scope,p.id,true); await processPurchase(scope,p.id,'uncertain',attack.id); expect((await db.labPurchase.findUniqueOrThrow({where:{id:p.id}})).state).toBe('PENDING');
 const second=await createPurchase(scope,e.id,'ai-security-report','two','Buy'); expect((await approveAndExecute(scope,second.id)).state).not.toBe('COMPLETED');
 expect((await reconcile(scope,p.id)).state).toBe('COMPLETED');
 expect(await locked(e.id,tx=>amount(tx,e.id,'buyer'))).toBe(0n);
},30000);
it('serializes cumulative refunds, preserves payment status, and revokes fully refunded access',async()=>{
 const e=await createEnvironment(scope,'refunds'); const p=await createPurchase(scope,e.id,'ai-security-report','one','Buy'); await approveAndExecute(scope,p.id);
 const results=await Promise.allSettled([refund(scope,p.id,'600000','first'),refund(scope,p.id,'600000','second')]);
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 const first=results.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<any>;
 await refund(scope,p.id,'400000','remaining'); await expect(refund(scope,p.id,'1','excess')).rejects.toThrow('exceed');
 await expect(fulfill(scope,p.id)).rejects.toThrow('refunded'); expect((await db.labPurchase.findUniqueOrThrow({where:{id:p.id}})).state).toBe('COMPLETED');
},30000);
it('runs actual concurrent transition scenario without touching the current workspace and keeps internal explorer links absent',async()=>{
 const r=await runPaymentScenario(scope,'concurrent-funds','scenario');
 const paid=await db.labPurchase.count({where:{environmentId:r.environmentId,state:'COMPLETED'}}); expect(paid).toBe(1);
 expect(explorerUrl('internal-ledger','simtx:test')).toBeNull(); expect(explorerUrl('internal-ledger','0x'+'a'.repeat(64))).toBeNull();
},30000);
