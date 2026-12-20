import {useEffect,useState,useRef,type ReactNode} from 'react'
import {usePOS,Icon,Dialog,Confirm,Tabs,Badge,Empty,Search,sum,date,time,money,type Dish,dishImg} from './ui'
import {mediaError,photosMax,type Recipe} from '../shared/model'
import {searchMxikByCode,searchMxikByName,loadMxikUnits,type MxikOption} from './tasnif'
function useURL(file?:File){const [url,set]=useState('');useEffect(()=>{if(!file){set('');return}let u=URL.createObjectURL(file);set(u);return()=>URL.revokeObjectURL(u)},[file]);return url}
function DishEditor({item,close}:{item?:Dish,close:()=>void}){
 const {s,run,busy,toast}=usePOS(),[photo,setImage]=useState<File>(),preview=useURL(photo),[expanded,expand]=useState(false),[query,find]=useState(''),[options,result]=useState<MxikOption[]>([]),[units,choices]=useState<string[]>([]),[busySearch,searching]=useState(false)
 const [v,set]=useState({name:item?.name||'',price:item?.price||0,isAvailable:item?.isAvailable??true,categoryId:item?.categoryId||s.categories[0]?.id||'',kind:item?.meta.kind||'Dish',mxik:item?.meta.mxik||'',unit:item?.meta.unit||'Portion',barcode:item?.meta.barcode||'',vat:item?.meta.vat??12,stock:item?.meta.stock??null as number|null,marked:item?.meta.marked||false,recipe:item?.meta.recipe||[]})
 const update=(obj:Partial<typeof v>)=>set(prev=>({...prev,...obj}))
 const abort=useRef<AbortController|null>(null)
 useEffect(()=>()=>abort.current?.abort(),[])
 async function lookup(){
 abort.current?.abort();let a=new AbortController();abort.current=a;searching(true)
 try{const matches=/^\d/.test(query)?await searchMxikByCode(query,'','',a.signal):await searchMxikByName(query,a.signal);result(matches);if(!matches.length)toast('No results found in Tasnif')}
 catch{if(!a.signal.aborted)toast('Tasnif unavailable. Enter a 17-digit MXIK manually.')}finally{searching(false)}
 }
 async function choose(m:MxikOption){
 result([]);update({mxik:m.mxikCode,barcode:m.details?.barcode||v.barcode,marked:!!m.details?.markingValue});find(m.name)
 const list=await loadMxikUnits(m.mxikCode,m.details?.packages||[],new AbortController().signal).catch(()=>[])
 choices(list.map(u=>u.name));if(list.length)update({unit:list[0].name})
 }
 function save(){
 const form=new FormData();form.set('data',JSON.stringify({...v,id:item?.id}));if(photo)form.append('photos',photo)
 void run('/dish',form,'Dish saved',close)
 }
 return <Dialog width={820} title={item?'Edit dish':'Add dish'} ok="Save" disabled={busy} close={close} submit={save}>
 <div className="cols dishEdit"><div className="stack">
 <label className="photoSlot">{preview||item?.imageUrl?<img src={preview||dishImg(item!.imageUrl)} alt=""/>:<><Icon name="image" size={42}/>Upload photo<small>One photo up to 5 MB</small></>}
 <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{let f=e.target.files?.[0];if(f&&f.size>photosMax){toast('Photo must be 5 MB or less');return}setImage(f)}}/></label>
 <label className="spread box green">Available to order<input type="checkbox" checked={v.isAvailable} onChange={e=>update({isAvailable:e.target.checked})}/></label></div>
 <div className="stack"><label>Item type</label><Tabs options={['Dish','Extra','By volume']} value={v.kind} change={kind=>update({kind})}/>
 <label>Dish name<input value={v.name} placeholder="E.g. Plov 400 g" required onChange={e=>update({name:e.target.value})}/></label>
 <label>Category<select value={v.categoryId} required onChange={e=>update({categoryId:e.target.value})}>{s.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Price · UZS<input type="number" required min="1" value={v.price||''} placeholder="0" onChange={e=>update({price:+e.target.value})}/></label></div></div>
 <button type="button" className="spread box" onClick={()=>expand(!expanded)}><b>MXIK, VAT and stock</b><span className="orange">{v.mxik||'Set MXIK'} {expanded?'⌃':'⌄'}</span></button>
 {expanded&&<><div className="row"><input className="grow" value={query} onChange={e=>find(e.target.value)} placeholder="Dish name or MXIK"/><button type="button" disabled={busySearch||query.trim().length<2} onClick={lookup}>{busySearch?'Searching…':'Search Tasnif'}</button></div>
 {options.map(m=><button type="button" key={m.mxikCode} onClick={()=>choose(m)}>{m.mxikCode} · {m.name}</button>)}
 <div className="grid2">
 <label>MXIK<input value={v.mxik} pattern="[0-9]{17}" onChange={e=>update({mxik:e.target.value})}/></label><label>Barcode<input value={v.barcode} onChange={e=>update({barcode:e.target.value})}/></label>
 <label>Unit<input list="units" required value={v.unit} onChange={e=>update({unit:e.target.value})}/><datalist id="units">{units.map(u=><option key={u}>{u}</option>)}</datalist></label>
 <label>VAT included, %<input type="number" min="0" max="100" value={v.vat} onChange={e=>update({vat:+e.target.value})}/></label>
 <label>Stock<input placeholder="Unlimited" type="number" min={0} value={v.stock??''} onChange={e=>update({stock:e.target.value===''?null:+e.target.value})}/></label>
 <label>Product marking<input type="checkbox" checked={v.marked} onChange={e=>update({marked:e.target.checked})}/></label></div>
 <div className="spread"><h3>Ingredients</h3><button type="button" onClick={()=>update({recipe:[...v.recipe,{name:'',qty:1,cost:0}]})}>+ Add ingredient</button></div>
 {v.recipe.map((r,i)=><div key={i} className="row">{(['name','qty','cost'] as const).map(k=><label key={k}>{k}<input required type={k==='name'?'text':'number'} step="any" value={r[k]} onChange={e=>update({recipe:v.recipe.map((it,j)=>j===i?{...it,[k]:k==='name'?e.target.value:+e.target.value}:it)})}/></label>)}<button type="button" onClick={()=>update({recipe:v.recipe.filter((_,j)=>j!==i)})}>×</button></div>)}</>}
 </Dialog>
}
export function Menu(){
 const {s,run}=usePOS(),[q,find]=useState(''),[tag,filter]=useState('All'),[action,open]=useState(''),[item,edit]=useState<Dish>(),[name,set]=useState('')
 const list=s.dishes.filter(d=>(tag==='All'||s.categories.find(c=>c.id===d.categoryId)?.name===tag)&&(d.name+d.meta.mxik+d.meta.barcode).toLowerCase().includes(q.toLowerCase()))
 const close=()=>{edit(undefined);open('')}
 return <div className="stack"><div className="row wrap"><div className="grow"><h2>Manage menu</h2><p>Dishes, prices and availability</p></div><button onClick={()=>open('category')}>+ Add category</button><button className="primary" onClick={()=>open('edit')}>Add dish ＋</button></div>
 <div className="spread wrap"><Tabs options={['All',...s.categories.map(c=>c.name)]} value={tag} change={filter}/><Search value={q} set={find} label="Name, MXIK or barcode"/></div><h3>All items · {list.length}</h3>
 <div className="cards">{list.map(d=><article key={d.id} className="dishCard panel"><img className="cover" src={dishImg(d.imageUrl)} alt={d.name} onClick={()=>{edit(d);open('edit')}}/><h3>{d.name}</h3>
 <p>{s.categories.find(c=>c.id===d.categoryId)?.name}</p><b>{sum(d.price)}</b><p>Stock · {d.meta.stock??'Unlimited'}</p>
 <div className="row"><Badge value={d.isAvailable?'Available':'Offline'}/><input type="checkbox" aria-label="Available" checked={d.isAvailable} onChange={()=>run('/dish/status',{id:d.id,available:!d.isAvailable},'Availability updated')}/><div className="grow"/><button className="soft icon" aria-label="Edit dish" onClick={()=>{edit(d);open('edit')}}><Icon name="edit" size={18}/></button><button className="danger icon" aria-label="Delete dish" onClick={()=>{edit(d);open('delete')}}><Icon name="trash" size={18}/></button></div></article>)}</div>
 {action==='edit'&&<DishEditor item={item} close={close}/>}
 {action==='category'&&<Dialog title="Add category" close={close} submit={()=>run('/categories',{name},'Category added',()=>{close();set('')})}><input placeholder="Category name" required value={name} onChange={e=>set(e.target.value)}/></Dialog>}
 {action==='delete'&&item&&<Confirm title="Remove dish from menu?" description={item.name+' will be removed from sale. Past orders keep their details.'} ok="Remove" close={close} submit={()=>run('/dish/status',{id:item.id,archive:true,available:false},'Dish removed',close)}/>}</div>
}
const nutrition=['Calories','Protein','Fat','Carbs']
function MediaSlot({file,i,active,choose,remove,change}:{file?:File,i:number,active:boolean,choose:()=>void,remove:()=>void,change:(v:File[])=>void}){
 const url=useURL(file)
 return <div className={'slot '+(active?'chosen':'')}>{url?<><button className="thumb" onClick={choose}>{i?<img src={url} alt=""/>:<video src={url} muted/>}</button><button className="remove" onClick={remove}>×</button></>:<label><Icon name={i?'plus':'video'}/><input type="file" accept={i?'image/png,image/jpeg,image/webp':'video/mp4,video/webm'} multiple={!!i} onChange={e=>{change(Array.from(e.target.files||[]));e.target.value=''}}/></label>}<small>{i?'Photo '+i:'Video'}</small></div>
}

export function Posts(){
 const {s,run,busy,toast}=usePOS()
 const [dish,set]=useState<Dish>(),[show,pick]=useState(false),[filter,tag]=useState('All'),[q,search]=useState('')
 if(dish)return <Editor d={dish} close={()=>set(undefined)} change={()=>{set(undefined);pick(true)}}/>
 const state=(v:typeof s.posts[number])=>!v.publishedAt?'Drafts':+new Date(v.publishedAt)>Date.now()?'Scheduled':'Published'
 const list=s.posts.filter(p=>(filter==='All'||state(p)===filter)&&p.title.toLowerCase().includes(q.toLowerCase()))
 return <div className="stack"><div className="row"><div className="grow"><h2>Posts</h2><p>Dishes in the feed, views and online orders</p></div><button className="primary" onClick={()=>pick(true)}>+ Create post</button></div>
 <div className="spread wrap"><Tabs options={['All','Published','Scheduled','Drafts']} value={filter} change={tag}/><Search value={q} set={search}/></div>
 <div className="cards">{list.map(p=><article key={p.id} className="panel dishCard"><img alt="" className="cover" src={dishImg(s.dishes.find(d=>d.id===p.dishId)?.imageUrl||'')}/><h3>{p.title}</h3><div className="spread"><Badge value={state(p)}/>{date(p.publishedAt||p.createdAt)}</div><p>Views {p.storefrontPost?._count.views||0} · Orders {p._count.orders}</p><button disabled={busy} onClick={()=>run('/posts/status',{id:p.id,published:state(p)!=='Published'},'Post updated')}>{state(p)==='Published'?'Unpublish':'Publish now'}</button></article>)}</div>
 {!list.length&&<Empty>No posts in this view</Empty>}
 {show&&<Dialog title="Choose a menu item" close={()=>pick(false)}><Search value={q} set={search}/>{s.dishes.filter(d=>d.name.toLowerCase().includes(q.toLowerCase())).map(d=><button type="button" className="row" key={d.id} onClick={()=>{set(d);pick(false);search('')}}><img className="mini" src={dishImg(d.imageUrl)} alt=""/><b className="grow">{d.name}</b>{sum(d.price)}</button>)}</Dialog>}</div>
}
function Editor({d,change,close}:{d:Dish,change:()=>void,close:()=>void}){
 const {s,run,busy,toast}=usePOS(),[video,upload]=useState<File>(),[photos,add]=useState<File[]>([]),[index,view]=useState(0),[warning,warn]=useState(''),[title,rename]=useState(d.name),[caption,describe]=useState(d.description),[weight,weigh]=useState(d.weightGrams||400),[info,edit]=useState([d.caloriesKcal||0,Number(d.proteinGrams),Number(d.fatGrams),Number(d.carbsGrams)]),[more,expand]=useState(false),[timing,choose]=useState('Now'),[dateAt,when]=useState('')
 const files=[video,...photos],url=useURL(files[index]),total=photos.reduce((a,f)=>a+f.size,0),mass=info.slice(1).reduce((a,b)=>a+b,0)
 function update(v:File|undefined,p:File[],i:number){
 const msg=mediaError(v?.size||0,p.map(f=>f.size));warn(msg||'')
 if(!msg){upload(v);add(p);view(i)}
 }
 function save(draft=false){
 if(!video||!title.trim()||!weight)return warn('Add a video, title and portion weight.')
 if(!draft&&timing==='Schedule'&&(!dateAt||new Date(dateAt)<=new Date()))return warn('Select a future date and time.')
 const form=new FormData()
 form.set('data',JSON.stringify({title,caption,dishId:d.id,weightGrams:weight,caloriesKcal:info[0],proteinGrams:info[1],fatGrams:info[2],carbsGrams:info[3],publishAt:draft?null:timing==='Now'?new Date().toISOString():new Date(dateAt).toISOString()}))
 form.append('video',video);photos.forEach(p=>form.append('photos',p))
 void run('/posts',form,draft?'Draft saved':timing==='Now'?'Post published':'Post scheduled',close)
 }
 function slide(dir:number){view((index+dir+files.length)%files.length)}
 const category=s.categories.find(c=>c.id===d.categoryId)?.name
 return <div className="stack"><div className="row"><button onClick={close}>‹</button><h2 className="grow">New post</h2><button disabled={busy||!video} onClick={()=>save(true)}>Save draft</button><button className="primary" disabled={busy||!video||!!warning&&!!mediaError(video?.size||0,photos.map(p=>p.size))} onClick={()=>save()}><Icon name="share" size={18}/>{timing==='Now'?'Publish':'Schedule'}</button></div>
 <div className="editor"><section className="panel stack">
 <div className="row"><img className="mini" src={dishImg(d.imageUrl)} alt=""/><div className="grow"><h3>{d.name}</h3><p>From menu · {sum(d.price)} · {d.meta.stock??'Unlimited'} portions</p></div><button onClick={change}>⌄ Change dish</button></div>
 <div className="spread divider wrap"><h3>Video and photos</h3><small>Video up to 50 MB · Up to 5 photos, 5 MB total · 9:16</small></div>
 <div className="slots">{Array.from({length:6},(_,i)=><MediaSlot i={i} key={i} file={files[i]} active={i===index&&!!files[i]} choose={()=>view(i)} remove={()=>i?update(video,photos.filter((_,n)=>n!==i-1),0):update(undefined,photos,0)} change={f=>i?update(video,[...photos,...f],photos.length+1):update(f[0],photos,0)}/>)}</div>
 <div className="spread"><small className={warning?'warning':'success'}>{warning||((video?'Video '+(video.size/1048576).toFixed(1)+' MB · ':'')+photos.length+' of 5 photos · '+(total/1048576).toFixed(2)+' of 5 MB used')}</small><button className="flat orange" onClick={()=>update(undefined,[],0)}>Replace files</button></div>
 <div className="spread divider"><h3>Nutrition per serving</h3><label><input className="tiny" type="number" value={weight} onChange={e=>weigh(+e.target.value)}/> g serving</label></div>
 <div className="grid4">{nutrition.map((k,i)=><label key={i}>{k} · {i?'g':'kcal'}<input type="number" min="0" value={info[i]||''} placeholder="0" onChange={e=>edit(info.map((v,j)=>i===j?+e.target.value:v))}/></label>)}</div>
 <label className="divider">Title<input value={title} maxLength={80} onChange={e=>rename(e.target.value)}/></label>
 <label>Description<textarea value={caption} maxLength={1000} onChange={e=>describe(e.target.value)}/></label>
 <div className="spread divider bottom wrap">Post timing<Tabs value={timing} change={choose} options={['Now','Schedule']}/>{timing==='Schedule'&&<input type="datetime-local" value={dateAt} onChange={e=>when(e.target.value)}/>}</div></section>
 <section className="panel stack preview"><div className="spread"><h3>Guest preview</h3><small>9:16</small></div>
 <div className="phone"><div className="reel">{url?index?<img src={url} alt={title}/>:<video key={url} src={url} loop muted autoPlay playsInline onClick={e=>{const v=e.currentTarget;v.paused?void v.play():v.pause()}}/>:<div className="placeholder">Add media to preview your post</div>}
 <div className="topFeed"><b>Uz<span>Bite</span></b><strong>For you</strong>Following</div>
 {url&&<>{!more&&<div className="rail"><img src={dishImg(d.imageUrl)} alt=""/><i>+</i><Icon name="heart"/><Icon name="comments"/><Icon name="share"/><span><Icon name="sparkles" size={20}/></span></div>}
 <div className={'details '+(more?'expanded':'')}><strong>{s.restaurant.name} <em>★</em> <span>New</span></strong>
 <div className="spread"><h2>{title}</h2>{more&&<button onClick={()=>expand(false)}>Show less</button>}</div>
 <div className="row"><p>{caption||d.name}</p>{!more&&<button onClick={()=>expand(true)}>More</button>}</div>
 {more&&<><div className="facts">{[['Portion weight',weight+' g'],['Category',category],['Price',sum(d.price)],['Availability',d.isAvailable?'Available to order':'Sold out']].map(([k,v])=><div key={k} className="spread">{k}<b>{v}</b></div>)}</div><strong>Nutrition per serving</strong>
 <div className="rings">{nutrition.map((k,i)=><div key={i}><div style={{background:'conic-gradient('+['#7b5742','#94dcae','#fbd468','#9bc7ff'][i]+' '+(i?info[i]/(mass||1)*100:100)+'%,#393939 0)'}}><b>{info[i]}<small>{i?'g':'kcal'}</small></b></div>{k}</div>)}</div><small>Arcs show each macronutrient’s share by weight.</small></>}
 </div><div className="price"><b>{money(d.price)} <small>UZS</small></b><div>{files.map((_,i)=><button key={i} onClick={()=>view(i)} className={i===index?'dot active':'dot'} aria-label={'Frame '+(i+1)}/>)}</div><strong>Order ＋</strong></div></>}</div>
 <div className="mobileNav">{['home','search','orders','user'].map((name,i)=><div key={i}><Icon name={name} size={22}/>{['Home','Search','Orders','Profile'][i]}</div>)}</div></div>
 <div className="spread controls"><button disabled={files.length<2} onClick={()=>slide(-1)}>‹</button>{url?(index?'Photo '+index:'Video')+' · '+(index+1)+' of '+files.length:'Portrait format 9:16'}<button disabled={files.length<2} onClick={()=>slide(1)}>›</button></div>
 </section></div></div>
}
