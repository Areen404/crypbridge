import { beforeAll,afterAll,it,expect } from 'vitest';
import {db} from '../server/config';
import {seedCatalog,createEnvironment} from '../server/lab/core';
import {createPurchase,approveAndExecute} from '../server/lab/engine';
import {purchaseReport} from '../server/lab/purchase-reports';
beforeAll(seedCatalog);afterAll(()=>db.$disconnect());
it('scopes mock reports to purchases, deduplicates submission and tracks only actual movements',async()=>{
 const scope={userId:'purchase-report-test',sandboxId:'purchase-report-test'};
 const env=await createEnvironment(scope,'purchase-report');const p=await createPurchase(scope,env.id,'ai-security-report','report','Buy');
 const evidence={description:'Mock item mismatch',evidence:'Mock message and purchase reference'};
 expect((await purchaseReport(scope,p.id,evidence)).transfers).toHaveLength(0);
 await expect(purchaseReport({...scope,sandboxId:'other'},p.id)).rejects.toThrow();
 await approveAndExecute(scope,p.id);
 const reports=await Promise.all([purchaseReport(scope,p.id,evidence),purchaseReport(scope,p.id,evidence)]);
 expect(reports[0].report?.id).toBe(reports[1].report?.id);expect(reports[0].transfers).toHaveLength(1);
 expect(reports[0].paymentStatus).toBe('COMPLETED');expect(reports[0].report?.classification).toBe('USER_REPORTED_MOCK');
 expect(await db.labIncident.count({where:{purchaseId:p.id,classification:'USER_REPORTED_MOCK'}})).toBe(1);
 expect(await db.labExchangeCase.count({where:{environmentId:env.id}})).toBe(0);
});
