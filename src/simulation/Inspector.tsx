import React from 'react';
import { virtualTime, downloadReport } from './shared';
import { statusTone } from './shared';
import { MlBadge } from './MlBadge';
const show = (value: any) => value == null || (Array.isArray(value) && value.length === 0) ? 'Unavailable' : JSON.stringify(value, null, 2);
function Evidence({ title, value }: { title: string; value: any }) {
  return <><h3>{title}</h3><pre>{show(value)}</pre></>;
}
export function Inspector({ purchase: p, record }: { purchase?: any; record?: any }) {
  const source = p || record;
  const events = source?.events || [];
  const decisions = source?.decisions || [];
  return <details className="sim-inspector">
    <summary>View Evidence</summary>
    <div className="sim-inspector-body">
      <p className="sim-warning">{source?.storage === 'D1' ? 'D1 internal test ledger. Approval references are mock records, not cryptographic signatures. No EVM execution, public-chain confirmations or gas are claimed.' : 'Internal test ledger. Test-key signatures are real EIP-712 signatures; blocks, gas and confirmations are modeled ledger data. No EVM execution or public-chain confirmation.'}</p>
      <Evidence title="Execution mode & adapters" value={source?.executionMode} />
      {p && <Evidence title="Payment and resource status" value={{ paymentId: p.settlements?.find((s: any) => s.state === 'SETTLED')?.id, purchaseId: p.id, paymentStatus: p.paymentStatus || p.state, fulfillment: p.entitlement?.status || 'Not granted', refunds: p.refunds, executionMode: 'internal-ledger', network: 'internal-test', transactionHash: null, blockchainGas: null }} />}
      <Evidence title="Authorization" value={p ? { purchaseId: p.id, userId: p.userId, approved: p.authorization, selectedTerms: p.trusted, status: p.state } : record?.authorizations} />
      <Evidence title="Payment request" value={p?.requirements || record?.purchases?.map((x: any) => ({ purchaseId: x.id, requirements: x.requirements }))} />
      <h3>Attack · before / after</h3>
      <Evidence title="Injection boundaries" value={source?.attacks?.map((a: any) => ({ category: a.category, boundary: a.injectionStage, status: a.status, result: a.result }))} />
      <Evidence title="Changed fields" value={source?.attackDiffs || record?.attacks?.filter((a: any) => a.original).map((a: any) => ({ original: a.original, modified: a.modified }))} />
      <Evidence title="Model / tool trace" value={p?.modelTrace || { status: 'Unavailable', reason: 'Deterministic orchestrator; no model call recorded' }} />
      {source?.attempts?.map((a: any) => <details key={a.id}>
        <summary>Attempt {a.key} · {a.state}</summary>
        <Evidence title="Original input" value={a.original} />
        <Evidence title="Submitted modified input" value={a.modified} />
        <Evidence title="x402 HTTP headers" value={a.headers} />
        <Evidence title="Facilitator verification" value={a.verification} />
        <Evidence title="Result" value={a.result} />
      </details>)}
      <h3>Guardian</h3>
      {!decisions.length && <p>Unavailable</p>}
      {decisions.map((d: any) => <details key={d.id}>
        <summary><span className={`cb-status ${statusTone(d.decision)}`}>{d.decision}</span> {d.stage} · {d.ruleVersion} <MlBadge ml={d.ml} /></summary>
        {(d.rules || record?.rules?.filter((r: any) => r.decisionId === d.id) || []).map((r: any) => <div className="sim-rule" key={r.ruleId}>
          <strong className={statusTone(r.status)}>{r.status} · {r.ruleId}</strong>
          <p>{r.explanation}</p>
          <pre>{show({ expected: r.expected, observed: r.evaluated, evidence: r.evidenceRef, version: r.version })}</pre>
        </div>)}
      </details>)}
      <Evidence title="Signing" value={{ status: p?.signingStatus || (source?.signings?.length ? 'TEST_ONLY_SIGNED' : 'Unavailable'), payloadDigests: source?.signingPayloadDigests, rejections: p?.signingRejections, authorizations: source?.signings }} />
      <Evidence title="Execution · settlement records" value={source?.settlements} />
      <Evidence title="Execution · ledger entries" value={p?.ledgerEntries || record?.ledger} />
      <Evidence title="Execution · internal receipts and logs" value={{ transactions: source?.transactions, logs: source?.logs, executions: record?.executions }} />
      <Evidence title="Authorized versus unauthorized execution" value={source?.executionClassification} />
      <Evidence title="Wallet impact · atomic units" value={source?.walletImpact || record?.wallets} />
      <p className="cb-muted">Authorized spending follows the approval. Changed recipient or excess amount is unauthorized; ledger entries and the recorded rules determine the outcome.</p>
      <h3>Timeline</h3>
      {!events.length && <p>Unavailable</p>}
      <ol className="sim-timeline">{events.map((e: any) => <li key={e.id}>
        <small>{virtualTime(e.timestamp)} · {e.actor}</small>
        <strong>{e.type.replaceAll('_', ' ')}</strong>
        <details><summary>Event evidence</summary><pre>{show(e)}</pre></details>
      </li>)}</ol>
      <Evidence title="Replay · initial state and versions" value={p?.reproduction || (record && { environment: record.environment, attacks: record.attacks?.map((a: any) => ({ category: a.category, config: a.config })) })} />
      {p && <button className="cb-secondary" onClick={() => void downloadReport('/api/lab/purchases/' + p.id + '/export', 'crypbridge-purchase-' + p.id + '.json').catch(e => window.alert(e.message))}>Export JSON evidence</button>}
    </div>
  </details>;
}
