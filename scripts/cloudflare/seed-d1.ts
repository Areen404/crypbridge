import {scenarios} from '../../cloudflare/d1/store';
import {catalogProducts} from '../../server/lab/catalog';
import {writeFileSync,mkdirSync} from 'node:fs';
import {db} from '../../server/config';
mkdirSync('generated',{recursive:true});
const products=catalogProducts();
writeFileSync('generated/d1-seed.sql',products.map(p=>`INSERT INTO DemoCatalog(id,payload) VALUES('${p.id.replaceAll("'","''")}','${JSON.stringify(p).replaceAll("'","''")}') ON CONFLICT(id) DO UPDATE SET payload=excluded.payload;`).join('\n')+'\n'+scenarios.map(s=>`INSERT INTO DemoScenario(id,payload) VALUES('${s.id}','${JSON.stringify(s).replaceAll("'","''")}') ON CONFLICT(id) DO UPDATE SET payload=excluded.payload;`).join('\n'));
await db.$disconnect();console.log('Generated D1 seed for '+products.length+' catalog products.');
