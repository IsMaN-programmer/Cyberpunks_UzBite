export type Item={id:string,name:string,price:number,qty:number,mxik:string,vat:number,unit:string,note:string,served?:boolean}
export type CartItem={id:string,qty:number,note:string}
export type Split={cash:number,card:number,uzqr:number}
export type Booking={name:string,phone:string,time:string,guests:number}
export type Person={id:string,name:string,phone:string,role:string}
export type Options={tin?:string,printer?:string,paper?:string,prep?:number,online?:boolean,pickup?:boolean,delivery?:boolean,sound?:boolean,keyboard?:boolean,logo?:boolean}
export type Recipe={name:string,qty:number,cost:number}
export function amounts(items:Item[],service:number){
 const subtotal=items.reduce((a,b)=>a+b.qty*b.price,0)
 const fee=Math.round(subtotal*service/100)
 const vat=items.reduce((a,b)=>a+Math.round(b.qty*b.price*b.vat/(100+b.vat)),0)
 return {subtotal,fee,vat,total:subtotal+fee}
}
export const names:Record<string,string>={OPEN:'Occupied',PENDING_ACCEPTANCE:'New',ACCEPTED:'Accepted',PREPARING:'Preparing',READY:'Ready',DELIVERING:'On the way',DELIVERED:'Delivered',CANCELLED:'Cancelled',BILL:'Payment due',PAID:'Paid',REFUNDED:'Refunded',PARTIAL:'Partial refund',SERVED:'Served',NEW:'New',ASSIGNED:'Assigned',SEARCHING:'Searching'}
export const photosMax=5*1024*1024, videoMax=50*1024*1024
export function mediaError(video:number,photos:number[]){
 if(video>videoMax)return 'Video must be 50 MB or less.'
 if(photos.length>5)return 'Choose up to 5 photos.'
 if(photos.reduce((a,b)=>a+b,0)>photosMax)return 'All photos together must be 5 MB or less.'
}
export const steps:Record<string,string[]>={PENDING_ACCEPTANCE:['ACCEPTED','CANCELLED'],ACCEPTED:['PREPARING','CANCELLED'],PREPARING:['READY','CANCELLED'],READY:['DELIVERING','DELIVERED','CANCELLED'],DELIVERING:['DELIVERED']}
