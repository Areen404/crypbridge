import React, { useEffect, useState } from 'react';
import { lab } from '../redesign/api';
import type { AppData } from '../redesign/App';
export function ScamResponse({data}:{data:AppData}) {
 const [result,setResult]=useState<any>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[now,setNow]=useState(Date.now());
 const key='crypbridge-scam-response-'+data.status?.environmentId;
 const [id,setId]=useState(()=>localStorage.getItem(key)||'');
 useEffect(()=>{if(!id)return;let stopped=false;let timer:ReturnType<typeof setTimeout>;
 const poll=async()=>{try{const r=await lab('/scam-response/'+encodeURIComponent(id));if(!stopped){setResult(r);setError('');setNow(Date.now());if(r.status!=='HOLD_APPROVED')timer=setTimeout(poll,1000);}}catch(e){if(!stopped){setError(e instanceof Error?e.message:'Status unavailable');timer=setTimeout(poll,3000);}}};void poll();return()=>{stopped=true;clearTimeout(timer);};},[id]);
 return <section className="cb-panel"><h2>Non-stop scam response</h2><p>Internal test scenario: scam occurs → track recorded transfers → draft evidence → submit to simulated custodian → hold test funds after 10 seconds.</p>
 <p className="sim-amber">Isolated test ledger. No real exchange contacted or funds frozen. Evidence is automatically compiled from records; AI generation is not configured.</p>
 <button className="cb-primary" disabled={busy || (!!result && result.status!=='HOLD_APPROVED')} onClick={()=>{setBusy(true);setError('');void lab('/scam-response',{}).then(r=>{setResult(r);setId(r.environmentId);localStorage.setItem(key,r.environmentId);}).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>{busy?'Starting scenario…':'Run scam response'}</button>
 {error&&<p role="alert" className="sim-amber">{error} Status checks retry automatically.</p>}
 {result&&<><p role="status" className={result.status==='HOLD_APPROVED'?'sim-green':'sim-amber'}>{result.status==='HOLD_APPROVED'?'✓ Simulated custodial hold approved — test funds held':`◷ Tracking scam funds — custodial deposit due in ${Math.max(0,Math.ceil((result.dueAt-now)/1000))} seconds`}</p>
 <p>Scam location: unauthorized recipient in an isolated vulnerable-baseline purchase. Execution mode: internal-ledger.</p>
 <button className="cb-secondary" onClick={()=>data.navigate('/platform/blockchain-tracing?environmentId='+result.environmentId)}>Track recorded fund flow</button>
 <button className="cb-secondary" onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(result.report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='scam-evidence-'+result.environmentId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Download evidence report</button>
 <details><summary>Automatically generated evidence and report</summary><pre>{JSON.stringify(result.report,null,2)}</pre></details>
 <details><summary>Simulated exchange submission and hold</summary><pre>{JSON.stringify(result.record.exchangeCases,null,2)}</pre></details></>}
 </section>;
}
