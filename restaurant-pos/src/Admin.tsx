import {useState} from 'react'
import {usePOS,Icon,Dialog,Confirm,Search,Tabs,Empty,Avatar,Badge,type Data,money,sum,date,time,short} from './ui'
import {status} from './Register'
function asset(name:string){return '/admin-design/'+name}
function Heading({name,children}:{name:string,children:string}){return <h3 className="row"><img width="32" height="32" src={asset('dashboard-'+name+'.svg')} alt=""/>{children}</h3>}
export function Dashboard({analytics=false}:{analytics?:boolean}){
 const {s,go}=usePOS(),[period,select]=useState('Day'),[channel,set]=useState('All channels'),[day,onDay]=useState(new Date().toLocaleDateString('sv-SE'))
 const end=new Date(day+'T23:59:59.999'),from=new Date(day+'T00:00:00')
 if(period==='Week')from.setDate(from.getDate()-(from.getDay()+6)%7)
 if(period==='Month')from.setDate(1)
 if(period==='Year')from.setMonth(0,1)
 const within=(v:Date|string)=>new Date(v)>=from&&new Date(v)<=end
 const tickets=s.tickets.filter(t=>t.closed&&within(t.closed)&&t.payments&&channel!=='Online')
 const web=s.web.filter(o=>o.deliveredAt&&within(o.deliveredAt)&&o.status==='DELIVERED'&&channel!=='Dine-in')
 const online=web.reduce((a,o)=>a+o.total,0),sales=tickets.reduce((v,t)=>v+t.total-t.refund,online)
 const refunds=tickets.reduce((a,t)=>a+t.refund,0)
 const revenue=(k:'cash'|'card'|'uzqr')=>tickets.reduce((v,t)=>v+(t.payments?.[k]||0)*(1-t.refund/(t.total||1)),0)+web.filter(o=>o.payment?.method.toLowerCase()===k).reduce((a,o)=>a+o.total,0)
 const top=s.dishes.map(d=>({name:d.name,n:tickets.flatMap(t=>t.items).filter(i=>i.id===d.id).reduce((n,i)=>n+i.qty,0)+web.flatMap(o=>o.items).filter(i=>i.dishId===d.id).reduce((n,i)=>n+i.quantity,0),cost:d.meta.recipe.reduce((a,i)=>a+i.cost*i.qty,0)})).sort((a,b)=>b.n-a.n)
 const profit=sales-top.reduce((v,d)=>v+d.n*d.cost,0)
 const pickup=web.filter(o=>o.addressSnapshot.fulfillment==='pickup'),count=web.length+tickets.length
 const hours=Array.from({length:24},(_,i)=>({i,n:[...tickets.map(t=>t.closed!),...web.map(o=>o.deliveredAt!)].filter(t=>new Date(t).getHours()===i).length}))
 const active=s.tickets.filter(t=>!t.closed)
 const waiters=s.people.filter(p=>p.role==='Waiter')
 const metrics=analytics?[['revenue','Revenue',sum(sales)],['orders','Orders',count],['profit','Online sales',sum(online)],['tables','Online share',(online/(sales||1)*100).toFixed(1)+'%']]:[['revenue','Revenue',sum(sales)],['profit','Gross profit',sum(profit)],['refund','Refunds',sum(refunds)],['orders','Orders',count]]
 return <div className="stack">
 <div className="row wrap"><div className="grow"><h2>{analytics?'Sales analytics':'Daily overview'}</h2><small>{analytics?'Dine-in, delivery and pickup':'Sales and restaurant activity'}</small></div><Tabs options={['Day','Week','Month','Year']} value={period} change={select}/><input type="date" value={day} onChange={e=>onDay(e.target.value)}/><select value={channel} onChange={e=>set(e.target.value)}>{['All channels','Dine-in','Online'].map(k=><option key={k}>{k}</option>)}</select></div>
 <div className="grid4">{metrics.map(([icon,label,value],i)=><article className="panel metric" key={i}><Heading name={String(icon)}>{String(label)}</Heading><h2>{value}</h2><small>{[count+' orders',analytics?'Completed orders':'Before expenses',analytics?'Delivery and pickup':tickets.filter(t=>t.refund).length+' refunds',analytics?'Of total sales':active.length+' active tables'][i]}</small></article>)}</div>
 {analytics?<div className="cols"><section className="panel stack"><h3>Order volume by hour</h3><div className="chart">{hours.map(h=><div key={h.i} title={h.i+':00 · '+h.n+' orders'}><b>{h.n||''}</b><i style={{height:Math.max(2,h.n/Math.max(...hours.map(x=>x.n),1)*165)}}/>{h.i%2===0?h.i:''}</div>)}</div></section>
 <section className="panel stack"><h3>Top dishes</h3>{top.slice(0,6).map(d=><div className="spread divider" key={d.name}>{d.name}<b>{d.n}</b></div>)}</section></div>:<div className="grid3">
 <article className="panel stack"><div className="spread"><Heading name="payment">Payments</Heading><small>{sum(sales)}</small></div>
 {(['cash','card','uzqr'] as const).map((k,i)=><div key={k} className={'row payment pay'+i}><img src={asset('payment-'+k+'.png')} width="42" alt=""/><b className="grow">{['Cash','Card','UzQR'][i]}</b><b>{sum(Math.round(revenue(k)))}</b></div>)}</article>
 <article className="panel stack"><div className="spread"><Heading name="tables">Tables</Heading><small>{s.tables.length} total</small></div><div className="grid2 grow">
 {['free','occupied','waiting','reserved'].map((x,i)=><button key={x} className={'tableMetric pay'+i} onClick={()=>go('/tables')}><img width="49" src={asset('tables-'+x+'.png')} alt=""/><div>{['Available','Occupied','Payment due','Reserved'][i]}<h2>{s.tables.filter(t=>[[1],[2,3],[4],[5]][i].includes(status(s,t))).length}</h2></div></button>)}</div></article>
 <article className="panel stack"><Heading name="order-status">Order status</Heading>
 {['In kitchen','Ready','Payment due','Completed'].map((v,i)=><div className="spread divider grow" key={v}><span>{v}</span><b>{i===3?count:[...active,...s.web].filter(o=>[['NEW','PREPARING','ACCEPTED'],['READY','SERVED'],['BILL']][i].includes(o.status)).length}</b></div>)}</article></div>}
 <div className="grid2"><div className="panel stack"><div className="spread"><Heading name="waiters">{'Waiters · '+waiters.length}</Heading><button onClick={()=>go('/roles')}>Show all →</button></div>
 <table><thead><tr><th>Full name</th><th>Phone</th><th>Open</th><th>Orders</th></tr></thead><tbody>{waiters.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.phone||'—'}</td><td>{active.filter(t=>t.owner===p.name).length}</td><td>{tickets.filter(t=>t.owner===p.name).length}</td></tr>)}</tbody></table></div>
 <article className="panel stack"><div className="spread"><h3>Delivery & pickup</h3><button className="hint" onClick={()=>go(analytics?'/ai-assistant':'/analytics')}>{analytics?'AI assistant':'Analytics'}</button></div>
 <div className="spread">{['Total','Revenue','Avg. order'].map((v,i)=><div key={v}><p>{v}</p><h3>{[web.length,sum(online),sum(Math.round(online/(web.length||1)))][i]}</h3></div>)}</div><div className="percent"><div style={{width:web.length?(1-pickup.length/web.length)*100+'%':'0%'}}/></div>
 {[web.filter(o=>!pickup.includes(o)),pickup].map((orders,i)=><div className="spread box soft" key={i}>{i?'Pickup':'Delivery'}<span>{orders.length}</span><b>{sum(orders.reduce((n,o)=>n+o.total,0))}</b></div>)}</article></div></div>
}
export function Settings(){
 const {s,run}=usePOS()
 const [v,set]=useState({tin:'',service:s.settings.service,online:true,delivery:s.restaurant.allowsDelivery,pickup:s.restaurant.allowsPickup,prep:20,sound:true,logo:true,keyboard:false,paper:'80 mm',printer:'System printer',...s.settings.options,name:s.restaurant.name,phone:s.restaurant.phone||'',addressText:s.restaurant.addressText,latitude:s.restaurant.latitude,longitude:s.restaurant.longitude})
 const field=(k:keyof typeof v,label:string)=><label className="spread divider" key={k}>{label}{typeof v[k]==='boolean'?<input type="checkbox" checked={Boolean(v[k])} onChange={e=>set({...v,[k]:e.target.checked})}/>:<input required={!['phone','tin'].includes(k)} type={typeof v[k]==='number'?'number':'text'} step="any" value={String(v[k])} onChange={e=>set({...v,[k]:typeof v[k]==='number'?+e.target.value:e.target.value})}/>}</label>
 return <form className="stack settings" onSubmit={e=>{e.preventDefault();void run('/settings',v,'Settings saved')}}><div className="spread"><h2>POS settings</h2><button className="primary">✓ Save</button></div><div className="grid2">
 <section className="stack"><div className="panel stack"><div className="spread"><h3>Terminal network</h3><Badge value="Online"/></div><p>Register, waiter and kitchen</p><b>{location.origin}</b></div><div className="panel stack"><h3>Workstation</h3><div className="spread">Display language<b>English</b></div>{field('service','Service fee (%)')}{field('tin','Restaurant TIN')}</div>
 <div className="panel stack"><h3>Restaurant</h3>{field('name','Name')}{field('addressText','Address')}{field('phone','Phone')}{field('latitude','Latitude')}{field('longitude','Longitude')}</div></section>
 <section className="stack"><div className="panel stack"><h3>Printing</h3><p>Choose the physical printer in the system print dialog.</p><div className="spread">Paper<Tabs value={v.paper} options={['58 mm','80 mm']} change={paper=>set({...v,paper})}/></div>{field('logo','Logo on bill')}<button type="button" onClick={()=>window.print()}>Print test page</button></div><div className="panel stack"><h3>Online orders</h3>{field('online','Accept orders during shifts')}{field('delivery','Delivery')}{field('pickup','Pickup')}{field('sound','New order sound')}{field('prep','Prep time, min')}</div></section></div></form>
}

export function Management({tab}:{tab:string}){
 const {s,run}=usePOS(),[search,find]=useState(''),[form,set]=useState<Record<string,string>|null>(null),[code,show]=useState(''),[selected,select]=useState('')
 const courier=tab==='Couriers',crm=tab==='Customers',team=tab==='Roles'
 if(tab==='Shift')return <div className="panel stack"><h2>Shifts</h2><div className="scroll"><table><thead><tr>{['Shift','Manager','Opened','Closed','Opening cash','Closing cash','Sales'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{s.shifts.map(x=><tr key={x.id}><td>#{x.id}</td><td>{x.openedBy}</td><td>{date(x.opened)} · {time(x.opened)}</td><td>{x.closed?time(x.closed):'Open'}</td><td>{sum(x.opening)}</td><td>{x.closing===null?'—':sum(x.closing)}</td><td>{sum(s.tickets.filter(t=>t.shiftId===x.id&&t.payments).reduce((a,t)=>a+t.total-t.refund,0)+s.web.filter(o=>o.status==='DELIVERED'&&s.sales.some(k=>k.id===o.id&&k.shiftId===x.id)).reduce((a,t)=>a+t.total,0))}</td></tr>)}</tbody></table></div></div>
 const all=courier?s.couriers.filter(c=>c.store).map(c=>({id:c.id,name:c.name,phone:c.phone,info:c.transport,label:c.expires?(new Date(c.expires)>new Date()?'Invited':'Expired'):s.dispatch.some(o=>o.courier===c.id)?'Delivering':c.available?'Available':'Offline',note:''})):crm?s.contacts.map(c=>({id:c.id,name:c.name,phone:c.phone,info:c.tags,label:c.reminder?date(c.reminder)+' · '+time(c.reminder):'No reminder',note:c.notes})):s.people.map(p=>({id:p.id,name:p.name,phone:p.phone,info:p.role,label:'Active',note:''}))
 const list=all.filter(x=>(x.name+x.phone+x.info).toLowerCase().includes(search.toLowerCase())),item=list.find(x=>x.id===selected)||list[0]
 const kind=courier?'courier':crm?'customer':'employee',path=courier?'/couriers':crm?'/contacts':'/staff'
 const close=()=>set(null)
 function edit(existing=false){
 const e=existing?item:null
 const d=e?s.contacts.find(c=>c.id===e.id):null
 const dateValue=d?.reminder?new Date(+new Date(d.reminder)-new Date(d.reminder).getTimezoneOffset()*60000).toISOString().slice(0,16):''
 const data:Record<string,string>={name:e?.name||'',phone:e?.phone||''}
 if(e&&!courier)data.id=e.id
 if(courier)data.transport=e?.info||'Bicycle'
 if(crm)Object.assign(data,{tags:e?.info||'',notes:e?.note||'',reminder:dateValue})
 if(team)Object.assign(data,{role:e?.info||'Waiter',pin:''})
 set(data)
 }
 function save(remove=false){if(!form)return
 void run<{code?:string}>(path,{...form,...(team?{pin:form.pin||undefined,remove}:crm?{reminder:form.reminder?new Date(form.reminder).toISOString():null}:{})},remove?'Employee removed':'Saved',r=>{close();if(r.code)show(r.code)})
 }
 return <div className="stack"><div className="spread"><div><h2>{courier?'Restaurant couriers':crm?'Customers · CRM':'Staff roles'}</h2><p>{courier?'Manage your delivery team':crm?'Contacts, preferences and reminders':'Access and PINs'}</p></div><button className="primary" onClick={()=>edit()}>+ Add {kind}</button></div>
 <div className="cols"><section className="panel stack"><Search value={search} set={find} label="Name or phone"/><div className="scroll"><table><thead><tr><th>Name and phone</th><th>{courier?'Vehicle':crm?'Tags':'Role'}</th><th>{crm?'Next contact':'Status'}</th></tr></thead><tbody>
 {list.map(x=><tr key={x.id} className={item?.id===x.id?'current':''} onClick={()=>select(x.id)}><td><div className="row"><Avatar name={x.name}/><div><b>{x.name}</b><small>{x.phone}</small></div></div></td><td>{x.info}</td><td><Badge value={x.label}/></td></tr>)}</tbody></table></div>{!list.length&&<Empty>No matching records</Empty>}</section>
 <div className="panel stack">{!item?<Empty>{courier?'Invite your first courier':'Add a '+kind}</Empty>:<>
 <div className="spread"><h3>{courier?'Courier profile':crm?'Customer profile':'Staff member'}</h3><Badge value={item.label}/></div><div className="row"><Avatar name={item.name}/><h3>{item.name}</h3></div><a href={'tel:'+item.phone}>{item.phone}</a><strong>{item.info}</strong><p>{item.note}</p>
 {courier?<><p>Use the invitation code at</p><a href="/courier" target="_blank" rel="noreferrer">{location.origin}/courier</a>{['Invited','Expired'].includes(item.label)&&<button onClick={()=>edit(true)}>Generate new code</button>}</>:<button className="soft" onClick={()=>edit(true)}>Edit {kind}</button>}
 </>}</div></div>
 {form&&<Dialog title={(form.id?'Edit ':'Add ')+kind} close={close} submit={()=>save()} ok={courier?'Create invitation':'Save'}>{Object.entries(form).filter(([k])=>k!=='id').map(([k,v])=><label key={k}>{k==='pin'?'PIN · 4 to 6 digits':k}
 {k==='role'||k==='transport'?<select value={v} onChange={e=>set({...form,[k]:e.target.value})}>{(k==='role'?['Admin','Cashier','Waiter','Chef']:['Bicycle','Scooter','Car','On foot']).map(n=><option key={n}>{n}</option>)}</select>:<input value={v} type={k==='reminder'?'datetime-local':k==='pin'?'password':'text'} placeholder={k==='phone'?'+998…':''} required={k==='name'||(k==='phone'&&!team)||k==='pin'&&!form.id} onChange={e=>set({...form,[k]:e.target.value})}/>}</label>)}
 {team&&form.id&&form.id!==s.actor.id&&<button type="button" className="danger" onClick={()=>window.confirm('Remove this employee?')&&save(true)}>Remove employee</button>}</Dialog>}
 {code&&<Dialog title="Invitation code" close={()=>show('')}><h1 className="orange">{code}</h1><p>Valid once for 24 hours. Open the courier page, choose Join restaurant, and enter the invited phone number and code.</p><a href="/courier" target="_blank" rel="noreferrer">{location.origin}/courier</a></Dialog>}
 </div>
}
export function Assistant(){
 const {run,busy}=usePOS(),[q,ask]=useState(''),[messages,add]=useState<{q:string,answer:string,top:[string,number][],totals:{dineIn:number,online:number,count:number}}[]>([])
 function send(prompt:string){if(!prompt.trim())return;void run<Omit<(typeof messages)[number],'q'>>('/assistant',{prompt},'',r=>{add(v=>[...v,{...r,q:prompt}]);ask('')})}
 return <section className="panel stack assistant"><div className="spread"><h3>Restaurant assistant</h3><button onClick={()=>add([])}>+ New chat</button></div>
 {!messages.length&&<div className="welcome"><Icon name="sparkles" size={50}/><h1>How can I help today?</h1><p>Ask about sales, dishes or delivery.</p></div>}
 {messages.map((m,i)=><article key={i}><b className="hint">{m.q}</b><p>{m.answer}</p><div className="grid3">{['Dine-in','Online','Orders'].map((v,k)=><div className="soft box" key={v}><small>{v}</small><b>{[sum(m.totals.dineIn),sum(m.totals.online),m.totals.count][k]}</b></div>)}</div>{m.top.map(([n,v])=><div className="spread divider" key={n}>{n}<b>{v}</b></div>)}</article>)}
 <div className="row wrap bottom">{['Today’s sales','Top dishes','Delivery revenue'].map(x=><button key={x} onClick={()=>send(x)}>{x}</button>)}</div>
 <form className="row" onSubmit={e=>{e.preventDefault();send(q)}}><input className="grow" placeholder="Ask about your restaurant…" value={q} onChange={e=>ask(e.target.value)}/><button className="primary" disabled={busy}>Send</button></form></section>
}
