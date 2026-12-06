import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaClient } from '../generated/cloudflare/wasm.js';
import { PrismaPg } from '@prisma/adapter-pg';
import type { PrismaClient as NodeClient } from '@prisma/client';
const storage = new AsyncLocalStorage<PrismaClient>();
export const db = new Proxy({} as NodeClient, { get(_target,key) {
 const client=storage.getStore();if(!client)throw Error('Database operation requires a Worker request context');
 const value=(client as any)[key];return typeof value==='function'?value.bind(client):value;
}});
export async function withDatabase<T>(url:string,action:()=>Promise<T>){
 const adapter=new PrismaPg({connectionString:url,max:3,connectionTimeoutMillis:10000});
 const client=new PrismaClient({adapter});
 return storage.run(client,async()=>{try{return await action();}finally{await client.$disconnect();}});
}
