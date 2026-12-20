import {useEffect,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import axios from 'axios'
import {yandexPin} from './yandex-pin'
import {type Address,usePOS,Icon,Dialog,Search,Badge,Confirm,Tabs,Empty,Avatar,Logo,error,sum,short,time,http} from './ui'
import {Stats} from './Register'
export function Pin({a}:{a:Address}){
 const [large,show]=useState(false)
 if(!Number.isFinite(a.latitude)||!Number.isFinite(a.longitude))return <p>{a.addressText}</p>
 const point=a.longitude+','+a.latitude
 const frame=<iframe className="map" loading="lazy" title="Yandex Maps" src={'https://yandex.uz/map-widget/v1/?ll='+encodeURIComponent(point)+'&z=17&pt='+encodeURIComponent(point+',pm2rdm')}/>
 return <><div className="row"><Icon name="location" size={18}/><button className="flat" onClick={()=>show(true)}>{[a.addressText,a.entrance&&'Entrance '+a.entrance,a.floor&&'Floor '+a.floor,a.apartment&&'Apt '+a.apartment].filter(Boolean).join(', ')}</button></div><div className="mapBox">{frame}<a className="mapLink" href={yandexPin(a)} target="_blank" rel="noreferrer">↗ Yandex Maps</a></div>
 {large&&<Dialog title="Customer location" close={()=>show(false)} width={860}>{frame}<p>{point}</p><a href={yandexPin(a)} target="_blank" rel="noreferrer">Open in Yandex Maps ↗</a></Dialog>}</>
}
export function Delivery({selected}:{selected?:string}){
 const {s,run,go}=usePOS(),[filter,set]=useState('All'),[q,find]=useState(''),[status,choose]=useState('All statuses'),[modal,open]=useState(''),[minutes,prep]=useState(s.settings.options.prep||20),[mode,change]=useState('Specific courier'),[courier,select]=useState(''),[search,searchBy]=useState(''),[paid,mark]=useState(false),[code,enter]=useState(''),[receipt,setReceipt]=useState('')
 useEffect(()=>{mark(false);open('');select('');enter('');setReceipt('')},[selected])
 const orders=s.web.filter(o=>!['DELIVERED','CANCELLED'].includes(o.status)),list=orders.filter(o=>(filter==='All'||(filter==='Pickup')===(o.addressSnapshot.fulfillment==='pickup'))&&(status==='All statuses'||status===o.status)&&(short(o.id)+o.recipientName+o.recipientPhone).toLowerCase().includes(q.toLowerCase()))
 const order=list.find(o=>o.id===selected)||list[0],who=order?.id
 const dispatch=s.dispatch.find(d=>d.id===who),rider=s.couriers.find(c=>c.id===dispatch?.courier)
 const pickup=order?.addressSnapshot.fulfillment==='pickup',card=order?.payment?.method==='CARD',due=order?.payment?.status!=='PAID'
 const cashier=s.actor.role==='Cashier'
 const couriers=s.couriers.filter(c=>c.store&&!c.expires&&(c.name+c.phone).toLowerCase().includes(search.toLowerCase()))
 const available=(id:string)=>s.couriers.find(c=>c.id===id)?.available&&!s.dispatch.some(d=>d.courier===id)
 const next=(status:string,reason?:string)=>run('/online',{id:who,status,minutes,reason,paid,confirm:status==='DELIVERING'?rider?.id:pickup?code.toLowerCase()||undefined:undefined},'Order updated',()=>{mark(false);open('')})
 const close=()=>open('')
 async function showReceipt(){try{const r=await http.get('/orders/'+who+'/receipt',{responseType:'blob'});setReceipt(URL.createObjectURL(r.data));open('receipt')}catch{open('missing')}}
 return <div className="stack"><Stats set={()=>go('/tables')}/><div className="row"><Tabs options={['All','By courier','Pickup']} value={filter} change={set}/><div className="grow"/><button className="primary" onClick={()=>go('/tables')}><Icon name="delivery"/>Delivery · {orders.length}</button><button onClick={()=>go('/tables')}>Back to tables</button></div>
 <div className="cols"><div className="panel stack"><div className="row wrap"><h3 className="grow">Online orders</h3><Search value={q} set={find}/><select onChange={e=>choose(e.target.value)}><option>All statuses</option>{[...new Set(orders.map(o=>o.status))].map(v=><option key={v} value={v}>{v.toLowerCase().replace('_',' ')}</option>)}</select></div>
 <div className="scroll"><table><thead><tr>{['Order','Customer','Amount','Time','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{list.map(o=><tr key={o.id} className={o.id===who?'current':''} onClick={()=>go('/delivery/'+o.id)}><td><b>{short(o.id)}</b><small>{o.addressSnapshot.fulfillment==='pickup'?'Pickup':'Delivery'}</small></td><td>{o.recipientName}</td><td>{moneyText(o.total)}</td><td>{time(o.createdAt)}</td><td><Badge value={o.status}/></td></tr>)}</tbody></table></div>
 {!list.length&&<Empty>Waiting for online orders</Empty>}<div className="spread bottom">{list.length} orders<button className="soft" onClick={()=>go('/history')}>History</button></div></div>
 {!order?<div className="panel"><Empty>Select an order</Empty></div>:<div className="panel stack tight"><div className="spread"><h3>Order {short(who)}</h3><Badge value={order.status}/></div>
 <div className="row divider"><Avatar name={order.recipientName}/><div className="grow"><b>{order.recipientName}</b><small>{order.recipientPhone}</small></div><a href={'tel:'+order.recipientPhone}>Call</a></div>
 {pickup?<b>Pickup · {s.restaurant.addressText}</b>:<Pin a={order.addressSnapshot}/>}
 <div className="linehead"><b>Dish name</b><b>Qty</b><b>Price</b><b>Total</b></div>
 {order.items.map(i=><div className="line" key={i.id}><span>{i.dishName}</span><b>{i.quantity}</b><span>{moneyText(i.unitPrice)}</span><b>{moneyText(Number(i.unitPrice)*i.quantity)}</b></div>)}
 {order.addressSnapshot.comment&&<p className="hint">{order.addressSnapshot.comment}</p>}
 {order.status==='PENDING_ACCEPTANCE'&&<div className="spread">Prep time<Tabs options={['15 min','20 min','30 min']} value={minutes+' min'} change={v=>prep(parseInt(v))}/></div>}
 {dispatch&&<div className="soft box"><div className="row"><b className="grow">{rider?.name||'Waiting for a courier'}</b><Badge value={dispatch.state}/></div>{rider&&<a href={'tel:'+rider.phone}>{rider.phone} · {rider.transport}</a>}{cashier&&order.status==='READY'&&<button className="flat" onClick={()=>run('/dispatch',{id:who,mode:'cancel'},'Assignment cancelled')}>Change courier</button>}</div>}
 <div className="spread bottom">Payment<b>{card?'Card':'Cash'} · {due?'Payment due':'Paid'}</b></div>
 <div className="hint spread"><strong>Total</strong><strong>{sum(order.total)}</strong></div>
 {cashier&&order.status==='PENDING_ACCEPTANCE'&&card&&due&&<><button onClick={showReceipt}>View transfer receipt</button><label><input type="checkbox" checked={paid} onChange={e=>mark(e.target.checked)}/>Bank transfer verified</label></>}
 {cashier&&order.status==='PENDING_ACCEPTANCE'&&<div className="grid2"><button className="danger" onClick={()=>open('decline')}>Decline</button><button className="primary large" disabled={card&&due&&!paid} onClick={()=>next('ACCEPTED')}>Accept</button></div>}
 {cashier&&order.status==='ACCEPTED'&&<button className="primary large" onClick={()=>next('PREPARING')}>Send to kitchen</button>}
 {order.status==='READY'&&(pickup?<button className="primary large" onClick={()=>open('pickup')}>Verify pickup</button>:cashier&&!dispatch?<button className="primary large" onClick={()=>open('assign')}>Assign courier</button>:cashier&&rider&&<button className="primary large" onClick={()=>open('handoff')}>Hand to courier</button>)}
 {cashier&&order.status==='DELIVERING'&&<button className="primary" onClick={()=>open('complete')}>Confirm delivery</button>}
 </div>}</div>
 {modal==='decline'&&<Confirm title="Decline order" description={short(who)} ok="Decline" reason close={close} submit={v=>next('CANCELLED',v)}/>}
 {modal==='assign'&&<Dialog title="Assign courier" width={754} close={close} ok={mode==='Specific courier'?'Choose courier':'Send offer'} disabled={mode==='Specific courier'&&(!courier||!available(courier))} submit={()=>run('/dispatch',{id:who,mode:mode==='Specific courier'?'specific':mode==='Open search'?'network':'team',courier:courier||undefined},'Dispatch updated',close)}>
 <p>{short(who)} · Delivery · {sum(order.total)}</p><Tabs value={mode} change={change} options={['Specific courier','All in-house couriers','Open search']}/>
 {mode==='Specific courier'?<><Search value={search} set={searchBy} label="Name or phone"/>{couriers.map(c=><button type="button" key={c.id} className={'row option '+(courier===c.id?'current':'')} disabled={!available(c.id)} onClick={()=>select(c.id)}><Avatar name={c.name}/><div className="grow">{c.name}<small>{c.phone} · {c.transport}</small></div><Badge value={available(c.id)?'Available':!c.available?'Offline':'Delivering'}/></button>)}{!couriers.length&&<Empty>No connected couriers</Empty>}</>:<p>{mode==='Open search'?'Offer this delivery to independent couriers in the network.':'All available restaurant couriers can respond. The first response reserves the order.'}</p>}
 <p className="box soft">Only the assigned courier receives the customer’s phone, map pin and notes after handoff.</p></Dialog>}
 {modal==='handoff'&&rider&&<Confirm title="Confirm handoff" description={short(who)+' · '+rider.name+' · '+rider.phone} ok="Hand to courier" close={close} submit={()=>next('DELIVERING')}/>}
 {(modal==='pickup'||modal==='complete')&&<Dialog title={pickup?'Verify pickup':'Complete delivery'} close={close} disabled={due&&!paid} ok="Confirm" submit={()=>next('DELIVERED')}>{pickup&&<input required value={code} onChange={e=>enter(e.target.value.replace('#',''))} placeholder="Customer’s order number"/>}{due&&<label><input type="checkbox" checked={paid} onChange={e=>mark(e.target.checked)}/>Collected {sum(order.total)}</label>}</Dialog>}
 {modal==='receipt'&&<Dialog title="Transfer receipt" close={()=>{URL.revokeObjectURL(receipt);close()}}><img src={receipt} alt="Payment receipt"/></Dialog>}
 {modal==='missing'&&<Dialog title="Receipt unavailable" close={close}>Check the customer’s payment directly.</Dialog>}
 </div>
}
function moneyText(v:unknown){return Number(v).toLocaleString('en-US')}

type Assignment={id:string,state:string,total:string,restaurant:string,from:string,address?:Address,phone?:string,recipient?:string,paid?:boolean,items?:{dishName:string,quantity:number}[]}
export function Driver(){
 const [session,save]=useState(sessionStorage.getItem('driver')||''),[mode,set]=useState('Sign in'),[message,show]=useState('')
 const headers={Authorization:'Bearer '+session}
 const {data,refetch}=useQuery({queryKey:['driver',session],queryFn:async()=>(await axios.get<{driver:{available:boolean,name:string},orders:Assignment[]}>('/api/driver',{headers})).data,enabled:!!session,refetchInterval:3000})
 async function act(path:string,input:unknown){
 try{const r=await axios.post('/api/'+path,input,{headers})
 if(r.data.token){sessionStorage.setItem('driver',r.data.token);save(r.data.token)}else await refetch()
 show('')}catch(e){show(error(e))}
 }
 return <main className="driver"><section className="panel stack"><h2>UzBite · Courier</h2>
 {session?<><div className="spread"><b>{data?.driver.name}</b><button onClick={()=>{sessionStorage.removeItem('driver');save('')}}>Sign out</button></div>
 <button className="primary" onClick={()=>act('driver/availability',{available:!data?.driver.available})}>{data?.driver.available?'Available · Go offline':'Go online'}</button>
 {data?.orders.map(o=><article className="stack box" key={o.id}><h3>{o.restaurant} {short(o.id)}</h3><p>{o.from} · {sum(o.total)}</p>
 {o.state==='SEARCHING'?<button className="primary" onClick={()=>act('driver/respond',{id:o.id})}>Accept delivery</button>:o.address?<><a href={'tel:'+o.phone}>{o.recipient} · {o.phone}</a><Pin a={o.address}/><p>{o.address.comment}</p>{o.items?.map((i,k)=><p key={k}>{i.dishName} × {i.quantity}</p>)}<button className="good" onClick={()=>act('online',{id:o.id,status:'DELIVERED',paid:true})}>{o.paid?'Delivered':'Cash collected · Delivered'}</button></>:<p>Waiting for cashier handoff</p>}</article>)}
 {!data?.orders.length&&<Empty>No active deliveries</Empty>}</>:<form className="stack" onSubmit={e=>{e.preventDefault();void act('driver/session',{mode:mode==='Sign in'?'login':mode==='Join restaurant'?'join':'network',...Object.fromEntries(new FormData(e.currentTarget))})}}>
 <Tabs options={['Sign in','Join restaurant','Independent']} value={mode} change={set}/>
 {mode==='Independent'&&<><input name="name" placeholder="Full name" required/><input name="transport" placeholder="Vehicle" required/></>}
 {mode==='Join restaurant'&&<input name="code" placeholder="Restaurant invite code" required/>}
 <input name="phone" type="tel" placeholder="+998…" required/><input name="password" type="password" placeholder="Password · at least 8 characters" minLength={8} required/>
 <button className="primary">{mode}</button></form>}
 {message&&<p className="warning">{message}</p>}</section></main>
}
