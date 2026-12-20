import { readFileSync } from 'node:fs'
import { hash } from 'bcryptjs'
import { z } from 'zod'
import { db } from './database'
import { env, store } from './env'
if(env.NODE_ENV==='production')throw Error('Local setup only')
async function main(){
 if(await db.posRegister.findUnique({where:{id:store}}))return
 const staff=await Promise.all(['Admin','Cashier','Waiter','Chef'].map(async(role,i)=>({
   role,store,name:['Azizbek T.','Madina K.','Javohir T.','Temur N.'][i],
   pinHash:await hash(z.string().regex(/^\d{4,6}$/).parse(process.env['PIN_'+role.toUpperCase()]),10)
 })))
 await db.$transaction(async tx=>{
  const name='Osh House'
  await tx.restaurant.create({data:{id:store,slug:store,name,description:'Traditional Uzbek cuisine',logoUrl:'',coverUrl:'',
    addressText:'18 Amir Temur Ave, Tashkent',latitude:41.3111,longitude:69.2797,deliveryFee:0,minOrder:0,
    isOpen:false,acceptingOrders:false,allowsPickup:true,workspaceEnabled:true,locationConfirmed:true,onboardingCompleted:true,
    opensAt:'00:00',closesAt:'00:00',demoOrdersEnabled:false,deliveryRadiusKm:30}})
  await tx.posRegister.create({data:{id:store,name}})
  await tx.posStaff.createMany({data:staff})
  for(const [hall,n,seats] of [['Main hall',12,4],['Terrace',6,8],['VIP room',6,10]] as const){
   await tx.posTable.createMany({data:Array.from({length:n},(_,i)=>({store,hall,number:i+1,floor:'Floor 1',seats}))})
  }
  const ids: Record<string,string>={}
  for(const name of ['Traditional','Salads','Drinks','Extras']){
   const c=await tx.restaurantCategory.create({data:{restaurantId:store,name,sortOrder:Object.keys(ids).length}})
   ids[name]=c.id
  }
  const dishes=[
   ['Plov 400 g',42000,'Traditional'],['Kazan kebab',180000,'Traditional'],['Lagman',40000,'Traditional'],
   ['Mastava',42000,'Traditional'],['Lula kebab',22000,'Traditional'],['Manti',14000,'Traditional'],
   ['Achichuk',8000,'Salads'],['Chiroqchi',15000,'Salads'],['Caesar',35000,'Salads'],
   ['Flatbread',5000,'Extras'],['Green tea',8000,'Drinks'],['Black tea',8000,'Drinks']
  ] as const
  for(const [i,[name,price,cat]] of dishes.entries()){
   const content=readFileSync('samples/dish'+i+'.png')
   const img=await tx.restaurantMedia.create({data:{restaurantId:store,content,size:content.length,mimeType:'image/png'}})
   const imageUrl='media:'+img.id
   const dish=await tx.dish.create({data:{restaurantId:store,categoryId:ids[cat],catalogCategory:cat==='Drinks'?'DRINKS':cat==='Salads'?'SALADS':'NATIONAL',name,description:'',imageUrl,price}})
   await tx.posProduct.create({data:{store,id:dish.id,kind:'Dish',unit:'Portion',vat:12,mxik:'',barcode:'',recipe:[]}})
   if(name.startsWith('Plov'))await tx.restaurant.update({where:{id:store},data:{coverUrl:imageUrl,logoUrl:imageUrl}})
  }
 },{timeout:30000})
 console.log('Osh House ready. See PIN_ADMIN, PIN_CASHIER, PIN_WAITER and PIN_CHEF in the local .env file.')
}
try{await main()}finally{await db.$disconnect()}
