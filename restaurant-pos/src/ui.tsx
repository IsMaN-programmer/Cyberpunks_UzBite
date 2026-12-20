import {createContext,useContext,useState,useEffect,type ReactNode,type FormEvent} from 'react'
import {useNavigate} from 'react-router-dom'
import axios from 'axios'
import {Icon} from './Icon'
import type {Snapshot} from '../server'
import {names,type Options,type Item,type Booking,type Split,type Recipe} from '../shared/model'

export {Icon}
export type Ticket=Omit<Snapshot['tickets'][number],'items'|'payments'|'opened'|'closed'>&{items:Item[],payments:Split|null,opened:string,closed:string|null}
export type Dish=Omit<Snapshot['dishes'][number],'meta'>&{meta:Omit<Snapshot['dishes'][number]['meta'],'recipe'>&{recipe:Recipe[]}}
export type Table=Omit<Snapshot['tables'][number],'booking'>&{booking:Booking|null}
export type Address={addressText:string,comment?:string,apartment?:string,entrance?:string,floor?:string,latitude:number,longitude:number,fulfillment?:string}
export type Web=Omit<Snapshot['web'][number],'addressSnapshot'>&{addressSnapshot:Address}
export type Data=Omit<Snapshot,'tickets'|'tables'|'dishes'|'web'|'settings'>&{tickets:Ticket[],tables:Table[],dishes:Dish[],web:Web[],settings:{service:number,options:Options}}
export const http=axios.create({baseURL:'/api',timeout:30000})
http.interceptors.request.use(c=>{const value=sessionStorage.getItem('pos.session');if(value)c.headers.set('Authorization','Bearer '+value);return c})
export function error(e:unknown){return axios.isAxiosError(e)?e.response?.data?.message||'Cannot reach the restaurant server. Check your LAN connection.':String(e)}
export const money=(v:unknown)=>Number(v||0).toLocaleString('en-US')
export const sum=(v:unknown)=>money(v)+' UZS'
export const time=(v:Date|string)=>new Date(v).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
export const date=(v:Date|string)=>new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric'})
export const dishImg=(src:string)=>src?.startsWith('media:')?'/api/restaurant-media/'+src.slice(6):src||'/admin-design/menu-upload.svg'
export const short=(id:string)=>'#'+id.slice(-6).toUpperCase()
export const initials=(v:string)=>v.split(' ').map(s=>s[0]).slice(0,2).join('')
export type Run=<T=unknown>(path:string,payload:unknown,message?:string,done?:(v:T)=>void)=>Promise<void>
export const Ctx=createContext<{s:Data,run:Run,toast:(v:string)=>void,busy:boolean,lock:()=>void}>(null!)
export const usePOS=()=>({...useContext(Ctx),go:useNavigate()})
export function Logo(){return <strong className="word"><i/>Uz<span>Bite</span></strong>}
export function Dialog({title,close,children,width=640,submit,ok,disabled=false}:{title:string,close:()=>void,children:ReactNode,width?:number,submit?:(event:FormEvent<HTMLFormElement>)=>void,ok?:string,disabled?:boolean}){
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[close])
 return <div className="veil" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><form className="dialog stack" role="dialog" aria-label={title} style={{width}} onSubmit={e=>{e.preventDefault();submit?.(e)}}>
 <div className="row"><h2 className="grow">{title}</h2><button type="button" className="soft icon" onClick={close} aria-label="Close"><Icon name="close"/></button></div>
 {children}
 {submit&&<div className="row foot"><button type="button" className="soft grow" onClick={close}>Cancel</button><button type="submit" disabled={disabled} className="primary grow">{ok||'Save'}</button></div>}
 </form></div>
}
export function Badge({value}:{value:string}){return <span className={'badge '+value}><i/>{names[value]||value}</span>}
export function Tabs({options,value,change}:{options:string[],value:string,change:(v:string)=>void}){return <div className="tabs">{options.map(v=><button type="button" key={v} className={value===v?'primary':''} onClick={()=>change(v)}>{v}</button>)}</div>}
export function Search({value,set,label='Search…'}:{value:string,set:(v:string)=>void,label?:string}){return <div className="search"><Icon name="search" size={19}/><input type="search" placeholder={label} value={value} onChange={e=>set(e.target.value)}/></div>}
export function Avatar({name}:{name:string}){return <b className="avatar">{initials(name)}</b>}
export function Empty({children}:{children:ReactNode}){return <div className="empty"><Icon name="orders" size={40}/>{children}</div>}
export function Confirm({title,description,ok,close,submit,reason=false}:{title:string,description:string,ok:string,close:()=>void,submit:(text:string)=>void,reason?:boolean}){
 const [input,set]=useState('')
 return <Dialog title={title} close={close} width={510} ok={ok} submit={()=>submit(input)}><p>{description}</p>{reason&&<input value={input} placeholder="Reason" required onChange={e=>set(e.target.value)}/>}</Dialog>
}
