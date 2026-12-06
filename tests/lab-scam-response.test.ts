import { beforeAll, afterAll, it, expect } from 'vitest';
import { db } from '../server/config';
import { seedCatalog } from '../server/lab/core';
import { startScamResponse, scamResponse } from '../server/lab/scam-response';
import { controlledMove } from '../server/lab/runner';
beforeAll(seedCatalog); afterAll(()=>db.$disconnect());
it('tracks an actual isolated scam, deposits after ten seconds, deduplicates intake and enforces the simulated hold',async()=>{
 const scope={userId:'scam-response-test',sandboxId:'scam-response-test'};
 const r=await startScamResponse(scope);
 expect(r.status).toBe('TRACKING');
 expect(r.record.wallets.find((w:any)=>w.role==='custodian').usdcAtomic).toBe('0');
 expect(r.record.flows.length).toBeGreaterThan(0);
 await expect(scamResponse({...scope,sandboxId:'another'},r.environmentId)).rejects.toThrow();
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,r.dueAt-Date.now())+100));
 const results=await Promise.all([scamResponse(scope,r.environmentId),scamResponse(scope,r.environmentId)]);
 for(const done of results){expect(done.status).toBe('HOLD_APPROVED');expect(done.record.exchangeCases).toHaveLength(1);expect(done.report.realExchangeAction).toBe(false);}
 expect(await db.labEvent.count({where:{environmentId:r.environmentId,type:'SCAM_CUSTODIAL_DEPOSIT'}})).toBe(1);
 await expect(controlledMove(scope,r.environmentId,'custodian','relay','1')).rejects.toThrow('holds');
},45000);
