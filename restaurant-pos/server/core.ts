import {Prisma} from '@prisma/client'
import jwt from 'jsonwebtoken'
import {compare} from 'bcryptjs'
import type {Request,Response,RequestHandler} from 'express'
import {z} from 'zod'
import {db,redis} from './database'
import {env,store} from './env'

export type Actor={id:string,name:string,role:string,version:number}
export const admin=['Admin'],cash=['Cashier'],floor=['Cashier','Waiter'],staff=[...admin,...floor,'Chef']
export class Problem extends Error{constructor(message:string,public status=400){super(message)}}
export function check(ok:unknown,msg:string,status=400):asserts ok{if(!ok)throw new Problem(msg,status)}
export const id=z.string().trim().min(1).max(110),name=z.string().trim().min(1).max(80),money=z.number().int().min(0).max(2_000_000_000),pin=z.string().regex(/^\d{4,6}$/),phone=z.string().trim().regex(/^\+?\d{9,15}$/)
export const transaction=<T>(fn:(tx:Prisma.TransactionClient)=>Promise<T>)=>db.$transaction(fn,{isolationLevel:'Serializable',timeout:15000})
export async function shift(tx:Prisma.TransactionClient){
 const active=await tx.posShift.findFirst({where:{store,closed:null}})
 check(active,'The cashier must open a shift first.',409)
 return active
}
const attempts=new Map<string,{n:number,until:number}>()
export function throttle(tag:string,limit:number,ttl:number):RequestHandler{
 return async(req,_res,next)=>{
 const key='pos:'+store+':'+tag+':'+req.ip
 if(redis.isReady){
  const n=await redis.incr(key)
  if(n===1)await redis.expire(key,ttl)
  check(n<=limit,'Too many attempts. Try again later.',429)
 }else{
  check(env.NODE_ENV!=='production','Redis is unavailable',503)
  const now=Date.now()
  for(const [key,val] of attempts)if(val.until<now)attempts.delete(key)
  const x=attempts.get(key)??{n:0,until:now+ttl*1000}
  attempts.set(key,x);check(++x.n<=limit,'Too many attempts. Try again later.',429)
 }
 next()
 }}
export function token(user:Actor){
 return jwt.sign({version:user.version,role:user.role},env.JWT_SECRET,{algorithm:'HS256',subject:user.id,audience:store,issuer:'uzbite-pos',expiresIn:'12h'})
}
export async function identity(req:Request,roles:string[]){
 let claim:jwt.JwtPayload
 try{claim=jwt.verify(req.headers.authorization?.replace(/^Bearer /,'')||'',env.JWT_SECRET,{algorithms:['HS256'],issuer:'uzbite-pos',audience:store}) as jwt.JwtPayload}catch{throw new Problem('Sign in again',401)}
 check(claim.sub&&claim.role,'Invalid session',401)
 const account=claim.role==='Courier'?await db.posCourier.findFirst({where:{id:claim.sub,OR:[{store},{store:null}],password:{not:null}}}):await db.posStaff.findFirst({where:{id:claim.sub,store,active:true}})
 check(account&&account.version===claim.version,'Sign in again',401)
 const role='role' in account?account.role:'Courier'
 check(roles.includes(role),'This action is unavailable for your role.',403)
 return {id:account.id,name:account.name,role,version:account.version}
}
export function api(roles:string[],run:(req:Request,actor:Actor,res:Response)=>Promise<unknown>):RequestHandler{
 return async(req,res)=>{let actor=await identity(req,roles);const data=await run(req,actor,res);if(!res.headersSent)res.json(data??{ok:true})}
}
export async function login(code:string){
 const people=await db.posStaff.findMany({where:{store,active:true}})
 for(const p of people)if(await compare(code,p.pinHash))return {token:token(p),role:p.role,name:p.name}
 throw new Problem('Incorrect PIN',401)
}
export const publicStaff={id:true,role:true,name:true,phone:true}
export const publicCourier={id:true,name:true,phone:true,available:true,transport:true,store:true,expires:true}
