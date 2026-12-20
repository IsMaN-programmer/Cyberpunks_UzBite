import { Router } from 'express'
import { z } from 'zod'
import { randomBytes,createHash } from 'node:crypto'
import { compare,hash } from 'bcryptjs'
import type { Prisma } from '@prisma/client'
import { store } from './env'
import { db } from './database'
import { admin,api,cash,check,shift,transaction,publicCourier,floor,id,name,phone,throttle,token } from './core'
import { steps } from '../shared/model'

const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const online=Router()
const pass=z.string().min(8).max(64)
const registration=z.object({name,phone,transport:name})
online.post('/couriers',api(admin,async req=>{
 const data=registration.parse(req.body)
 const code=randomBytes(5).toString('hex').toUpperCase()
 const exists=await db.posCourier.findUnique({where:{phone:data.phone}})
 check(!exists||exists.store===store&&!exists.password,'Courier already registered.')
 const invite={invite:digest(code),expires:new Date(Date.now()+24*3600000)}
 if(exists)await db.posCourier.update({where:{id:exists.id},data:{...data,...invite}})
 else await db.posCourier.create({data:{...data,...invite,store}})
 return {code}
}))
online.post('/driver/session',throttle('driver',20,300),async(req,res)=>{
 const body=z.object({mode:z.enum(['login','join','network']),phone,password:pass,code:id.optional(),name:name.optional(),transport:name.optional()}).parse(req.body)
 const key={phone:body.phone}
 const user=await db.posCourier.findUnique({where:key})
 const driver=await (async()=>{
 if(body.mode==='network'){
  check(!user,'Phone already registered')
  return db.posCourier.create({data:{...registration.parse(body),password:await hash(body.password,10),available:true}})
 }
 if(body.mode==='join'){
  check(user&&!user.password&&user.store===store&&user.expires&&user.expires>new Date()&&user.invite===digest((body.code||'').toUpperCase()),'Invalid or expired code',403)
  return db.posCourier.update({where:{id:user.id,invite:user.invite},data:{invite:null,expires:null,password:await hash(body.password,10),available:true}})
 }
 check(user?.password&&await compare(body.password,user.password),'Incorrect phone or password',401)
 return user
 })()
 res.json({token:token({...driver,role:'Courier'}),name:driver.name,role:'Courier'})
})
online.post('/driver/availability',api(['Courier'],async(req,user)=>{
 const available=z.boolean().parse(req.body.available)
 await db.posCourier.update({where:{id:user.id},data:{available}})
}))
online.get('/driver',api(['Courier'],async(_req,user)=>{
 const driver=await db.posCourier.findFirstOrThrow({where:{id:user.id},select:publicCourier})
 const offers=await db.posDispatch.findMany({where:{store,OR:[{courier:driver.id,state:{in:['ASSIGNED','IN_TRANSIT']}},...(driver.available?[{state:'SEARCHING',mode:driver.store?'team':'network'}]:[])]}})
 const orders=await db.order.findMany({where:{restaurantId:store,id:{in:offers.map(x=>x.id)}},include:{items:true,payment:true}})
 return {driver,orders:orders.map(o=>{
  const dispatch=offers.find(d=>d.id===o.id)!
  const allowed=dispatch.state==='IN_TRANSIT'&&dispatch.courier===driver.id
  return {id:o.id,total:o.total,restaurant:o.restaurantName,from:o.restaurantAddress,state:dispatch.state,
   ...(allowed?{recipient:o.recipientName,phone:o.recipientPhone,address:o.addressSnapshot,paid:o.payment?.status==='PAID',items:o.items}:{} )}
 })}
}))
online.post('/driver/respond',api(['Courier'],async(req,user)=>transaction(async tx=>{
 const orderId=id.parse(req.body.id)
 const driver=await tx.posCourier.findFirstOrThrow({where:{id:user.id,available:true}})
 const result=await tx.posDispatch.updateMany({where:{id:orderId,store,state:'SEARCHING',mode:driver.store?'team':'network'},data:{courier:driver.id,state:'ASSIGNED'}})
 check(result.count===1,'Another courier already accepted.',409)
})))
online.post('/dispatch',api(cash,async req=>transaction(async tx=>{
 await shift(tx)
 const b=z.object({id,mode:z.enum(['specific','team','network','cancel']),courier:id.optional()}).parse(req.body)
 await tx.order.findFirstOrThrow({where:{restaurantId:store,id:b.id,status:'READY'}})
 if(b.mode==='cancel'){await tx.posDispatch.deleteMany({where:{id:b.id,store,state:{in:['ASSIGNED','SEARCHING']}}});return}
 const direct=b.mode==='specific'
 if(direct)await tx.posCourier.findFirstOrThrow({where:{id:id.parse(b.courier),store,available:true,password:{not:null}}})
 await tx.posDispatch.create({data:{id:b.id,store,mode:b.mode,state:direct?'ASSIGNED':'SEARCHING',courier:direct?b.courier:null}})
})))
export function pickupType(data:Prisma.JsonValue){
 return (data as {fulfillment?:string})?.fulfillment==='pickup'
}
online.get('/orders/:id/receipt',api(cash,async(req,_actor,res)=>{
 const order=await db.order.findFirstOrThrow({where:{id:id.parse(req.params.id),restaurantId:store},include:{payment:{include:{receipt:true}}}})
 const receipt=order.payment?.receipt
 check(receipt?.receiptContent&&receipt.userId===order.userId&&receipt.purpose==='RECEIPT','Receipt unavailable',404)
 res.type(receipt.mimeType).send(Buffer.from(receipt.receiptContent))
}))
online.post('/online',api([...floor,'Chef','Courier'],async(req,actor)=>transaction(async tx=>{
 const b=z.object({id,status:z.enum(['ACCEPTED','PREPARING','READY','DELIVERING','DELIVERED','CANCELLED']),minutes:z.number().int().min(1).max(240).optional(),reason:z.string().trim().max(300).optional(),paid:z.boolean().optional(),confirm:id.optional()}).parse(req.body)
 const current=await shift(tx)
 const order=await tx.order.findFirstOrThrow({where:{id:b.id,restaurantId:store},include:{payment:true,items:true}})
 const pickup=pickupType(order.addressSnapshot)
 const next=b.status
 check(steps[order.status]?.includes(next),'Order already changed',409)
 const where={id:order.id}
 const dispatch=await tx.posDispatch.findFirst({where:{...where,store}})
 if(actor.role==='Courier')check(dispatch?.courier===actor.id&&dispatch.state==='IN_TRANSIT'&&next==='DELIVERED','Unavailable order',403)
 if(actor.role==='Waiter')check(pickup&&next==='DELIVERED','Only pickup orders can be handed out here.',403)
 if(actor.role==='Chef')check(next==='READY'||next==='PREPARING','Unavailable action',403)
 if(next==='ACCEPTED'){
  check(order.payment?.method!=='CARD'||order.payment.status==='PAID'||b.paid,'Verify the bank transfer before accepting.')
  if(order.payment?.method==='CARD')await tx.payment.update({where:{orderId:order.id},data:{status:'PAID'}})
  await tx.posSale.create({data:{store,id:order.id,shiftId:current.id,cashier:actor.name}})
 }
 if(next==='ACCEPTED'||next==='CANCELLED'&&order.status!=='PENDING_ACCEPTANCE'){
  for(const item of order.items){
   if(!item.dishId)continue
   const product=await tx.posProduct.findFirst({where:{store,id:item.dishId,stock:{not:null}}})
   if(!product)continue
   const stock=product.stock!+(next==='ACCEPTED'?-item.quantity:item.quantity)
   check(stock>=0,'Not enough stock for '+item.dishName)
   await tx.posProduct.update({where:{id:product.id},data:{stock}})
   if(!stock||product.stock===0)await tx.dish.update({where:{id:product.id},data:{isAvailable:stock>0}})
  }
 }
 if(next==='CANCELLED'){
  check(b.reason,'Choose a reason for declining.')
  await tx.posDispatch.deleteMany({where:{store,id:b.id}})
 }
 if(next==='DELIVERING'){
  check(!pickup&&dispatch?.state==='ASSIGNED'&&dispatch.courier===b.confirm,'Confirm the assigned courier.')
  await tx.posDispatch.update({where,data:{state:'IN_TRANSIT'}})
 }
 if(next==='DELIVERED'){
  check(pickup?b.confirm===order.id.slice(-6):order.status==='DELIVERING'&&dispatch?.state==='IN_TRANSIT','Check the order number or courier.')
  if(!pickup)await tx.posDispatch.update({where,data:{state:'DELIVERED'}})
  if(order.payment?.method==='CASH'){
   check(b.paid,'Confirm cash collection')
   await tx.payment.update({where:{orderId:order.id},data:{status:'PAID'}})
  }
 }
 const data:Prisma.OrderUpdateInput={status:next}
 if(next==='ACCEPTED'){data.acceptedAt=new Date();data.preparationMinutes=b.minutes??20}
 if(next==='READY')data.readyAt=new Date()
 if(next==='CANCELLED')data.cancellationReason=b.reason
 if(next==='DELIVERED')data.deliveredAt=new Date()
 await tx.order.update({where:{...where,status:order.status},data})
})))
