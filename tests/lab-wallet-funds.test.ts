import {beforeAll,afterAll,it,expect} from 'vitest';
import request from 'supertest';
import {app} from '../server/index';
import {db} from '../server/config';
import {seedCatalog,createEnvironment,locked,amount} from '../server/lab/core';
import {setTestFunds} from '../server/lab/wallet-funds';
import {createPurchase,createAttack,authorize,processPurchase} from '../server/lab/engine';
beforeAll(seedCatalog);afterAll(()=>db.$disconnect());
it('returns exact wallet activity strings and authorizes persistent manual funds',async()=>{
 const agent=request.agent(app);await agent.post('/api/session').send({workspace:'blue'}).expect(200);
 await request(app).post('/api/lab/wallet/funds').send({targetAtomic:'1',clientKey:'x'}).expect(401);
 await agent.post('/api/lab/wallet/funds').send({targetAtomic:'123456789',clientKey:'set'}).expect(200);
 await agent.post('/api/lab/wallet/funds').send({targetAtomic:'123456789',clientKey:'set'}).expect(200);
 const b=(await agent.get('/api/lab/balance').expect(200)).body;
 expect(b.usdcAtomic).toBe('123456789');expect(b.availableAtomic).toBe('123456789');
 for(const entry of b.activity){expect(typeof entry.delta).toBe('string');expect(()=>BigInt(entry.delta)).not.toThrow();}
 expect(b.activity.filter((e:any)=>e.kind==='MANUAL_TEST_FUNDS')).toHaveLength(1);
 await Promise.all(['add-one','add-two'].map(clientKey=>agent.post('/api/lab/wallet/funds/add').send({amountAtomic:'1000000',clientKey}).expect(200)));
 await agent.post('/api/lab/wallet/funds/add').send({amountAtomic:'1000000',clientKey:'add-one'}).expect(200);
 expect((await agent.get('/api/lab/balance')).body.usdcAtomic).toBe('125456789');
 await agent.post('/api/lab/wallet/funds/add').send({amountAtomic:'0',clientKey:'zero'}).expect(400);
 await request(app).post('/api/lab/wallet/funds/add').send({amountAtomic:'1',clientKey:'anonymous'}).expect(401);

 await agent.post('/api/lab/wallet/funds').send({targetAtomic:'-1',clientKey:'invalid'}).expect(400);
});
it('protects pending reservations and other workspaces',async()=>{
 const scope={userId:'funds-test',sandboxId:'funds-test'};const env=await createEnvironment(scope,'funds','REGRESSION');
 const p=await createPurchase(scope,env.id,'ai-security-report','pending','Buy');
 const attack=await createAttack(scope,env.id,'facilitator-timeout',{},'fixture',undefined,true);
 await authorize(scope,p.id,true);await processPurchase(scope,p.id,'pending',attack.id);
 await expect(setTestFunds(scope,env.id,'0','reserved')).rejects.toThrow('reserved');
 await expect(setTestFunds({...scope,sandboxId:'other'},env.id,'100000000','foreign')).rejects.toThrow();
 await setTestFunds(scope,env.id,'2000000','safe');
 expect(await locked(env.id,tx=>amount(tx,env.id,'buyer'))).toBe(2000000n);
});
