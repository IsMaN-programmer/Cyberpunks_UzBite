import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { randomBytes, randomInt } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import { parse } from 'dotenv'
const file=resolve(import.meta.dirname,'../.env')
const shared=process.argv.find(x=>x.startsWith('--customer='))?.slice(11)
if(!existsSync(file)){
  const customer=shared ? parse(readFileSync(resolve(shared,'.env'))) : null
  const secret=()=>randomBytes(40).toString('hex')
  const pins=new Set()
  while(pins.size<4)pins.add(randomInt(100000,1000000))
  const settings={
    DATABASE_URL:customer?.DATABASE_URL||'postgresql://postgres:'+secret()+'@127.0.0.1:5433/uzbite?schema=public',
    REDIS_URL:customer?.REDIS_URL||'redis://127.0.0.1:6379',
    ...(customer?{LOCAL_PG_DATA:resolve(shared,'.local/postgres').replaceAll('\\','/'),SHARED_PG:'1'}:{}),
    JWT_SECRET:secret(),PORT:3001,POS_STORE:'uzbite-osh-house',NODE_ENV:'development',
    ...Object.fromEntries(['ADMIN','CASHIER','WAITER','CHEF'].map((n,i)=>['PIN_'+n,[...pins][i]]))
  }
  writeFileSync(file,Object.entries(settings).map(([k,v])=>k+'='+v).join('\n')+'\n',{flag:'wx',mode:0o600})
  console.log('Created .env. Local staff PINs are in '+file)
}else console.log('Keeping existing .env in '+dirname(file))
