import React, { useState } from 'react';
import { lab, units } from '../redesign/api';
export function RefundControls({ purchase: p, onChange }: { purchase: any; onChange: () => Promise<void> }) {
 const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 const total=p.refunds?.filter((r:any)=>r.state==='SETTLED').reduce((n:bigint,r:any)=>n+BigInt(r.amount),0n)||0n;
 const remaining=BigInt(p.amount)-total;
 if(p.state!=='COMPLETED'||remaining<=0n)return null;
 return <details><summary>Authorize an internal test refund</summary><p>Refunds return to the original sender. A partial refund retains access; a full refund revokes access.</p>
 <label>USDC to refund <input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)} placeholder={units(remaining.toString())}/></label>
 <button className="cb-secondary" disabled={busy} onClick={()=>{if(!/^\d+(\.\d{1,6})?$/.test(value)){setError('Enter USDC with up to six decimals.');return;}const [whole,fraction='']=value.split('.');const amount=(BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'))).toString();setBusy(true);setError('');void lab(`/purchases/${p.id}/refund`,{amount,clientKey:crypto.randomUUID(),authorize:true}).then(async()=>{setDone(true);await onChange();}).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>{busy?'Refunding…':'Authorize refund'}</button>
 {error&&<p role="alert">{error}</p>}{done&&<p className="sim-green">✓ Refund settled. Reopen payment details to see the updated entitlement.</p>}
 </details>;
}
