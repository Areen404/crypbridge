import { ProductImage } from './ProductImage';
import React, { useEffect, useState } from 'react';
import { lab } from '../redesign/api';
export function ResourcePage({ id }: { id: string }) {
  const [resource, setResource] = useState<any>(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function load(retry = false) {
    setBusy(true); setError(''); setResource(undefined);
    try { const r = await lab(`/purchases/${encodeURIComponent(id)}/${retry ? 'fulfill' : 'access'}`, retry ? {} : undefined); setResource(r); }
    catch (e) { setError(e instanceof Error ? e.message : 'Resource unavailable'); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [id]);
  return <main className="cb-page"><section className="cb-panel sim-delivery">
    <h1>{resource?.name || 'Purchased resource'}</h1>
    {busy && <p role="status">Loading purchased content…</p>}
    {error && <div role="alert" className="cb-inline-error"><p>{error}</p><p>Check that you are signed in to the purchasing workspace. If payment completed, retry delivery without paying again.</p><button className="cb-primary" disabled={busy} onClick={() => void load(true)}>Retry fulfillment</button></div>}
    {resource && <><ProductImage category={resource.category} name={resource.name} /><p className="cb-status sim-green">✓ Delivered · Internal test ledger</p>
      {resource.category === 'courses' && <h2>Sample lesson and practice</h2>}
      {resource.category === 'data' && <p>Synthetic sample dataset for exploring purchase authorization. Download CSV to analyze the records.</p>}
      {resource.category === 'api' && <><h2>API usage</h2><p>Session-authenticated sample API. Fixed internal test data; each request verifies this purchase entitlement.</p><a className="cb-primary" href={resource.sampleUrl}>Run sample endpoint</a><code style={{display:"block",margin:"12px 0"}}>GET {resource.sampleUrl}</code></>}
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{resource.content}</pre>
      <a className="cb-secondary" href={resource.downloadUrl}>Download sample file</a>
      <details><summary>Resource details</summary><p>Product: {resource.entitlement.productId}</p><p>Resource: {resource.entitlement.resourceId}</p><p>Format: {resource.format} · Payment remains recorded separately from delivery.</p></details>
    </>}
  </section></main>;
}
