import { Prisma } from '@prisma/client'
import { Router } from 'express'
import { z } from 'zod'
import { admin,api,cash,check,floor,id,money,name,shift,staff,transaction } from './core'
import { store } from './env'
import { amounts,type Item,type Options } from '../shared/model'

export const tickets=Router()
tickets.post('/shift',api(cash,async (req,actor)=>transaction(async tx=>{
 const {action,amount}=z.object({action:z.enum(['open','close']),amount:money}).parse(req.body)
 const reg=await tx.posRegister.findUniqueOrThrow({where:{id:store}})
 const enabled=action==='open'&&(reg.options as Options).online!==false

 if(action==='open'){
  check(!await tx.posShift.findFirst({where:{store,closed:null}}),'A shift is already open',409)
  await tx.posShift.create({data:{store,openedBy:actor.name,opening:amount}})
 }else{
  const current=await shift(tx)
  const count=await tx.posTicket.count({where:{store,closed:null}})+await tx.order.count({where:{restaurantId:store,status:{notIn:['CANCELLED','DELIVERED']}}})
  check(!count,'Close all open orders first.',409)
  await tx.posShift.update({where:{id:current.id},data:{closed:new Date(),closedBy:actor.name,closing:amount}})
 }
 await tx.restaurant.update({where:{id:store},data:{isOpen:enabled,acceptingOrders:enabled}})
})))
tickets.post('/tables',api(admin,async req=>transaction(async tx=>{
 const input=z.object({id:id.optional(),number:z.number().int().min(1).max(999),seats:z.number().int().min(1).max(32),floor:name,hall:name,remove:z.boolean().optional()}).parse(req.body)
 const {id:tableId,remove,...data}=input
 if(!tableId)return tx.posTable.create({data:{...data,store}})
 const t=await tx.posTable.findFirstOrThrow({where:{store,id:tableId}})
 check(!t.booking&&!await tx.posTicket.count({where:{store,tableId,closed:null}}),'Release this table first.')
 return remove?tx.posTable.delete({where:{id:tableId}}):tx.posTable.update({where:{id:tableId},data})
})))
tickets.post('/booking',api(floor,async req=>transaction(async tx=>{
 await shift(tx)
 const {tableId,booking}=z.object({tableId:id,booking:z.object({name,phone:name,time:name,guests:z.number().int().positive()}).nullable()}).parse(req.body)
 const t=await tx.posTable.findFirstOrThrow({where:{id:tableId,store}})
 check(!booking||(!t.booking&&t.seats>=booking.guests&&new Date(booking.time)>new Date()),'Check the reservation date and capacity.')
 check(!await tx.posTicket.count({where:{store,tableId,closed:null}}),'Table occupied')
 await tx.posTable.update({where:{id:tableId},data:{booking:booking??Prisma.DbNull}})
})))
const schema=z.object({
 action:z.enum(['send','start','ready','serve','bill','pay','move','assign','cancel','refund','remove']),
 tableId:id.optional(),ticket:z.number().int().optional(),version:z.number().int().optional(),target:id.optional(),
 guests:z.number().int().positive().max(32).optional(),items:z.array(z.object({id,qty:z.number().int().min(1).max(99),note:z.string().trim().max(150).default('')})).min(1).max(100).optional(),
 payments:z.object({cash:money,card:money,uzqr:money}).optional(),amount:money.optional(),note:z.string().trim().max(500).optional(),index:z.number().int().nonnegative().optional()
})
tickets.post('/ticket',api(staff,async(req,actor)=>transaction(async tx=>{
 const b=schema.parse(req.body)
 const auth:Record<typeof b.action,string[]>={send:floor,start:['Chef'],ready:['Chef'],serve:floor,bill:floor,pay:cash,move:floor,assign:floor,cancel:floor,refund:admin,remove:cash}
 check(auth[b.action].includes(actor.role),'Insufficient permissions',403)
 const t=b.ticket?await tx.posTicket.findFirstOrThrow({where:{id:b.ticket,store}}):null
 check(!t||t.version===b.version,'Order changed. Refresh and try again.',409)
 if(b.action==='refund'){
  check(t&&t.closed&&['PAID','PARTIAL'].includes(t.status)&&b.note&&b.amount&&b.amount<=t.total-t.refund,'Check refund amount and reason.')
  const refund=t.refund+b.amount
  return tx.posTicket.update({where:{id:t.id},data:{refund,reason:b.note,status:refund===t.total?'REFUNDED':'PARTIAL',version:{increment:1}}})
 }
 const active=await shift(tx)
 check(!t||(!t.closed&&t.shiftId===active.id),'This ticket is closed.',409)
 if(t&&actor.role==='Waiter')check(t.owner===actor.name,'This order belongs to another waiter.',403)
 const items=(t?.items??[]) as Item[]
 if(b.action==='send'){
  check(b.items&&b.tableId&&(!t||t.tableId===b.tableId&&t.status!=='BILL'),'Select a table and dishes.')
  const table=await tx.posTable.findFirstOrThrow({where:{store,id:b.tableId}})
  check(!table.booking,'Release the reservation before seating guests.')
  const reg=await tx.posRegister.findUniqueOrThrow({where:{id:store}})
  const guests=b.guests??t?.guests??1
  check(guests<=table.seats,'Too many guests for this table.')
  for(const row of b.items){
   const d=await tx.dish.findFirstOrThrow({where:{id:row.id,restaurantId:store,isArchived:false,isAvailable:true}})
   const p=await tx.posProduct.findFirstOrThrow({where:{id:d.id,store}})
   if(p.stock!==null){
    check(p.stock>=row.qty,d.name+' is out of stock.')
    await tx.posProduct.update({where:{id:p.id},data:{stock:{decrement:row.qty}}})
    if(p.stock===row.qty)await tx.dish.update({where:{id:p.id},data:{isAvailable:false}})
   }
   items.push({id:d.id,name:d.name,price:Number(d.price),qty:row.qty,note:row.note,unit:p.unit,mxik:p.mxik,vat:p.vat})
  }
  const service=t?.service??reg.service
  const data={status:'NEW',guests,items,service,total:money.parse(amounts(items,service).total),note:b.note||t?.note||''}
  if(t)return tx.posTicket.update({where:{id:t.id},data:{...data,version:{increment:1}}})
  return tx.posTicket.create({data:{...data,store,shiftId:active.id,label:table.hall+' · Table '+table.number,tableId:table.id,owner:actor.name}})
 }
 check(t,'Select an open order.')
 const update=(data:Prisma.PosTicketUpdateInput)=>tx.posTicket.update({where:{id:t.id},data:{...data,version:{increment:1}}})
 switch(b.action){
 case 'move':{
  const dest=await tx.posTable.findFirstOrThrow({where:{store,id:id.parse(b.target)}})
  check(!dest.booking&&dest.seats>=t.guests,'Choose an available table with enough seats.')
  return update({tableId:dest.id,label:dest.hall+' · Table '+dest.number})}
 case 'assign':{
  const next=await tx.posStaff.findFirstOrThrow({where:{id:id.parse(b.target),store,role:'Waiter',active:true}})
  return update({owner:next.name})}
 case 'start':check(t.status==='NEW','Already in progress');return update({status:'PREPARING'})
 case 'ready':check(t.status==='PREPARING','Start cooking first');return update({status:'READY'})
 case 'serve':check(t.status==='READY','Not ready yet');return update({status:'SERVED',items:items.map(i=>({...i,served:true}))})
 case 'bill':check(['READY','SERVED','BILL'].includes(t.status),'Finish preparing the order first.');return update({status:'BILL'})
 case 'pay':{
  const p=b.payments
  check(['READY','SERVED','BILL'].includes(t.status)&&p&&p.cash+p.card+p.uzqr===t.total,'Payment must match the amount due.')
  return update({payments:p,status:'PAID',closed:new Date()})}
 case 'remove':
 case 'cancel':{
  check(b.note,'Enter a reason')
  if(b.action==='remove')check(b.index!==undefined&&items[b.index]&&items.length>1,'Cancel the order to remove its last dish.')
  const removed=b.action==='cancel'?items:items.splice(b.index!,1)
  for(const row of removed){
   const p=await tx.posProduct.findFirst({where:{id:row.id,store,stock:{not:null}}})
   if(p){await tx.posProduct.update({where:{id:p.id},data:{stock:{increment:row.qty}}})
   if(!p.stock)await tx.dish.update({where:{id:p.id},data:{isAvailable:true}})}
  }
  return b.action==='cancel'?update({status:'CANCELLED',reason:b.note,closed:new Date()}):update({items,total:amounts(items,t.service).total,reason:b.note})}
 }
})))
