import React, { useState } from 'react';
import { FileText } from 'lucide-react';
const categories:Record<string,string>={research:'research',reports:'research',guides:'research',books:'research',templates:'templates',design:'design',courses:'courses',api:'api',data:'data'};
export function ProductImage({category,name,compact=false}:{category?:string;name:string;compact?:boolean}){
 const [failed,setFailed]=useState(false);
 return <div className={'sim-product-image'+(compact?' is-compact':'')}>
 {failed?<FileText size={28} aria-label="Product illustration unavailable"/>:<img src={'/products/'+(categories[category||'']||'research')+'.webp'} alt={name+' — category illustration'} width={128} height={128} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>}
 </div>;
}
