import 'dotenv/config';
import {spawnSync} from 'node:child_process';
import {mkdirSync,chmodSync} from 'node:fs';
import pg from 'pg';
const source=process.env.DATABASE_URL,target=process.env.CLOUDFLARE_DATABASE_URL;
if(!source)throw Error('Existing DATABASE_URL is required');
const mode=process.argv[2]||'backup';
mkdirSync('.secrets',{recursive:true});
const file='.secrets/cloudflare-migration.pgdump';
function run(cmd,args,url){const u=new URL(url);const env={...process.env,DATABASE_URL:url,PGHOST:u.hostname,PGPORT:u.port||'5432',PGDATABASE:decodeURIComponent(u.pathname.slice(1)),PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:u.searchParams.get('sslmode')||'prefer'};const r=spawnSync(cmd,args,{env,encoding:'utf8'});if(r.status!==0){let message=(r.stderr||'Database command failed');for(const secret of [source,target].filter(Boolean))message=message.split(secret).join('[REDACTED]');throw Error(message);}return r;}
if(mode==='backup'){
 run('pg_dump',['--format=custom','--no-owner','--no-acl','--file',file],source);chmodSync(file,0o600);console.log('Read-only source backup saved under .secrets (not committed).');
}else if(mode==='migrate'){
 if(!target)throw Error('Set CLOUDFLARE_DATABASE_URL to an externally reachable managed PostgreSQL database.');
 if(source===target||['helium','localhost','127.0.0.1'].includes(new URL(target).hostname))throw Error('Migration target must be a distinct, externally reachable PostgreSQL database');
 const destination=new pg.Client({connectionString:target});await destination.connect();
 const tables=await destination.query("SELECT count(*)::int AS count FROM pg_tables WHERE schemaname='public'");await destination.end();
 if(tables.rows[0].count!==0)throw Error('Target is not empty. Refusing to overwrite existing data; reconcile that database manually.');
 run('pg_dump',['--format=custom','--no-owner','--no-acl','--file',file],source);chmodSync(file,0o600);
 run('pg_restore',['--no-owner','--no-acl','--single-transaction','--dbname',decodeURIComponent(new URL(target).pathname.slice(1)),file],target);
 // Source snapshot contains tables, migration records, triggers and indexes. No db push/reset.
 for(const sql of ['prisma/db-invariants.sql','prisma/testnet-invariants.sql','prisma/lab-invariants.sql'])run('npx',['prisma','db','execute','--schema','prisma/schema.prisma','--file',sql],target);
 run('npx',['tsx','server/seed.ts'],target);run('npx',['tsx','scripts/cloudflare/seed-catalog.ts'],target);
 console.log('Copied source snapshot with triggers and history; original database unchanged.');
}else if(mode==='seed'){
 if(!target)throw Error('CLOUDFLARE_DATABASE_URL required');run('npx',['tsx','server/seed.ts'],target);run('npx',['tsx','scripts/cloudflare/seed-catalog.ts'],target);console.log('Missing required seed records initialized.');
}else throw Error('Expected backup, migrate or seed');
