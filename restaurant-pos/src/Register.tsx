import {useState} from 'react'
import {type Booking,type CartItem,type Item,amounts,type Options,names} from '../shared/model'
import {usePOS,Dialog,Confirm,Icon,Badge,Empty,Search,Tabs,dishImg,sum,time,date,short,money,type Data,type Table,type Ticket,type Web} from './ui'

const labels=['All tables','Available','Occupied','Order placed','Payment due','Reserved']
const marks=['Group1','Frame1711556811','Image4Vectorized','Image5Vectorized','Card170059281Vectorized','Image4Vectorized1']
const shape:Record<number,string[]>={4:['','59','591','592','594','593'],8:['','602','60','601','603'],10:['','58','581']}
export function status(s:Data,t:Table){
 const ticket=s.tickets.find(o=>o.tableId===t.id&&!o.closed)
 return t.booking?5:!ticket?1:ticket.status==='BILL'?4:ticket.status==='READY'?3:2
}
function Seat({seats,k}:{seats:number,k:number}){
 const type=shape[seats]?.[k]
 const ref=type||shape[seats>=10?10:seats>=7?8:4][1]
 const file='/figma/Image'+ref.slice(0,2)+'Vectorized'+ref.slice(2)+'.svg'
 return type?<img className="drawing" src={file} alt=""/>:<span className="drawing mask" style={{maskImage:'url('+file+')'}}/>
}
export function Stats({value,set}:{value?:number,set?:(n:number)=>void}){
 const {s}=usePOS()
 return <div className="stats">{labels.map((v,i)=><button key={v} className={'s'+i+(value===i?' picked':'')} onClick={()=>set?.(i===value?0:i)}><i><img alt="" src={'/figma/'+marks[i]+'.svg'} style={i?{}:{maskImage:'url(/figma/Group.svg)',maskSize:'contain'}}/></i><div><b>{s.tables.filter(t=>!i||status(s,t)===i).length}</b>{v}</div></button>)}</div>
}
function Book({t,close}:{t:Table,close:()=>void}){
 const {run}=usePOS(),[form,set]=useState<Booking>(t.booking||{name:'',phone:'',time:'',guests:1})
 return <Dialog title={(t.booking?'Reservation':'Reserve')+' · Table '+t.number} close={close} ok={t.booking?'Release table':'Reserve'} submit={()=>run('/booking',{tableId:t.id,booking:t.booking?null:form},t.booking?'Table released':'Reservation saved',close)}>
 {(['name','phone','time','guests'] as const).map(k=><label key={k}>{k}<input readOnly={!!t.booking} required type={k==='guests'?'number':k==='time'?'datetime-local':'text'} min={1} value={form[k]} onChange={e=>set({...form,[k]:k==='guests'?Number(e.target.value):e.target.value})}/></label>)}</Dialog>
}
function EditTable({t,close}:{t:Partial<Table>,close:()=>void}){
 const {s,run}=usePOS(),[v,set]=useState({id:t.id,floor:t.floor||'Floor 1',hall:t.hall||'Main hall',number:t.number||1,seats:t.seats||4})
 const [del,ask]=useState(false)
 return del?<Confirm title="Delete table?" ok="Delete" description={v.hall+' · Table '+v.number} close={()=>ask(false)} submit={()=>run('/tables',{...v,remove:true},'Table deleted',close)}/>:<Dialog title={t.id?'Edit table':'Add table'} close={close} submit={()=>run('/tables',v,'Table saved',close)}>
 {(['floor','hall','number','seats'] as const).map(k=><label key={k}>{k}<input required min={1} type={typeof v[k]==='number'?'number':'text'} list={k} value={v[k]} onChange={e=>set({...v,[k]:typeof v[k]==='number'?+e.target.value:e.target.value})}/><datalist id={k}>{[...new Set(s.tables.map(t=>t[k]))].map(x=><option key={x}>{x}</option>)}</datalist></label>)}
 {t.id&&<button type="button" className="danger" onClick={()=>ask(true)}>Delete table</button>}</Dialog>
}
export function Tables(){
 const {s,go}=usePOS(),[filter,setFilter]=useState(0),[zone,setZone]=useState('All'),[floor,level]=useState(''),[edit,editing]=useState<Partial<Table>>(),[booking,book]=useState<Table>()
 const floors=[...new Set(s.tables.map(t=>t.floor))],active=floors.includes(floor)?floor:floors[0]
 const tables=s.tables.filter(t=>t.floor===active),zones=[...new Set(tables.map(t=>t.hall))]
 const admin=s.actor.role==='Admin',count=s.web.filter(o=>o.status==='PENDING_ACCEPTANCE').length
 return <div className="stack"><Stats value={filter} set={setFilter}/>
 <div className="row wrap"><Tabs value={zone} options={['All',...zones]} change={setZone}/><div className="grow"/>{admin?<button className="primary" onClick={()=>editing({floor:active,number:1+Math.max(0,...tables.map(t=>t.number)),hall:zone==='All'?zones[0]:zone})}>+ Add table</button>:<button onClick={()=>go('/delivery')}><img src="/figma/Delivery.svg" width="24" alt=""/> Delivery {!!count&&<b className="bubble">{count}</b>}</button>}
 <select value={active||''} onChange={e=>{level(e.target.value);setZone('All')}}>{floors.map(n=><option key={n}>{n}</option>)}</select></div>
 {zones.filter(n=>zone==='All'||n===zone).map(hall=>{
 const row=tables.filter(t=>t.hall===hall&&(!filter||status(s,t)===filter))
 return !!row.length&&<section key={hall}><div className="row room"><h3 className="grow">{hall}</h3>{row.length} tables · {row.reduce((a,t)=>a+t.seats,0)} seats</div><div className="seats">{row.map(t=>{
 const k=status(s,t)
 return <button key={t.id} className={'seat s'+k} onClick={()=>admin?editing(t):t.booking?book(t):go('/menu/'+t.id)}><b>Table {t.number}</b><small>{labels[k]}</small><Seat seats={t.seats} k={k}/></button>
 })}</div></section>})}
 {!tables.some(t=>!filter||status(s,t)===filter)&&<Empty>No matching tables</Empty>}
 {edit&&<EditTable t={edit} close={()=>editing(undefined)}/>}
 {booking&&<Book t={booking} close={()=>book(undefined)}/>}</div>
}
function Bill({ticket:t,close}:{ticket:Ticket,close:()=>void}){
 const {s}=usePOS(),a=amounts(t.items,t.service)
 return <Dialog title="Guest bill" width={610} close={close}><div className="paper"><div id="print" style={{width:s.settings.options.paper==='58 mm'?'58mm':'80mm'}}>
 <div className="paperTitle">{s.settings.options.logo&&<strong>UzBite</strong>}<h3>{s.restaurant.name}</h3>GUEST BILL<p>{s.restaurant.addressText}</p>{s.restaurant.phone}</div>
 <hr/>TIN {s.settings.options.tin||'—'}<p>{date(t.opened)} · {time(t.opened)} · Shift {t.shiftId}</p><b>Order #{t.id} · {t.label}</b><p>{t.owner} · {t.guests} guests</p><hr/>
 {t.items.map((i,k)=><section key={k}><div className="row"><b className="grow">{i.name}</b>{i.qty} × {money(i.price)}</div><small>{i.mxik&&'MXIK '+i.mxik} {i.unit} · VAT {i.vat}% · {money(Math.round(i.qty*i.price*i.vat/(100+i.vat)))}</small></section>)}
 <hr/><p>Subtotal <b>{money(a.subtotal)}</b></p><p>Service fee {t.service}% <b>{money(a.fee)}</b></p><p>VAT included <b>{money(a.vat)}</b></p><h3 className="row">TOTAL <b className="grow"/>{sum(t.total)}</h3><hr/>Thank you! See you again.</div></div><button type="button" className="primary" onClick={()=>window.print()}>Print guest bill</button></Dialog>
}
export function Register({tableId}:{tableId?:string}){
 const {s,run,go,busy}=usePOS()
 const t=s.tables.find(t=>t.id===tableId),ticket=t&&s.tickets.find(o=>o.tableId===t.id&&!o.closed)
 const [category,cat]=useState('All'),[search,find]=useState(''),[cart,put]=useState<CartItem[]>([]),[guests,count]=useState(ticket?.guests||1),[tab,setTab]=useState(ticket?(ticket.status==='BILL'?'Bill':'Orders'):'Menu'),[modal,open]=useState(''),[note,comment]=useState(''),[method,pay]=useState('Cash'),[received,receive]=useState(0),[index,select]=useState(0),[target,setTarget]=useState('')
 const cashier=s.actor.role==='Cashier'
 const dish=(id:string)=>s.dishes.find(d=>d.id===id)!
 const items=cart.map(i=>({...i,name:dish(i.id)?.name,price:dish(i.id)?.price||0}))
 function add(id:string,by:number){
 if(!t)return open('table')
 const v=cart.find(i=>i.id===id)
 put(v?cart.map(i=>i.id===id?{...i,qty:i.qty+by}:i).filter(i=>i.qty>0):[...cart,{id,qty:1,note:''}])
 }
 const amount=ticket?.total||0,grand=amounts(ticket?.items||[],ticket?.service||0)
 const close=()=>open('')
 function action(action:string,extra={},after=close){
 void run('/ticket',{action,ticket:ticket?.id,version:ticket?.version,tableId:t?.id,...extra},({send:'Sent to kitchen',bill:'Bill requested',pay:'Payment received',serve:'Marked as served'} as Record<string,string>)[action]||'Order updated',after)
 }
 const opts=s.categories.filter(c=>s.dishes.some(d=>d.categoryId===c.id))
 const list=s.dishes.filter(d=>(category==='All'||opts.find(c=>c.id===d.categoryId)?.name===category)&&[d.name,d.meta.barcode].join(' ').toLowerCase().includes(search.toLowerCase()))
 const split=method==='Split'
 return <div className="cols sale"><section className="stack">
 <Search value={search} set={find} label="Search by dish or barcode…"/><Tabs options={['All',...opts.map(c=>c.name)]} value={category} change={cat}/>
 <div className="products">{list.map(d=>{const qty=cart.find(i=>i.id===d.id)?.qty;return <button key={d.id} className={'product '+(qty?'chosen':'')} disabled={!d.isAvailable} onClick={()=>add(d.id,1)}><img src={dishImg(d.imageUrl)} alt=""/><b>{d.name}</b><small>{opts.find(c=>c.id===d.categoryId)?.name}</small><strong>{sum(d.price)}</strong><em>{d.isAvailable?(qty||'+'):'Sold out'}</em></button>})}</div></section>
 <section className="panel stack receipt">
 <div className="row"><button className="soft icon" onClick={()=>go('/tables')}>←</button><b className="grow">{t?t.hall:'Tables'}</b>
 <button className="flat orange" onClick={()=>open('table')}>{t?'Table '+t.number:'Select a table'}</button>
 {t&&<><Icon name="followers"/><input className="tiny" type="number" min="1" max={t.seats} value={guests} onChange={e=>count(+e.target.value)}/>{ticket&&<button className="soft icon" onClick={()=>open('actions')}>⋮</button>}</>}</div>
 <Tabs value={tab} options={['Menu','Orders','Bill']} change={setTab}/>
 <h3>{tab==='Menu'?'Selected dishes':tab==='Bill'?'Bill details':'Order details'} {ticket&&'#'+ticket.id}</h3>
 {tab==='Menu'?<>
 <div className="linehead"><span>Dish name</span><span>Qty</span><span>Price</span><span>Total</span></div>
 <div className="grow">{items.map(i=><div className="line" key={i.id}><b>{i.name}</b><div className="step"><button onClick={()=>add(i.id,-1)}>−</button>{i.qty}<button onClick={()=>add(i.id,1)}>+</button></div><span>{money(i.price)}</span><b>{money(i.qty*i.price)}</b></div>)}
 {!items.length&&<Empty>{t?'Select a dish on the left':'Select a table to start an order'}</Empty>}</div>
 {note&&<p className="hint">{note}</p>}
 <h3 className="row">Total due<div className="grow"/><b className="orange">{sum(items.reduce((a,i)=>a+i.qty*i.price,0))}</b></h3>
 <button className="primary large" disabled={!items.length||busy||ticket?.status==='BILL'} onClick={()=>action('send',{items:cart,guests,note},()=>{put([]);comment('');setTab('Orders')})}>Send to kitchen</button>
 <div className="grid2"><button className="soft" onClick={()=>open('Note')}>Note</button><button className="soft" onClick={()=>cat(opts.find(c=>c.name==='Extras')?.name||'All')}>Extras</button><button className="soft" disabled={!t||!!ticket} onClick={()=>open('book')}>Reserve</button><button className="danger" onClick={()=>cart.length?put([]):ticket?open('cancel'):go('/tables')}>Cancel order</button></div>
 </>:!ticket?<Empty>No active order</Empty>:<>
 <div className="row"><Badge value={ticket.status}/>{ticket.owner}</div>
 <div className="grow">{ticket.items.map((i,k)=><div className="line" key={k}><b>{i.name}</b><span>{i.qty}</span><span>{money(i.price)}</span><b>{money(i.qty*i.price)} {cashier&&<button className="flat" aria-label="Remove dish" onClick={()=>{select(k);open('remove')}}>×</button>}</b></div>)}</div>
 {ticket.note&&<p className="hint">{ticket.note}</p>}
 {tab==='Orders'?<><button className="primary large" disabled={ticket.status!=='READY'} onClick={()=>action('serve')}>Confirm served</button><button onClick={()=>setTab('Bill')}>Bill</button></>:<>
 <div className="spread">Subtotal<b>{sum(grand.subtotal)}</b></div><div className="spread">Service fee ({ticket.service}%)<b>{sum(grand.fee)}</b></div><h3 className="spread hint">Total due<b>{sum(amount)}</b></h3>
 {cashier&&<><Tabs value={method} options={['Cash','Card','Split','UzQR']} change={v=>{pay(v);receive(0)}}/>
 {(method==='Cash'||split)&&<><label className="spread">{split?'Cash':'Received'}<input type="number" min={0} placeholder={String(amount)} value={received||''} onChange={e=>receive(Number(e.target.value))}/></label><div className="spread">{split?'Card':'Change'}<b>{sum(Math.max(0,split?amount-received:received-amount))}</b></div></>}
 {['Card','UzQR'].includes(method)&&<p>Confirm the payment on your terminal before recording it.</p>}</>}
 <div className="grid2"><button className="good" onClick={()=>open('print')}>Print bill</button>
 {cashier?<button className="primary large" disabled={busy||!['READY','SERVED','BILL'].includes(ticket.status)||method==='Cash'&&received<amount||split&&(received<=0||received>=amount)} onClick={()=>action('pay',{payments:{cash:method==='Cash'?amount:split?received:0,card:method==='Card'?amount:split?amount-received:0,uzqr:method==='UzQR'?amount:0}},()=>go('/tables'))}>Payment</button>:<button className="primary" onClick={()=>action('bill',{},()=>go('/tables'))}>Request payment</button>}</div></>}</>}
 </section>
 {modal==='book'&&t&&<Book t={t} close={close}/>}
 {modal==='print'&&ticket&&<Bill ticket={ticket} close={close}/>}
 {modal==='Note'&&<Dialog title="Order note" close={close} submit={close}><textarea value={note} onChange={e=>comment(e.target.value)}/></Dialog>}
 {modal==='table'&&<Dialog title="Select a table" close={close}><div className="grid2">{s.tables.filter(x=>!x.booking).map(x=><button type="button" key={x.id} onClick={()=>{go('/menu/'+x.id);close()}}>{x.hall} · {x.number}</button>)}</div></Dialog>}
 {modal==='actions'&&<Dialog title="Order actions" close={close}>{['move','assign','cancel'].map((v,i)=><button key={v} type="button" onClick={()=>open(v)}>{['Move to another table','Transfer to waiter','Cancel order'][i]}</button>)}</Dialog>}
 {['move','assign'].includes(modal)&&<Dialog title={modal==='move'?'Move order':'Transfer order'} close={close} submit={()=>action(modal,{target},()=>go('/tables'))}><select required value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select…</option>{modal==='move'?s.tables.filter(x=>status(s,x)===1).map(x=><option value={x.id} key={x.id}>{x.hall} · {x.number}</option>):s.people.filter(p=>p.role==='Waiter').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Dialog>}
 {['cancel','remove'].includes(modal)&&<Confirm title={modal==='cancel'?'Cancel order?':'Remove dish?'} description="Please specify a reason." reason ok="Confirm" close={close} submit={note=>action(modal,{note,index},()=>modal==='cancel'?go('/tables'):close())}/>}
 </div>
}
export function Kitchen(){
 const {s,run}=usePOS()
 const [tab,set]=useState('All')
 const queue=[...s.tickets.filter(t=>!t.closed).map(t=>({id:'T'+t.id,label:t.label,at:t.opened,by:t.owner,channel:'Dine-in',status:t.status,lines:t.items,note:t.note,act:()=>run('/ticket',{ticket:t.id,version:t.version,action:t.status==='NEW'?'start':'ready'},'Order updated')})),
 ...s.web.map(o=>({id:o.id,label:short(o.id),at:o.createdAt,by:s.sales.find(i=>i.id===o.id)?.cashier,channel:o.addressSnapshot.fulfillment==='pickup'?'Pickup':'Delivery',status:o.status==='ACCEPTED'?'NEW':o.status,lines:o.items.map(i=>({name:i.dishName,qty:i.quantity})),note:o.addressSnapshot.comment,act:()=>run('/online',{id:o.id,status:o.status==='ACCEPTED'?'PREPARING':'READY'},'Order updated')}))].filter(o=>tab==='All'||tab===o.channel).sort((a,b)=>+new Date(a.at)- +new Date(b.at))
 return <div className="stack"><Tabs options={['All','Dine-in','Delivery','Pickup']} change={set} value={tab}/><div className="grid3">{['NEW','PREPARING','READY'].map((v,i)=>{
 const orders=queue.filter(o=>o.status===v)
 return <section key={v} className="stack"><h3 className={'spread columnHead '+v}>{['New','In progress','Ready'][i]}<b>{orders.length}</b></h3>{!orders.length&&<Empty>No orders</Empty>}{orders.map(o=><article className="panel stack" key={o.id}><div className="row"><h2>{o.label}</h2>{o.channel!=='Dine-in'&&<span className="bubble">Online</span>}<span className="grow"/>{time(o.at)}</div><p>{o.channel} · {o.by}</p>{o.lines.map((line,k)=><b className="spread divider" key={k}>{line.name}<span>{line.qty}</span></b>)}{o.note&&<p className="hint">{o.note}</p>}{i!==2&&<button className={i?'good':'primary'} onClick={o.act}>{i?'Ready':'Start cooking'}</button>}</article>)}</section>
 })}</div></div>
}
export function History(){
 const {s,run}=usePOS()
 const [filter,set]=useState('All'),[query,find]=useState(''),[show,setShow]=useState<number>(),[refund,setRefund]=useState(false),[amount,change]=useState(0),[reason,setReason]=useState(''),[print,printing]=useState(false),[day,daySet]=useState('')
 const t=s.tickets.find(x=>x.id===show)
 const list=[...s.tickets.filter(t=>t.closed).map(t=>({id:'#'+t.id,at:t.closed!,who:t.owner,label:t.label,status:t.status,total:t.total-t.refund,ticket:t.id,channel:'Dine-in',details:t.items.map(i=>i.name+' × '+i.qty)})),...s.web.filter(o=>['CANCELLED','DELIVERED'].includes(o.status)).map(o=>({id:short(o.id),at:o.updatedAt,who:o.recipientName,label:o.addressSnapshot.fulfillment==='pickup'?'Pickup':'Delivery',status:o.status,total:o.total,ticket:0,channel:'Online',details:o.items.map(i=>i.dishName+' × '+i.quantity)}))].filter(o=>(!day||new Date(o.at).toLocaleDateString('sv-SE')===day)&&(filter==='All'||o.channel===filter||names[o.status]===filter)&&(o.id+o.who+o.label).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>+new Date(b.at)- +new Date(a.at))
 const [web,view]=useState('')
 const info=list.find(o=>o.id===web)
 return <div className="stack"><div className="row wrap"><Tabs options={['All','Dine-in','Online','Paid','Cancelled','Refunded']} value={filter} change={set}/><div className="grow"/><input type="date" value={day} onChange={e=>daySet(e.target.value)}/><Search value={query} set={find}/></div>
 <section className="panel stack"><h3>Order history · {list.length}</h3><div className="scroll"><table><thead><tr>{['Order','Date','Table / type','Name','Total','Status'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{list.map((o,i)=><tr key={i} onClick={()=>o.ticket?setShow(o.ticket):view(o.id)}><td><b>{o.id}</b></td><td>{date(o.at)} · {time(o.at)}</td><td>{o.label}</td><td>{o.who}</td><td>{sum(o.total)}</td><td><Badge value={o.status}/></td></tr>)}</tbody></table></div>{!list.length&&<Empty>No completed orders</Empty>}</section>
 {t&&(print?<Bill ticket={t} close={()=>printing(false)}/>:refund?<Dialog title="Issue refund" ok="Confirm refund" close={()=>setRefund(false)} submit={()=>run('/ticket',{action:'refund',amount,note:reason,ticket:t.id,version:t.version},'Refund recorded',()=>{setRefund(false);setShow(undefined)})}><p>Record the amount returned to the guest.</p><label>Refund amount<input type="number" required min="1" max={t.total-t.refund} value={amount} onChange={e=>change(+e.target.value)}/></label><textarea placeholder="Reason" required value={reason} onChange={e=>setReason(e.target.value)}/></Dialog>:<Dialog title={'Order #'+t.id} close={()=>setShow(undefined)}><b>{t.label} · {t.owner}</b><Badge value={t.status}/>{t.items.map((i,k)=><p className="spread" key={k}>{i.name} × {i.qty}<b>{sum(i.qty*i.price)}</b></p>)}<p>Total · {sum(t.total)} · Refunded {sum(t.refund)}</p><p>{t.reason}</p><button type="button" onClick={()=>printing(true)}>Print bill</button>{s.actor.role==='Admin'&&['PAID','PARTIAL'].includes(t.status)&&<button type="button" className="danger" onClick={()=>{change(t.total-t.refund);setRefund(true)}}>Refund</button>}</Dialog>)}
 {info&&<Dialog close={()=>view('')} title={info.id}><p>{info.label} · {info.who}</p>{info.details.map((v,i)=><b key={i}>{v}</b>)}{sum(info.total)}</Dialog>}</div>
}
