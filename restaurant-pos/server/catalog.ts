import { Router } from 'express'
import { z } from 'zod'
import multer from 'multer'
import { api,admin,id,name,money,check,identity,transaction,throttle } from './core'
import { db } from './database'
import { store } from './env'
import { mediaError,videoMax } from '../shared/model'
export const catalog=Router()
const guard=async(req:import('express').Request,_res:import('express').Response,next:import('express').NextFunction)=>{await identity(req,admin);next()}
const files=multer({storage:multer.memoryStorage(),limits:{fileSize:videoMax,files:6,fields:3}}).fields([{name:'video',maxCount:1},{name:'photos',maxCount:5}])
const upload=[guard,throttle('uploads',30,120),files]
function read(req:import('express').Request){
 const all=req.files as Record<string,Express.Multer.File[]>|undefined
 const video=all?.video?.[0]
 const photos=all?.photos||[]
 const error=mediaError(video?.size||0,photos.map(p=>p.size))
 check(!error,error||'')
 for(const f of photos){
  const a=f.buffer
  check((f.mimetype==='image/png'&&a.toString('hex',0,8)==='89504e470d0a1a0a')||(f.mimetype==='image/jpeg'&&a.toString('hex',0,3)==='ffd8ff')||(f.mimetype==='image/webp'&&a.toString('ascii',8,12)==='WEBP'),'Use PNG, JPEG or WebP photos.')
 }
 if(video)check(video.mimetype==='video/mp4'&&video.buffer.toString('ascii',4,8)==='ftyp'||video.mimetype==='video/webm'&&video.buffer.toString('hex',0,4)==='1a45dfa3','Use MP4 or WebM video.')
 return {video,photos}
}
function payload(req:import('express').Request){
 if(typeof req.body?.data!=='string')return req.body
 try{return JSON.parse(req.body.data)}catch{return null}
}
const media=(f:Express.Multer.File)=>({restaurantId:store,size:f.size,mimeType:f.mimetype,content:new Uint8Array(f.buffer)})
const restaurantId=store
catalog.post('/categories',api(admin,async req=>db.restaurantCategory.create({data:{restaurantId,name:name.parse(req.body.name)}})))
catalog.post('/dish',...upload,api(admin,async req=>{
 const b=z.object({id:id.optional(),name,categoryId:id,price:money.positive(),isAvailable:z.boolean(),kind:z.enum(['Dish','Extra','By volume']),unit:name,vat:z.number().int().min(0).max(100),mxik:z.string().regex(/^(\d{17})?$/),barcode:z.string().max(48),stock:money.nullable(),marked:z.boolean(),recipe:z.array(z.object({name,qty:z.number().positive(),cost:money})).max(60)}).parse(payload(req))
 const {video,photos}=read(req)
 check(!video&&photos.length<=1,'Choose one dish photo only.')
 return transaction(async tx=>{
  const old=b.id?await tx.dish.findFirstOrThrow({where:{id:b.id,restaurantId}}):null
  const cat=await tx.restaurantCategory.findFirstOrThrow({where:{id:b.categoryId,restaurantId}})
  const img=photos.length?await tx.restaurantMedia.create({data:media(photos[0]),select:{id:true}}):null
  const {id:_,name,categoryId,price,isAvailable,...meta}=b
  const data={name,categoryId,price,isAvailable:isAvailable&&b.stock!==0,imageUrl:img?'media:'+img.id:old?.imageUrl||''}
  const dish=old?await tx.dish.update({where:{id:old.id},data}):await tx.dish.create({data:{...data,restaurantId,description:'',catalogCategory:cat.name==='Drinks'?'DRINKS':cat.name==='Salads'?'SALADS':cat.name==='Traditional'?'NATIONAL':'OTHER'}})
  await tx.posProduct.upsert({where:{id:dish.id},create:{...meta,id:dish.id,store},update:meta})
  return dish
 })
}))
catalog.post('/dish/status',api(admin,async req=>transaction(async tx=>{
 const b=z.object({id,archive:z.boolean().optional(),available:z.boolean()}).parse(req.body)
 const meta=await tx.posProduct.findFirstOrThrow({where:{store,id:b.id}})
 check(!b.available||meta.stock!==0,'Update stock before enabling this dish.')
 await tx.dish.update({where:{id:b.id,restaurantId},data:{isArchived:b.archive,isAvailable:b.available}})
 if(b.archive)await tx.post.updateMany({where:{restaurantId,dishId:b.id},data:{published:false}})
})))
const details=z.object({dishId:id,title:name,caption:z.string().trim().max(1000),caloriesKcal:z.number().int().min(0).max(10000),proteinGrams:z.number().min(0).max(9999),fatGrams:z.number().min(0).max(9999),carbsGrams:z.number().min(0).max(9999),weightGrams:z.number().int().min(1).max(100000),publishAt:z.string().datetime().nullable()})
catalog.post('/posts',...upload,api(admin,async req=>{
 const {title,caption,dishId,publishAt,...nutrition}=details.parse(payload(req))
 const {photos,video}=read(req)
 check(video,'Choose a video first.')
 const publishedAt=publishAt?new Date(publishAt):null
 const published=!!publishedAt&&publishedAt<=new Date()
 return db.$transaction(async tx=>{
  await tx.dish.update({where:{id:dishId,restaurantId,isArchived:false},data:{...nutrition,description:caption}})
  const rows=[]
  for(const [i,file] of [video,...photos].entries()){
   const data=await tx.restaurantMedia.create({data:media(file),select:{id:true}})
   rows.push({url:'/api/restaurant-media/'+data.id,type:i?'IMAGE' as const:'VIDEO' as const,size:file.size,sortOrder:i})
  }
  const ref=await tx.restaurantPublication.create({data:{restaurantId,title,caption,dishId,publishedAt,mediaType:'VIDEO',mediaRef:'media:'+rows[0].url.split('/').pop()}})
  await tx.post.create({data:{restaurantId,restaurantPublicationId:ref.id,published,dishId,caption,media:{create:rows}}})
  return {id:ref.id}
 },{timeout:60000})
}))
catalog.post('/posts/status',api(admin,async req=>transaction(async tx=>{
 const b=z.object({id,published:z.boolean()}).parse(req.body)
 const pub=await tx.restaurantPublication.findFirstOrThrow({where:{id:b.id,restaurantId,dish:{isArchived:false}}})
 const publishedAt=b.published?new Date():null
 await tx.restaurantPublication.update({where:{id:pub.id},data:{publishedAt}})
 await tx.post.update({where:{restaurantPublicationId:pub.id},data:{published:b.published,...(publishedAt?{createdAt:publishedAt}:{})}})
})))
export async function publishDue(){
 const now=new Date()
 await db.post.updateMany({where:{restaurantId,published:false,dish:{isArchived:false},restaurantPublication:{publishedAt:{lte:now}}},data:{published:true,createdAt:now}})
}
catalog.get('/restaurant-media/:id',async(req,res)=>{
 const file=id.parse(req.params.id)
 const media=await db.restaurantMedia.findFirstOrThrow({where:{id:file,restaurantId,restaurant:{OR:[{dishes:{some:{imageUrl:'media:'+file,isArchived:false}}},{posts:{some:{published:true,media:{some:{url:'/api/restaurant-media/'+file}}}}}]}}})
 res.type(media.mimeType).set('Cache-Control','private, max-age=3600').send(Buffer.from(media.content))
})
