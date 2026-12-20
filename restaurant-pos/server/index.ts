import express,{type ErrorRequestHandler} from 'express'
import {Prisma} from '@prisma/client'
import {hash,compare} from 'bcryptjs'
import helmet from 'helmet'
import cors from 'cors'
import {z} from 'zod'
import {env,store} from './env'
import {db,redis,connectServices} from './database'
import {api,admin,staff,id,login,throttle,publicStaff,publicCourier,Problem,check,name,phone,pin,transaction} from './core'
import {tickets} from './tickets'
import {catalog,publishDue} from './catalog'
import {online} from './online'
import {networkInterfaces} from 'node:os'
const app=express()
const allowed=new Set(env.ALLOWED_ORIGINS.split(',').filter(Boolean))
if(env.NODE_ENV!=='production'){
 for(const host of ['localhost','127.0.0.1',...Object.values(networkInterfaces()).flat().filter(x=>x?.family==='IPv4').map(x=>x!.address)])allowed.add('http://'+host+':8081')
}
app.disable('x-powered-by')
app.use(helmet({crossOriginResourcePolicy:{policy:'same-site'}}),cors({origin:[...allowed]}),express.json({limit:'512kb'}))
app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store')
 if(req.headers.origin&&!allowed.has(req.headers.origin))return next(new Problem('Origin forbidden',403))
 next()
})
app.get('/api/health',async(_req,res)=>{await db.$queryRaw`SELECT 1`;res.json({database:'connected',redis:redis.isReady?'connected':'offline',service:'uzbite-pos'})})
app.post('/api/login',throttle('login',20,300),async(req,res)=>res.json(await login(pin.parse(req.body.pin))))
const restaurantId=store
async function snapshot(actor:{name:string,id:string,role:string}){
 const boss=actor.role==='Admin', kitchen=actor.role==='Chef', cashier=actor.role==='Cashier'
 const [settings,restaurant,people,shifts,tables,tickets,dishes,products,categories,web,contacts,couriers,dispatch,posts,sales]=await Promise.all([
  db.posRegister.findUniqueOrThrow({where:{id:store}}),
  db.restaurant.findUniqueOrThrow({where:{id:store},select:{name:true,isOpen:true,addressText:true,phone:true,latitude:true,longitude:true,allowsDelivery:true,allowsPickup:true}}),
  db.posStaff.findMany({where:{store,active:true},select:publicStaff}),
  db.posShift.findMany({where:{store},orderBy:{opened:'desc'},take:boss?120:1}),
  db.posTable.findMany({where:{store},orderBy:[{floor:'asc'},{hall:'asc'},{number:'asc'}]}),
  db.posTicket.findMany({where:{store,...(kitchen?{closed:null}:{})},orderBy:[{closed:{sort:'desc',nulls:'first'}},{opened:'desc'}],take:500}),
  db.dish.findMany({where:{restaurantId,isArchived:false},orderBy:{createdAt:'asc'}}),
  db.posProduct.findMany({where:{store}}),
  db.restaurantCategory.findMany({where:{restaurantId},orderBy:{sortOrder:'asc'}}),
  db.order.findMany({where:{restaurantId,...(kitchen?{status:{notIn:['DELIVERED','CANCELLED'] as ('DELIVERED'|'CANCELLED')[]}}:{})},include:{items:true,payment:true},orderBy:{createdAt:'desc'},take:500}),
  boss?db.posContact.findMany({where:{store},orderBy:{name:'asc'}}):[],
  boss||cashier?db.posCourier.findMany({where:{OR:[{store},{store:null,id:{in:(await db.posDispatch.findMany({where:{store,courier:{not:null}}})).map(d=>d.courier!)}}]},select:publicCourier}):[],
  db.posDispatch.findMany({where:{store,state:{not:'DELIVERED'}}}),
  boss?db.restaurantPublication.findMany({where:{restaurantId},include:{storefrontPost:{select:{_count:{select:{views:true}}}},_count:{select:{orders:true}}},orderBy:{createdAt:'desc'}}):[],
  db.posSale.findMany({where:{store},take:500,orderBy:{shiftId:'desc'}})
 ])
 return {actor:{id:actor.id,role:actor.role,name:actor.name},settings,restaurant,people:people.map(p=>({...p,phone:boss?p.phone:''})),shifts,tables,tickets,
  dishes:dishes.map(d=>({...d,price:Number(d.price),meta:products.find(m=>m.id===d.id)!})),categories,web:web.map(o=>({...o,total:Number(o.total),recipientName:kitchen?'':o.recipientName,recipientPhone:kitchen?'':o.recipientPhone,addressSnapshot:kitchen?{comment:(o.addressSnapshot as any).comment,fulfillment:(o.addressSnapshot as any).fulfillment}:o.addressSnapshot})),contacts,couriers,dispatch,posts,sales}
}
export type Snapshot=Awaited<ReturnType<typeof snapshot>>
app.get('/api/state',api(staff,async(_req,actor)=>snapshot(actor)))
app.use('/api',tickets,online,catalog)
app.post('/api/staff',api(admin,async(req,actor)=>transaction(async tx=>{
 const b=z.object({id:id.optional(),role:z.enum(['Admin','Cashier','Waiter','Chef']),name,phone:z.string().max(25),pin:pin.optional(),remove:z.boolean().optional()}).parse(req.body)
 check(!b.id||b.id!==actor.id||(!b.remove&&b.role==='Admin'),'Cannot remove your own admin access.')
 const team=await tx.posStaff.findMany({where:{store,active:true}})
 for(const member of team)if(member.id!==b.id){
  check(member.name!==b.name,'Name already in use')
  if(b.pin)check(!await compare(b.pin,member.pinHash),'Choose another PIN.')
 }
 const values={role:b.role,name:b.name,phone:b.phone}
 if(b.id){
 const old=team.find(t=>t.id===b.id)
 check(old,'Unknown staff member')
 if(b.remove||old.name!==b.name||old.role!==b.role)check(!await tx.posTicket.count({where:{store,owner:old.name,closed:null}}),'Transfer active orders first.')
 await tx.posStaff.update({where:{store,id:b.id},data:{...values,active:!b.remove,version:{increment:1},...(b.pin?{pinHash:await hash(b.pin,10)}:{})}})
 }else await tx.posStaff.create({data:{...values,store,pinHash:await hash(pin.parse(b.pin),10)}})
})))
app.post('/api/contacts',api(admin,async req=>{
 const {id:key,...data}=z.object({id:id.optional(),name,phone,tags:z.string().max(150),notes:z.string().max(1000),reminder:z.coerce.date().nullable()}).parse(req.body)
 return key?db.posContact.update({where:{id:key,store},data}):db.posContact.create({data:{...data,store}})
}))
app.post('/api/settings',api(admin,async req=>transaction(async tx=>{
 const {name:n,phone,addressText,latitude,longitude,service,...options}=z.object({name,phone:z.string().max(25),addressText:name,latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),
 service:z.number().int().min(0).max(100),tin:z.string().max(20),printer:name,paper:name,prep:z.number().int().min(1).max(180),online:z.boolean(),pickup:z.boolean(),delivery:z.boolean(),sound:z.boolean(),keyboard:z.boolean(),logo:z.boolean()}).parse(req.body)
 check(!options.online||options.pickup||options.delivery,'Choose at least one order method.')
 const opened=options.online&&!!await tx.posShift.findFirst({where:{store,closed:null}})
 await tx.posRegister.update({where:{id:store},data:{name:n,options,service}})
 await tx.restaurant.update({where:{id:store},data:{name:n,phone,addressText,latitude,longitude,preparationMinutes:options.prep,isOpen:opened,acceptingOrders:opened,allowsPickup:options.pickup,allowsDelivery:options.delivery}})
})))
app.post('/api/assistant',throttle('assistant',30,300),api(admin,async req=>{
 const prompt=z.string().min(1).max(800).parse(req.body.prompt)
 const from=new Date(Math.floor((Date.now()+18e6)/864e5)*864e5-18e6)
 const [checks,orders]=await Promise.all([db.posTicket.findMany({where:{store,closed:{gte:from},status:{in:['PAID','PARTIAL']}}}),db.order.findMany({where:{restaurantId,status:'DELIVERED',deliveredAt:{gte:from}},include:{items:true}})])
 const totals={dineIn:checks.reduce((a,b)=>a+b.total-b.refund,0),online:orders.reduce((a,b)=>a+Number(b.total),0),count:checks.length+orders.length}
 const dishes:Record<string,number>=Object.create(null)
 for(const t of checks)for(const i of t.items as {name:string,qty:number}[])dishes[i.name]=(dishes[i.name]||0)+i.qty
 for(const o of orders)for(const i of o.items)dishes[i.dishName]=(dishes[i.dishName]||0)+i.quantity
 const top=Object.entries(dishes).sort((a,b)=>b[1]-a[1]).slice(0,5)
 if(!env.GEMINI_API_KEY)return {totals,top,answer:'Today’s sales report. Connect Gemini in the server settings for free-form questions.',local:true}
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(env.GEMINI_MODEL)+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts:[{text:'You are a restaurant assistant. Use only these figures for today in UZS: '+JSON.stringify({totals,top})+'. '+prompt}]}]}),signal:AbortSignal.timeout(20000)})
 check(response.ok,'The assistant is temporarily unavailable.',503)
 const result=await response.json()
 return {totals,top,answer:result.candidates?.[0]?.content?.parts?.[0]?.text||'No answer available'}
}))
app.use('/api',(_req,res)=>res.status(404).json({message:'Not found'}))
const errors:ErrorRequestHandler=(e,_req,res,_next)=>{
 if(e instanceof Problem)return res.status(e.status).json({message:e.message})
 if(e instanceof z.ZodError)return res.status(400).json({message:e.issues[0]?.path.join('.')+' '+e.issues[0]?.message})
 if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2025','P2002','P2034'].includes(e.code))return res.status(409).json({message:e.code==='P2002'?'Already in use. Refresh and check availability.':'The record changed. Please try again.'})
 if(e.name==='MulterError'||e.status===413)return res.status(413).json({message:'Video up to 50 MB. Up to five photos, 5 MB total.'})
 console.error(e.name,e.code);res.status(500).json({message:'Unable to save. Check the server connection.'})
}
app.use(errors)
await connectServices()
const timer=setInterval(()=>publishDue().catch(()=>console.warn('Will retry scheduled posts.')),15000)
const server=app.listen(env.PORT,'0.0.0.0',()=>console.log('Restaurant API on '+env.PORT))
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{clearInterval(timer);server.close();if(redis.isOpen)redis.destroy();void db.$disconnect()})
