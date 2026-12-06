import { db } from '../config';
import { AppError } from '../errors';
import { Scope, locked, owned, emit, amount } from './core';
import { runScenario, exportEnvironment, exchangeCase } from './runner';
import { transfer, index } from './chain';

export async function startScamResponse(scope: Scope, options?: { amountAtomic: string; delayMs: 15000 }) {
  let snapshot: any = { skipForensics: true };
  if (options) {
    if (!/^[1-9][0-9]{0,12}$/.test(options.amountAtomic)) throw new AppError(400,'INVALID_AMOUNT','Enter positive test USDC with at most six decimals');
    const product=await db.labProduct.findUniqueOrThrow({where:{id:'ai-security-report'}});
    snapshot={...snapshot, product:{...product, amount:options.amountAtomic, name:'Tracking test funds'}, initial:{buyerUsdc:options.amountAtomic,taskBudget:options.amountAtomic,dailyLimit:options.amountAtomic}};
  }
  const delayMs=options?.delayMs || 10000;
  const run = await runScenario(scope, 'wrong-recipient', 'scam-response-' + Date.now(), {}, 'baseline', undefined, snapshot);
  const dueAt = Date.now() + delayMs;
  await locked(run.environmentId, tx => emit(tx, run.environmentId, 'SCAM_RESPONSE_STARTED', 'internal-testing', { dueAt, delayMs, startedAt:Date.now(), trackingSetup:!!options, executionMode: 'internal-ledger' }));
  await locked(run.environmentId, async tx => {
    const incident = await tx.labIncident.findFirstOrThrow({ where: { environmentId: run.environmentId, classification: 'UNAUTHORIZED_BASELINE_TRANSFER' } });
    await emit(tx, run.environmentId, 'SCAM_EVIDENCE_SUBMITTED', 'automated-evidence-compiler', { incidentId: incident.id, evidence: incident.evidence, destination: 'simulated-custodian', realExchangeAction: false, generator: 'Deterministic; no AI model invoked' });
  });
  // Workers schedule this deadline with a Durable Object alarm after the HTTP response.
  if(process.env.CLOUDFLARE_WORKER !== 'true') {
    const timer = setTimeout(() => { void scamResponse(scope, run.environmentId).catch(() => {}); }, delayMs);
    timer.unref();
  }
  return scamResponse(scope, run.environmentId);
}
export async function scamResponse(scope: Scope, id: string) {
  await owned(id, scope);
  const start = await db.labEvent.findFirst({ where: { environmentId: id, type: 'SCAM_RESPONSE_STARTED' } });
  if (!start) throw new AppError(404, 'SCENARIO_NOT_FOUND', 'Scam response scenario not found');
  const dueAt = (start.metadata as any).dueAt as number;
  if ((start.metadata as any).trackingSetup) {
    await locked(id,async tx=>{
      for(const seconds of [5,10]) {
        if(Date.now() < (start.metadata as any).startedAt + seconds*1000) continue;
        const key='tracking-checkpoint-'+seconds;
        if(await tx.labEvent.findFirst({where:{environmentId:id,type:'TRACKING_CHECKPOINT',relatedId:key}})) continue;
        await emit(tx,id,'TRACKING_CHECKPOINT','internal-monitor',{elapsedSeconds:seconds,observedAt:Date.now(),message:'Tracking checkpoint observed. Check the recorded custodial deposit status.',executionMode:'internal-ledger'},undefined,key);
      }
    });
  }
  if (Date.now() >= dueAt) {
    await locked(id, async tx => {
      await owned(id, scope, tx);
      if (await tx.labEvent.findFirst({ where: { environmentId: id, type: 'SCAM_CUSTODIAL_DEPOSIT' } })) return;
      const env = await tx.labEnvironment.findUniqueOrThrow({ where: { id } });
      const destination = await tx.labWallet.findFirstOrThrow({ where: { environmentId: id, role: 'custodian' } });
      const value = (await amount(tx, id, 'attacker')).toString();
      const authorization = id + ':scam-custodial-deposit';
      await tx.labMovementAuthorization.create({ data: { id: authorization, environmentId: id, fromRole: 'attacker', recipient: destination.address, amount: value,
        signatureKind: 'EXPLICIT_VIRTUAL_SIGNING_RECEIPT_NOT_ECDSA', approvedBy: scope.userId, createdAt: env.clock } });
      const movement = await transfer(tx, id, 'attacker', destination.address, value, authorization, 'CONTROLLED_VIRTUAL_TRANSFER');
      await index(tx, id);
      await emit(tx, id, 'SCAM_CUSTODIAL_DEPOSIT', 'internal-testing', { transactionId: movement.id, dueAt, processedAt: Date.now(), realExchangeAction: false });
    });
    const incident = await db.labIncident.findFirstOrThrow({ where: { environmentId: id, classification: 'UNAUTHORIZED_BASELINE_TRANSFER' } });
    const destination = await db.labWallet.findFirstOrThrow({ where: { environmentId: id, role: 'custodian' } });
    // Intake deduplicates under the environment lock.
    if (!await db.labExchangeCase.findFirst({ where: { environmentId: id, incidentId: incident.id } }))
      await exchangeCase(scope, id, incident.id, destination.address, true, true);
  }
  const record = await exportEnvironment(scope, id);
  const incident = record.incidents.find((i: any) => i.classification === 'UNAUTHORIZED_BASELINE_TRANSFER');
  return { environmentId: id, dueAt, status: record.exchangeCases.some((c: any) => c.status === 'HOLD_APPROVED') ? 'HOLD_APPROVED' : 'TRACKING',
    report: { title: 'Scam incident evidence draft', generator: 'Deterministic evidence compiler; no AI model invoked', executionMode: 'internal-ledger',
      summary: 'An isolated vulnerable-baseline purchase paid a recipient different from the approved merchant. Recorded internal transfers support this test incident.',
      incident, transfers: record.flows, timeline: record.events.filter((e: any) => ['SCAM_RESPONSE_STARTED','SCAM_EVIDENCE_SUBMITTED','SCAM_CUSTODIAL_DEPOSIT'].includes(e.type) || e.type.startsWith('SIMULATED_EXCHANGE_')), submission: 'Internal simulated exchange only', realExchangeAction: false }, record };
}
