import React, { useEffect, useState } from 'react';
import { lab } from '../redesign/api';
import type { AppData } from '../redesign/App';
export function PurchaseReport({purchase:p,data,onClose}:{purchase:any;data:AppData;onClose:()=>void}){
 const [description,setDescription]=useState(''),[evidence,setEvidence]=useState(''),[result,setResult]=useState<any>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let stopped=false;setBusy(true);void lab('/purchases/'+encodeURIComponent(p.id)+'/report').then(r=>{if(!stopped)setResult(r);}).catch(e=>{if(!stopped)setError(e.message);}).finally(()=>{if(!stopped)setBusy(false);});return()=>{stopped=true;};},[p.id]);
 return <section className="cb-panel sim-purchase-report" aria-label="Report purchase"><h2>Report purchase</h2><p className="sim-report-product">{p.trusted.productName}</p><p className="sim-report-reference">Purchase <code>{p.id}</code></p>
 <p className="sim-amber sim-notice">Mock evidence only. Submitting a report starts review and tracks recorded internal transfers. It does not prove fraud or freeze funds at a real exchange.</p>
 {busy&&<p role="status">Loading report…</p>}{error&&<p role="alert" className="cb-inline-error">{error}</p>}
 {result?.report?<><p className="sim-amber" role="status">Report submitted · Review required · Mock evidence unverified</p><p>{result.summary}</p><p>Payment status: {result.paymentStatus}. Reporting does not change payment or resource access.</p><button className="cb-primary" onClick={()=>data.navigate(result.trackingUrl)}>Track reported purchase</button><details><summary>Submitted mock evidence</summary><pre>{JSON.stringify(result.report.evidence,null,2)}</pre></details></>:
 <form className="sim-form sim-report-form" onSubmit={e=>{e.preventDefault();setBusy(true);setError('');void lab('/purchases/'+encodeURIComponent(p.id)+'/report',{description,evidence,mock:true}).then(setResult).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>
 <label>What happened?<textarea aria-label="What happened?" rows={4} placeholder="Describe the issue with this purchase" required minLength={10} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)} /></label>
 <label>Mock evidence<textarea aria-label="Mock evidence" rows={5} required minLength={10} maxLength={10000} value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Paste mock messages, order details or transaction references" /></label>
 <div className="sim-form-actions"><button type="button" className="cb-secondary" onClick={()=>{setDescription('Mock report: the purchased item did not match the merchant description.');setEvidence('MOCK EVIDENCE — Merchant message: delivery promised within 24 hours. Buyer note: content differs from the listing. Purchase reference: '+p.id);}}>Use sample mock evidence</button>
 <button type="submit" className="cb-primary" disabled={busy || description.trim().length<10 || evidence.trim().length<10}>{busy?'Submitting…':'Submit mock report & track'}</button></div></form>}
 <button className="cb-secondary sim-report-close" onClick={onClose}>Close report</button></section>;
}
