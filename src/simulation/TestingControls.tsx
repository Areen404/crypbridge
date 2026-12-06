import React, { useEffect, useState } from 'react';
import { lab } from '../redesign/api';
import type { AppData } from '../redesign/App';
export function TestingControls({ data }: { data: AppData }) {
 const [scenarios,setScenarios]=useState<string[]>([]),[selected,setSelected]=useState('normal-purchase'),[seed,setSeed]=useState('payment-demo'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<any>();
 useEffect(()=>{void lab('/payment-scenarios').then(setScenarios).catch(e=>setError(e.message));},[]);
 return <details className="cb-panel"><summary>Internal payment testing controls</summary><p>Creates an isolated scenario environment in this session. Your shopping wallet is unchanged.</p>
 <label>Scenario <select value={selected} onChange={e=>setSelected(e.target.value)}>{scenarios.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Reproduction seed <input value={seed} onChange={e=>setSeed(e.target.value)} maxLength={120}/></label>
 <button className="cb-primary" disabled={busy || !seed} onClick={()=>{setBusy(true);setError('');void lab('/payment-scenarios',{scenario:selected,seed}).then(async r=>{setResult(r);await data.refresh();}).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>{busy?'Running state transitions…':'Run isolated scenario'}</button>
 {error&&<p role="alert">{error}</p>}{result&&<p>Scenario recorded. <button className="cb-table-link" onClick={()=>data.navigate('/platform/blockchain-tracing?environmentId='+result.environmentId)}>Open tracking evidence</button></p>}
 </details>;
}
