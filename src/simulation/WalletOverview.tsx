import React, { useState } from 'react';
import { lab, units } from '../redesign/api';
import type { AppData } from '../redesign/App';
export function WalletOverview({ data }: { data: AppData }) {
  const [added,setAdded]=useState(''),[adding,setAdding]=useState(false),[addError,setAddError]=useState(''),[addSuccess,setAddSuccess]=useState('');
  const [funds,setFunds]=useState(''),[saving,setSaving]=useState(false),[fundsError,setFundsError]=useState(''),[saved,setSaved]=useState('');
  const b = data.balance, [copied, setCopied] = useState(false), [copyError, setCopyError] = useState('');
  const stale = !!b?.refreshedAt && Date.now() - Date.parse(b.refreshedAt) > 60000;
  return <section className="cb-panel sim-wallet-overview"><h2>Wallet overview</h2>
      <section className="sim-add-usdc" aria-label="Add USDC"><h3>Add USDC</h3><p>Add test USDC to your existing wallet balance. Internal test funds only.</p>
      <form className="sim-form sim-inline-form" onSubmit={e=>{e.preventDefault();setAddError('');setAddSuccess('');if(!/^(0|[1-9][0-9]{0,12})(\.[0-9]{1,6})?$/.test(added)){setAddError('Enter a positive amount with at most 6 decimal places.');return;}const [whole,fraction='']=added.split('.');const amountAtomic=(BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'))).toString();if(amountAtomic==='0'){setAddError('Enter an amount greater than zero.');return;}setAdding(true);void lab('/wallet/funds/add',{amountAtomic,clientKey:crypto.randomUUID()}).then(async()=>{setAddSuccess('USDC added to your test wallet.');setAdded('');await data.refresh();}).catch(e=>setAddError(e.message)).finally(()=>setAdding(false));}}>
      <label>USDC to add<input aria-label="USDC to add" inputMode="decimal" placeholder="25.00" value={added} onChange={e=>setAdded(e.target.value)} required /></label>
      <button className="cb-primary" disabled={adding}>{adding?'Adding…':'Add USDC'}</button></form>
      {addError&&<p role="alert" className="cb-inline-error">{addError}</p>}{addSuccess&&<p role="status" className="sim-green">{addSuccess}</p>}</section>
    {data.loading && <p role="status">Refreshing balance…</p>}
    {!b ? <p className="sim-amber">Balance unavailable. Refresh to retry.</p> : <>
      <p>Internal test ledger · USDC · 6 decimals</p><code style={{ overflowWrap: 'anywhere' }}>{b.address}</code>
      <button className="cb-table-link" onClick={() => void navigator.clipboard.writeText(b.address).then(() => setCopied(true)).catch(() => setCopyError('Copy unavailable. Select and copy the address above.'))}>{copied ? 'Copied' : 'Copy address'}</button>
      {copyError && <p role="alert">{copyError}</p>}
      <dl className="cb-details"><div><dt>Available</dt><dd>{units(b.availableAtomic || b.usdcAtomic)} USDC</dd></div>
        <div><dt>Reserved for pending purchases</dt><dd>{units(b.reservedAtomic || '0')} USDC</dd></div>
        <div><dt>Purchases</dt><dd>{b.pendingPurchases} pending · {b.completedPurchases} paid</dd></div>
        <div><dt>Last successful refresh</dt><dd>{b.refreshedAt ? new Date(b.refreshedAt).toLocaleString() : 'Unavailable'}</dd></div></dl>
      {(stale || data.error) && <p className="sim-amber">⚠ Stale data — refresh before relying on this balance.</p>}
      <h3>Recent incoming and outgoing ledger activity</h3>
      {b.activity?.map((e: any) => /^[+-]?[0-9]+$/.test(String(e.delta)) ? <details key={e.id}><summary>{BigInt(e.delta) >= 0n ? '↓ Incoming' : '↑ Outgoing'} · {units(e.delta)} USDC · {e.kind}</summary><pre>{JSON.stringify(e, null, 2)}</pre></details> : <p key={e.id} className="sim-amber">Activity amount unavailable. Refresh to retry.</p>)}
      <p className="cb-muted">Available = ledger balance minus pending payment reservations. Unapproved requests reserve no funds.</p>

      <details><summary>Edit test funds</summary><p>Set your wallet's total test USDC balance, including reserved funds. This creates a recorded internal ledger adjustment.</p>
      <form className="sim-form sim-inline-form" onSubmit={e=>{e.preventDefault();setFundsError('');setSaved('');if(!/^(0|[1-9][0-9]{0,12})(\.[0-9]{1,6})?$/.test(funds)){setFundsError('Enter a non-negative amount with at most 6 decimal places.');return;}const [whole,fraction='']=funds.split('.');const targetAtomic=(BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'))).toString();setSaving(true);void lab('/wallet/funds',{targetAtomic,clientKey:crypto.randomUUID()}).then(async()=>{setSaved('Test balance updated.');await data.refresh();}).catch(e=>setFundsError(e.message)).finally(()=>setSaving(false));}}>
      <label>Total test balance (USDC)<input aria-label="Total test balance (USDC)" inputMode="decimal" value={funds} onChange={e=>setFunds(e.target.value)} placeholder="100.00" required /></label>
      <button className="cb-primary" disabled={saving}>{saving?'Saving…':'Save test balance'}</button></form>
      {fundsError&&<p role="alert" className="cb-inline-error">{fundsError}</p>}{saved&&<p role="status" className="sim-green">{saved}</p>}
      </details>
    </>}
  </section>;
}
