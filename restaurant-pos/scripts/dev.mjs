import {config} from 'dotenv'
import concurrently from 'concurrently'
import {existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {startLocalPostgres} from './local-postgres.mjs'
if (!existsSync('.env')) await import('./setup-local.mjs')
config({quiet:true})
const run=(args)=>execFileSync(process.execPath,args,{stdio:'inherit',windowsHide:true})
const prisma='node_modules/prisma/build/index.js'
if (!existsSync('node_modules/.prisma/client/schema.prisma')) run([prisma,'generate'])
const stop=process.env.EXTERNAL_DB==='1'?undefined:await startLocalPostgres()
try{
  run([prisma,'migrate','deploy'])
  if(process.env.NODE_ENV!=='production') run(['--import','tsx','server/seed.ts'])
  if(!process.argv.includes('--setup')){
    const jobs=concurrently([{name:'API',command:'npm run dev:api'},{name:'POS',command:'npm run dev:web'}],{killOthersOn:['success','failure']})
    await jobs.result
  }
}finally{await stop?.()}
