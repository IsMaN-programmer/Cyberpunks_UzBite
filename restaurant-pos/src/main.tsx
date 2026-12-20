import {StrictMode,useEffect,useState,useRef,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query'
import {BrowserRouter,Navigate,useLocation,useNavigate} from 'react-router-dom'
import {Ctx,Logo,Icon,http,error,type Data,type Run,Dialog,Confirm,time,date,short} from './ui'
import {Tables,Register,History,Kitchen} from './Register'
import {Delivery,Driver} from './Delivery'
import {Dashboard,Management,Settings,Assistant} from './Admin'
import {Menu,Posts} from './Menu'
import './styles.css'
const qc=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:true}}})
function Login({onLogin}:{onLogin:()=>void}){
 const [pin,set]=useState(''),[warning,warn]=useState(''),[pending,wait]=useState(false),[bg,setBg]=useState(0)
 const backgrounds=[55,68,67,70,71,56,63,65]
 async function send(code:string){
 if(pending||code.length<4)return
 wait(true)
 try{const r=await http.post('/login',{pin:code});sessionStorage.setItem('pos.session',r.data.token);onLogin()}
 catch(e){warn(error(e));set('')}finally{wait(false)}
 }
 function key(k:string){
 if(pending)return
 if(k==='Enter')return void send(pin)
 if(k==='C'||k==='Escape')set('')
 else if(k==='Backspace')set(pin.slice(0,-1))
 else if(/^\d$/.test(k)&&pin.length<6){set(pin+k);warn('');if(pin.length===5)void send(pin+k)}
 }
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if(e.key==='Enter')e.preventDefault();key(e.key)};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)})
 return <main className="login" style={{backgroundImage:'url(/pos-design/pin-background-'+backgrounds[bg]+'.png)'}}><div className="glass"><Logo/><h1>Sign in</h1><p>{warning||'Enter your PIN'}</p>
 <div className="digits">{Array.from({length:6},(_,i)=><span key={i} className={i===pin.length?'focus':''}>{pin[i]?'●':''}</span>)}</div>
 <div className="keys">{'123456789C0'.split('').concat('Backspace').map(k=><button key={k} onClick={()=>key(k)} aria-label={k}>{k==='Backspace'?'⌫':k}</button>)}</div>
 <button className="primary enter" disabled={pending||pin.length<4} onClick={()=>send(pin)}>{pending?'Signing in…':'Sign in'}</button></div><button className="palette" onClick={()=>setBg((bg+1)%8)} aria-label="Change background"><Icon name="image"/></button></main>
}
const menus:Record<string,string[]>={Admin:['Home','Tables','Menu','History','Roles','Shift','Couriers','Settings','Customers','Analytics','Posts','AI assistant'],Cashier:['Tables','Menu','History'],Waiter:['Tables','Menu','History'],Chef:['Kitchen']}
const nav:Record<string,string>={Home:'dashboard',Tables:'tables',Menu:'menu',History:'history',Roles:'roles',Shift:'shift',Settings:'settings'}
function Clock(){const [now,set]=useState(new Date());useEffect(()=>{let h=setInterval(()=>set(new Date()),1000);return()=>clearInterval(h)},[]);return <div className="clock"><b>{now.toLocaleTimeString('en-GB')}</b><small>{now.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</small></div>}
const route=(v:string)=>'/'+v.toLowerCase().replaceAll(' ','-')
function Shell(){
 const go=useNavigate(),loc=useLocation(),[logged,set]=useState(!!sessionStorage.getItem('pos.session')),[notice,toast]=useState(''),[profile,showProfile]=useState(false),[more,expand]=useState(false),[cash,setCash]=useState(0),[close,setClose]=useState(false),[busy,working]=useState(false),[incoming,alert]=useState(''),[language,setLanguage]=useState(false)
 const mutex=useRef(false),seen=useRef(new Set<string>())
 const state=useQuery({queryKey:['pos'],queryFn:async()=>(await http.get<Data>('/state')).data,enabled:logged,refetchInterval:3000})
 const s=state.data
 function lock(){sessionStorage.removeItem('pos.session');set(false);qc.clear();showProfile(false);setClose(false);alert('');seen.current.clear();go('/')}
 useEffect(()=>{if((state.error as any)?.response?.status===401)lock()},[state.error])
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>toast(''),2800);return()=>clearTimeout(t)},[notice])
 useEffect(()=>{if(!s||s.actor.role!=='Cashier'||s.shifts[0]?.closed!==null||incoming)return
 const fresh=s.web.find(o=>o.status==='PENDING_ACCEPTANCE'&&!seen.current.has(o.id))
 if(fresh){seen.current.add(fresh.id);alert(fresh.id)
 if(s.settings.options.sound!==false)try{const a=new AudioContext(),tone=a.createOscillator(),gain=a.createGain();tone.frequency.value=680;gain.gain.value=.06;tone.connect(gain).connect(a.destination);tone.start();tone.stop(a.currentTime+.26);tone.onended=()=>void a.close()}catch{}}
 },[s,incoming])
 const run:Run=async(path,body,msg,done)=>{
 if(mutex.current)return;mutex.current=true;working(true)
 try{const {data}=await http.post(path,body,{timeout:90000});await qc.invalidateQueries({queryKey:['pos']});if(msg)toast(msg);done?.(data)}
 catch(e){toast(error(e));if((e as any).response?.status===401)lock();else void state.refetch()}
 finally{working(false);mutex.current=false}
 }
 if(!logged)return <Login onLogin={()=>{set(true);go('/')}}/>
 if(!s)return <main className="center"><h2>{state.error?error(state.error):'Opening register…'}</h2><button onClick={()=>void state.refetch()}>Retry</button><button onClick={lock}>Sign out</button></main>
 const role=s.actor.role,links=menus[role],active=s.shifts[0]?.closed===null,full=role==='Admin'
 const requested=loc.pathname.split('/')[1],tab=links.find(t=>route(t)==='/'+requested)||(requested==='delivery'&&['Waiter','Cashier'].includes(role)?'Tables':links[0])
 const sub=loc.pathname.split('/')[2]
 const screen=()=>{switch(tab){
 case 'Home':return <Dashboard/>
 case 'Tables':return requested==='delivery'?<Delivery selected={sub}/>:<Tables/>
 case 'Menu':return full?<Menu/>:<Register tableId={sub}/>
 case 'History':return <History/>
 case 'Kitchen':return <Kitchen/>
 case 'Settings':return <Settings/>
 case 'Posts':return <Posts/>
 case 'Analytics':return <Dashboard analytics/>
 case 'AI assistant':return <Assistant/>
 default:return <Management key={tab} tab={tab}/>
 }}
 const list=full?(more||(!['Home','Tables','History','Roles','Shift','Couriers'].includes(tab)&&!['Settings','Menu'].includes(tab))?['Home','Menu','History','Customers','Analytics','Posts','AI assistant','Settings']:links.slice(0,8)):links
 const order=s.web.find(x=>x.id===incoming&&x.status==='PENDING_ACCEPTANCE')
 return <Ctx.Provider value={{s,run,busy,toast,lock}}><div className="shell">
 <aside><Logo/><nav>{list.map(v=><button key={v} className={v===tab?'primary':''} onClick={()=>{go(route(v));showProfile(false)}}>{nav[v]?<img src={'/admin-design/nav-'+nav[v]+'.svg'} alt=""/>:<Icon name={({Couriers:'bicycle',Customers:'followers',Analytics:'listView',Posts:'video','AI assistant':'sparkles',Kitchen:'dish'} as Record<string,string>)[v]} size={35}/>}{v}</button>)}</nav>
 {full&&<button className="more" aria-label="More sections" onClick={()=>{if(list.includes('Posts')){expand(false);if(!links.slice(0,8).includes(tab))go('/home')}else expand(true)}}>{list.includes('Posts')?'⌃':'⌄'}</button>}
 <button className="lock" onClick={lock}><Icon name="lock" size={19}/> Lock</button></aside>
 <section className="main"><header><h1 className="grow">{tab}</h1>{state.isError&&<span className="warning">Reconnecting…</span>}<Clock/><button className="profile" onClick={()=>showProfile(!profile)}><span className="avatar"><Icon name="user"/></span><div><b>{s.actor.name.toUpperCase()}</b><small>{role}</small></div></button></header>
 {profile&&<div className="profileMenu panel stack"><button className="icon right" onClick={()=>showProfile(false)}>✕</button><span className="avatar"><Icon name="user"/></span><b>{s.actor.name}</b><button className="soft" onClick={()=>setLanguage(!language)}>Language · English</button>{language&&<p>English ✓</p>}
 {role==='Cashier'&&active&&<button className="primary" onClick={()=>{setCash(0);setClose(true);showProfile(false)}}>End shift</button>}<button className="dark" onClick={lock}>Sign out</button></div>}
 <main className="content" key={tab}>{screen()}</main></section></div>
 {role==='Cashier'&&(!active||close)&&<Dialog title={active?'End shift':'Open shift'} ok={active?'Close shift':'Open shift'} close={()=>active?setClose(false):lock()} submit={()=>run('/shift',{action:active?'close':'open',amount:cash},active?'Shift closed':'Shift opened',()=>{setClose(false);if(active)lock()})}><label>{active?'Closing cash':'Opening cash'} · UZS<input type="number" min="0" required value={cash} onChange={e=>setCash(+e.target.value)}/></label></Dialog>}
 {order&&<Confirm title={'New online order '+short(order.id)} description={order.recipientName+' · '+order.items.map(i=>i.dishName+' × '+i.quantity).join(', ')} close={()=>alert('')} ok="View order" submit={()=>{alert('');go('/delivery/'+order.id)}}/>}
 {notice&&<div className="toast" role="status">{notice}</div>}</Ctx.Provider>
}
function App(){const path=useLocation().pathname;return path.startsWith('/courier/')||path==='/courier'?<Driver/>:<Shell/>}
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={qc}><BrowserRouter><App/></BrowserRouter></QueryClientProvider></StrictMode>)
