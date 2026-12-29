
// Older embedded browsers may lack replaceChildren.
function replaceContent(node,...children){
 if(node.replaceChildren)node.replaceChildren(...children)
 else{node.textContent='';node.append(...children)}
}
const el=id=>document.getElementById(id), main=document.querySelector('main')
let use24=false,data={},day='',last='',pastMode=0,today=[],tomorrow=[],empty='',nextChange=0,previous=0,chosenTheme=0,dimAtNight=true,signInLost=false,soonFor=15*60000,scale=1
let focusOnly=false,previewTomorrow=false
const staleAfter=5*60000,askAfter=24*3600000
const fmt=(d,options)=>d.toLocaleDateString('en-GB',options)
const hour=d=>(use24?('0'+d.getHours()).slice(-2):(d.getHours()%12||12))+':'+('0'+d.getMinutes()).slice(-2)
const period=d=>use24?'':d.getHours()<12?'am':'pm'
function text(parent,tag,value,cls){
 const n=document.createElement(tag);n.textContent=value;n.className=cls||'';parent.appendChild(n);return n
}
function tick(now=new Date(),independent=false){
 const changed=render(now)
 if(changed||!layoutComplete||+now>=nextChange||+now<previous){
  layoutComplete=false
  layout(+now)
  layoutComplete=true
 }
 showTurn(+now)
 previous=+now
 if(independent){clockAt=+now;clockBeat++}
}
let calendarLabels=[],hideIdentity=false
function calendarBadge(name,slot){
 const badge=document.createElement('span')
 badge.className='source';badge.dataset.slot=slot;badge.textContent=name
 return badge
}
function addRow([a,b,all,title,note,slot=0,uid,slots=[slot]],i,base){
   const row=document.createElement('article'),t=new Date(a)
   row.dataset.start=a
   row.dataset.id=i+':'+a
   const before=!all&&t.toDateString()!==base.toDateString()
   text(row,'div',all?'All day':before?'Continues':hour(t)+(use24?'':' '+period(t)),'when')
   const box=text(row,'section','')
   if(!hideIdentity&&calendarLabels.length>1)for(const source of slots)box.append(calendarBadge(calendarLabels[source],source))
   text(box,'div',title||'Appointment')
   if(note)text(box,'p',note)
   return row
}
// A start time that has gone by looks wrong on what is happening now, so say when it ends instead.
function until(end,now){
 const e=new Date(end),n=new Date(now),day=k=>+new Date(n.getFullYear(),n.getMonth(),n.getDate()+k)
 if(end<day(1))return 'until '+hour(e)+(use24?'':' '+period(e))
 if(end===day(1))return 'until midnight'
 if(end<=day(2))return 'until tomorrow'
 return 'until '+fmt(e,end<day(7)?{weekday:'long'}:{day:'numeric',month:'short'})
}
// Multiple all-day events share one row, so that they are all seen.
function groupAllDay(rows){
 const group=document.createElement('article');group.className='group'
 group.dataset.id='all';group.dataset.count=rows.length
 text(group,'div','All day','when')
 const box=text(group,'section','')
 for(const row of rows){
   const item=text(box,'div',row.querySelector('section div').textContent)
   item.prepend(...[...row.querySelectorAll('.source')].map(b=>b.cloneNode(true)))
   const note=row.querySelector('p')
   if(note)item.append(note.cloneNode(true))
 }
 return group
}
// When they cannot all fit, they take turns in one row. Normally nobody can scroll, so none may stay hidden.
const turnEvery=8000
function takeTurns(rows){
 const turns=text(main,'article','','turns')
 turns.dataset.id='all';turns.dataset.count=rows.length
 const when=text(turns,'div','All day','when'),dots=text(when,'span','','dots'),box=text(turns,'section','')
 for(const row of rows){
  text(dots,'i','')
  const item=text(box,'div','','turn')
  item.append(...row.querySelector('section').cloneNode(true).childNodes)
 }
 return turns
}
function showTurn(now){
 const items=main.querySelectorAll('.turn'),dots=main.querySelectorAll('.dots i')
 const shown=Math.floor(now/turnEvery)%items.length
 items.forEach((item,i)=>{item.classList.toggle('on',i===shown);dots[i].classList.toggle('on',i===shown)})
}
// Leaves room for the line saying how many more there are.
function fits(node){
 el('more').textContent='1 more today';el('more').hidden=false
 const ok=node.getBoundingClientRect().bottom<=main.getBoundingClientRect().bottom+1
 el('more').hidden=true
 return ok
}
// The chosen size is the largest to use. Step down until what is on now and next can be read in full.
function layout(now){
 document.body.classList.toggle('busyDay',today.length>=3)
 document.body.classList.remove('plansFirst')
 const steps=[1.38,1.3,1.24,1.18,1.12,1.06,1,.93,.86].filter(s=>s<=scale)
 const room=steps.map(s=>s>=Math.min(1,scale)?tryScale(s,now):-1)
 let best=room.indexOf(3)
 if(best<0)best=room.indexOf(2)
 if(best<0)best=room.indexOf(1)
 if(best<0)best=steps.findIndex(s=>tryScale(s,now)>0)
 tryScale(steps[best<0?steps.length-1:best],now,true)
}
function tryScale(s,now,final){
 document.body.style.setProperty('--scale',s)
 document.body.classList.toggle('stacked',s>1.1)
 return arrange(now,final)
}
// Returns 3 if what is on now, next and the all-day row fit, 2 if only now and next do, 1 if only the first does, 0 if not even that.
// A pair is one layout unit, but each appointment keeps its own time, notes and state.
function timeBlocks(rows,wide){
 if(!wide)return rows
 const blocks=[]
 for(let i=0;i<rows.length;i++){
   const a=rows[i],b=rows[i+1]
   if(b&&a.dataset.start===b.dataset.start){
     const pair=document.createElement('div')
     pair.className='pair';pair.append(a,b);blocks.push(pair);i++
   }else blocks.push(a)
 }
 return blocks
}
function arrange(now,final,allowPairs=true){
 main.classList.remove('dense','essentials')
 nextChange=Infinity
 replaceContent(main)
 main.style.flex=el('more').style.flex='';el('more').hidden=true
 const done=[],allDay=[],active=[],upcoming=[],clock=new Date(now)
 for(const [i,event] of today.entries()){
   const [a,b,all]=event
   const row=addRow(event,i,clock)
   if(all){allDay.push(row);continue}
   const end=Math.max(a,b)
   if(end<=now){
     done.push(row);row.classList.add('past')
     const said=text(row,'span','Finished: ','sr');row.prepend(said)
   }else if(a>now){
     upcoming.push([row,a]);nextChange=Math.min(nextChange,a-soonFor>now?a-soonFor:a)
   }else{
     active.push([row,end]);nextChange=Math.min(nextChange,end)
   }
 }
 active.forEach(([row,end])=>{
   const when=row.querySelector('.when')
   row.classList.add('current');when.textContent='Now';text(when,'span',until(end,now),'until')
 })
 if(upcoming.length){
   const first=upcoming[0][1]
   upcoming.filter(([,a])=>a===first).forEach(([row])=>{
   row.classList.add('next')
   // One thing always stands out: what is on now, or else what is coming. About to start stands out regardless.
   const near=soonFor>0&&first-now<=soonFor
   if(!active.length||near)row.classList.add('soon')
   if(near){row.classList.add('near');text(row.querySelector('.when'),'span','Soon','until')}
 })
 }
 // Keep starts within an hour of the next appointment together, without changing Soon.
 const isNext=([row])=>row.classList.contains('next')
 const first=[...active,...upcoming.filter(isNext)].map(([row])=>row)
 const metrics=getComputedStyle(main)
 const width=main.clientWidth-parseFloat(metrics.paddingLeft)-parseFloat(metrics.paddingRight)
 const wide=allowPairs&&width>=Math.max(400,14*parseFloat(metrics.fontSize))
 const priority=timeBlocks(first,wide)
 const cutoff=upcoming.length?upcoming[0][1]+3600000:0
 const later=upcoming.filter(u=>!isNext(u))
 const nearby=timeBlocks(later.filter(([,a])=>a<=cutoff).map(([row])=>row),wide)
 const distant=timeBlocks(later.filter(([,a])=>a>cutoff).map(([row])=>row),wide)
 const finished=timeBlocks(done,wide)
 later.forEach(([row])=>row.classList.add('later'))
 const group=allDay.length>1&&groupAllDay(allDay)
 let turns=null
 main.append(...priority,...nearby,...distant,...(group?[group]:allDay),...finished)
 if(!today.length)text(main,'div',empty).id='message'
 if(focusOnly&&first.length)replaceContent(main,...priority)
 const showTomorrow=previewTomorrow&&!active.length&&!upcoming.length&&tomorrow.length>0
 const overflow=()=>main.scrollHeight>main.clientHeight+1
 const addTomorrow=()=>{
   if(!showTomorrow)return
   const next=new Date(clock.getFullYear(),clock.getMonth(),clock.getDate()+1)
   text(main,'h3','Tomorrow, '+fmt(next,{weekday:'long'}),'tomorrow')
   const rows=tomorrow.map((event,i)=>{const row=addRow(event,'t'+i,next);row.classList.add('later');return row})
   main.append(...rows.filter((_,i)=>tomorrow[i][2]),...timeBlocks(rows.filter((_,i)=>!tomorrow[i][2]),wide))
 }
 addTomorrow()
 if(focusOnly||pastMode===1||(pastMode===0&&overflow())){
   finished.forEach(row=>row.hidden=true)
   if(done.length&&done.length===today.length){
     const line=document.createElement('div')
     line.id='message';line.textContent=staleSince(now)?'No more saved plans for today':'No more plans for today'
     main.prepend(line)
   }
 }
 const pin=priority[0]
 // Give all-day reminders a slot before distant plans on crowded days.
 if(allDay.length&&(group||allDay[0]).isConnected&&overflow()){
   const reminder=group||allDay[0]
   if(distant.length)distant[0].before(reminder)
   if(group&&overflow()&&!fits(group)){
     turns=takeTurns(allDay)
     group.replaceWith(turns)
   }
 }
 let level=3
 if(pin&&overflow()){
   if(!fits(priority[priority.length-1]))main.prepend(...priority)
   level=fits(priority[priority.length-1])?!turns||fits(turns)?3:2:fits(pin)?1:0
   if(level<2&&first.length>1){
     // Fit the urgent titles together before spending space on notes.
     if(!matchMedia('(orientation:landscape)').matches&&el('weatherView')?.parentElement===el('side'))
       document.body.classList.add('plansFirst')
     main.classList.add('dense')
     const tail=priority[priority.length-1]
     if(!fits(tail))main.classList.add('essentials')
     if(fits(tail))level=2
     else{
       // Reserve the second block for the next departure even if many events are active.
       const next=priority.find(block=>block.matches('.next')||block.querySelector('.next'))
       if(next&&next!==pin)pin.after(next)
       level=fits(pin)?1:0
     }
   }
   if(!level&&pin.matches('.pair'))return arrange(now,final,false)
   if(!final)return level
   pin.classList.add('pinned')
   // Notes are shortened first. Only a very long title and notes need the compact row.
   if(!level)pin.classList.add('brief')
   if(!level&&!fits(pin)){
     const box=pin.querySelector('section'),label=box.querySelector('div'),note=box.querySelector('p')
     const details=document.createElement('div')
     details.className='details'
     if(note)details.append(note)
     if(pin.offsetHeight>main.clientHeight*.48){
       pin.classList.add('short')
       if(label.scrollWidth>label.clientWidth)details.prepend(label)
     }
     if(details.childElementCount)pin.after(details)
   }
 }
 if(!final)return level
 main.scrollTop=0
 expandNotes(first)
 if(overflow())fitRows()
 return level
}
// Spend unused space on instructions without displacing any whole rows.
function expandNotes(first){
 const more=el('more')
 more.hidden=main.scrollHeight<=main.clientHeight+1
 if(!more.hidden)more.textContent='1 more today'
 const limit=main.getBoundingClientRect().bottom+1
 let edge
 for(const row of main.children){
   if(row.hidden)continue
   if(row.getBoundingClientRect().bottom>limit)break
   edge=row
 }
 if(edge){
   const rows=new Set([...first,...main.querySelectorAll('article:not(.past),.details')])
   for(const row of rows){
     if(!row.isConnected||row.getBoundingClientRect().bottom>limit)continue
     if(row.dataset.id?.startsWith('t')||row.matches('.turns'))continue
     const note=row.querySelector('p')
     if(!note)continue
     const later=row.matches('.later')||!note.clientHeight
     if(!later&&note.scrollHeight<=note.clientHeight+1)continue
     note.style.display='-webkit-box'
     note.style.webkitLineClamp='unset'
     if(edge.getBoundingClientRect().bottom<=limit)continue
     let low=later?0:main.classList.contains('dense')?1:row.matches('.brief')?2:3,high=Math.ceil(main.clientHeight/parseFloat(getComputedStyle(note).fontSize))+1
     while(high-low>1){
       const mid=Math.floor((high+low)/2)
       note.style.webkitLineClamp=String(mid)
       if(edge.getBoundingClientRect().bottom<=limit)low=mid
       else high=mid
     }
     if(low)note.style.webkitLineClamp=String(low)
     else note.removeAttribute('style')
   }
 }
 more.hidden=true
}
// Unless scrolling is turned on, a touch never moves this list. End on a whole row and say how many are left.
function fitRows(){
 el('more').hidden=false
 const top=main.getBoundingClientRect().top,limit=main.clientHeight
 let last=null
 for(const node of main.children){
   if(node.hidden)continue
   if(node.getBoundingClientRect().bottom-top>limit+1)break
   last=node
 }
 while(last?.matches('h3'))last=last.previousElementSibling
 // Keep the full height if a single item, or the pinned item's notes, cannot fit.
 if(last&&!last.hidden&&!last.nextElementSibling?.matches('.details')){
   main.style.flex='0 1 '+Math.ceil(last.getBoundingClientRect().bottom-top)+'px'
   el('more').style.flex='1 0 auto'
 }
 countMore()
}
function countMore(){
 if(el('more').hidden)return
 const bottom=main.getBoundingClientRect().bottom
 let now=0,next=0
 for(const row of main.querySelectorAll('article:not(.past)')){
   if(row.getBoundingClientRect().bottom<=bottom+2)continue
   if(row.dataset.id[0]==='t')next++;else now+=+(row.dataset.count||1)
 }
 el('more').textContent=[now?now+' more today':'',next?next+' more tomorrow':''].filter(Boolean).join(', ')||(main.scrollTop>0?'\u00a0':'')
}
// Off unless chosen in settings. Someone may scroll and walk away, so what is on now always comes back.
let scrollIdle=0
function allowScroll(on){
 if(!on)main.scrollTop=0
 document.body.classList.toggle('scrolls',on)
 if(on)main.tabIndex=0;else main.removeAttribute('tabindex')
}
main.addEventListener('scroll',()=>{
 clearTimeout(scrollIdle)
 countMore()
 if(main.scrollTop>0)scrollIdle=setTimeout(()=>{main.scrollTop=0},60000)
},{passive:true})
// A healthy quiet night must not show an overdue warning between scheduled checks.
let quietUntil=0
function staleSince(now){return data.read&&(data.failed?.length||now>=data.until||now>=Math.max(data.read+staleAfter,quietUntil))?data.read:0}
function showStale(now){
 const since=staleSince(now),ask=signInLost||(since&&now-since>=askAfter),who=el('contactNameView').textContent
 const parts=[]
 if(data.rows&&now>=data.until)parts.push(data.failed?.length?'Missing plans for '+data.failed.map(i=>calendarLabels[i]).join(', ')+'.':'Calendar coverage has ended.')
 else if(data.failed?.length)parts.push('Saved plans for '+data.failed.map(i=>calendarLabels[i]).join(', ')+'.')
 else if(data.read&&now<data.until&&+new Date(new Date(now).setHours(24,0,0,0))>data.until)parts.push('Only part of today is saved.')
 if(data.read&&ask)parts.push(who?'Please ask '+who+' to check this screen.':'This screen needs checking.')
 if(since){
   const d=new Date(since)
   const on=d.toDateString()===new Date(now).toDateString()?'today':fmt(d,now-since<6*86400000?{weekday:'long'}:{day:'numeric',month:'long'})
   parts.push('Plans last updated '+on+' at '+hour(d)+(use24?'':' '+period(d))+'.')
 }
 const message=parts.join(' ')
 if(el('stale').textContent!==message)el('stale').textContent=message
 const hidden=!message
 if(el('stale').hidden!==hidden)el('stale').hidden=hidden
}
function eventsOn(y,m,d){
 const start=+new Date(y,m,d),end=+new Date(y,m,d+1),utc=Date.UTC(y,m,d)
 const rows=(data.rows||[]).filter(([a,b,all])=>{
  const lo=all?utc:start, hi=all?utc+86400000:end
  return a<hi && Math.max(a+1,b)>lo
 }).sort((a,b)=>Number(b[2])-Number(a[2])||a[0]-b[0])
 // Only merge copies of the same identified occurrence at the same actual times.
 const seen=new Map(),merged=[]
 for(const row of rows){
   const [a,b,all,,,slot=0,uid]=row
   const key=uid&&[uid,a,b,all].join(':')
   const copy=key&&seen.get(key)
   if(copy&&!copy[7].includes(slot)){
     copy[7].push(slot)
     if(data.failed?.includes(copy[5])&&!data.failed.includes(slot)){
       copy[3]=row[3];copy[4]=row[4];copy[5]=slot
     }
   }else if(key){
     const item=[...row.slice(0,7),[slot]]
     seen.set(key,item);merged.push(item)
   }else merged.push(row)
 }
 return merged
}
function partOfDay(h){return h>=21?'night time':h<6?'early morning':h<12?'morning':h<18?'afternoon':'evening'}
// Draw the dial once, only for displays that need it.
let clockStyle=0,dialMinute=-1
function buildDial(){
 const marks=el('markers')
 const mark=(tag,attrs)=>{
   const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
   for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
   marks.append(node)
   return node
 }
 for(let i=0;i<60;i++){
   const major=i%5===0
   mark('line',{y1:-113,y2:major?-104:-109,stroke:'currentColor','stroke-width':major?4:1.6,transform:'rotate('+i*6+')'})
   if(major){
     const angle=i*Math.PI/30
     mark('text',{x:86*Math.sin(angle),y:9-86*Math.cos(angle),'text-anchor':'middle',fill:'currentColor'}).textContent=i/5||12
   }
 }
}
function setClockStyle(value){
 const style=value===1?1:0
 if(style===clockStyle)return
 if(style&&!el('markers').childElementCount)buildDial()
 clockStyle=style;dialMinute=-1;nextChange=0
 document.body.dataset.clock=style
 el('dial').setAttribute('aria-hidden',style!==1)
}
function setHands(now){
 const minutes=now.getHours()*60+now.getMinutes()
 if(minutes!==dialMinute){
   el('hourHand').setAttribute('transform','rotate('+minutes%720/2+')')
   el('minuteHand').setAttribute('transform','rotate('+now.getMinutes()*6+')')
   dialMinute=minutes
 }
 const label=(hour(now)+' '+period(now)).trim()
 if(el('dial').getAttribute('aria-label')!==label)el('dial').setAttribute('aria-label',label)
}
function render(now){
 if(clockStyle)setHands(now)
 const update=(id,value)=>{if(el(id).textContent!==value)el(id).textContent=value}
 update('time',hour(now));update('period',period(now))
 const h=now.getHours()
 update('part',partOfDay(h))
 const night=(h<6||h>=21)&&dimAtNight
 if(document.body.classList.contains('night')!==night)document.body.classList.toggle('night',night)
 const theme=String(night&&![3,5].includes(chosenTheme)?1:chosenTheme)
 if(document.body.dataset.theme!==theme)document.body.dataset.theme=theme
 showStale(+now)
 // Going stale, or recovering, rebuilds the list just as a new day does.
 const stale=!!staleSince(+now)
 let key=now.toDateString()+now.getTimezoneOffset()+stale+(+now>=data.until)
 if(day===key)return
 day=key
 el('weekday').textContent=fmt(now,{weekday:'long'})
 el('full').textContent=fmt(now,{day:'numeric',month:'long',year:'numeric'})
 const y=now.getFullYear(),m=now.getMonth(),d=now.getDate(),start=+new Date(y,m,d)
 const rows=eventsOn(y,m,d),next=+new Date(y,m,d+2)<=data.until?eventsOn(y,m,d+1):[]
 const none=!data.rows?'Waiting for calendar':start<data.from||+now>=data.until||+new Date(y,m,d+1)>data.until?'Calendar unavailable':stale?'No saved plans for today':'No plans for today'
 const state=JSON.stringify([key,use24,hideIdentity,calendarLabels,rows,next,rows.length?'':none])
 if(state===last)return
 today=rows;tomorrow=next;empty=none;last=state;replaceContent(main);main.scrollTop=0
 return true
}
function show(snapshot,clock24=false,size=1,theme=0,mode=0,night=0,soon=3){
 const before=[0,5,10,15,30,60][soon]*60000
 if(before!==soonFor)nextChange=0
 soonFor=before
 chosenTheme=theme;dimAtNight=night!==1
 if(pastMode!==mode||document.body.dataset.size!==String(size))nextChange=0
 pastMode=mode
 document.body.dataset.size=size
 scale=[.86,1,1.18,1.38][size]||1
 use24=clock24;data=snapshot;day='';tick()}
// Only the independent timer proves the clock is running. show() also calls
// tick on every sync, so counting those calls would mask a stalled timer.
let clockBeat=0,clockAt=0,layoutComplete=false
function clockStep(){tick(new Date(),true);if(!window.ResizeObserver)remeasure()}
function priorityVisible(){
 const bounds=main.getBoundingClientRect()
 const within=node=>{
  if(!node)return false
  const r=node.getBoundingClientRect(),style=getComputedStyle(node)
  return !!node.textContent.trim()&&style.visibility==='visible'&&style.opacity!=='0'&&r.width>0&&r.height>0&&
   r.top>=Math.max(0,bounds.top)-2&&r.bottom<=Math.min(innerHeight,bounds.bottom)+2&&
   r.left>=bounds.left-2&&r.right<=bounds.right+2&&node.scrollWidth<=node.clientWidth+2
 }
 const rows=[...main.querySelectorAll('article.current,article.next')]
 const now=Date.now()
 const scheduled=today.filter(([a,b,all])=>!all&&Math.max(a,b)>now)
 const next=scheduled.find(([a])=>a>now)
 if(rows.length!==scheduled.filter(([a])=>a<=now||a===next?.[0]).length)return false
 return rows.every(row=>within(row.querySelector('.when'))&&within(row.querySelector('section>div')))
}
function displayHealthy(snapshot){
 if(snapshot.failed?.length||!priorityVisible())return false
 const now=new Date(),age=+now-clockAt
 if(age<0||age>4000||snapshot!==data||!layoutComplete||document.hidden)return false
 if(!(data.from<=+now&&+now<data.until)||el('time').textContent!==hour(now)||
    el('period').textContent!==period(now)||el('weekday').textContent!==fmt(now,{weekday:'long'})||
    el('full').textContent!==fmt(now,{day:'numeric',month:'long',year:'numeric'}))return false
 const visible=node=>{
  const r=node.getBoundingClientRect(),style=getComputedStyle(node)
  return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&style.visibility==='visible'&&style.opacity!=='0'
 }
 if(!visible(main)||clockStyle!==1&&!visible(el('time')))return false
 if(clockStyle&&(!visible(el('dial'))||el('hourHand').getAttribute('transform')!=='rotate('+dialMinute%720/2+')'||
    el('minuteHand').getAttribute('transform')!=='rotate('+now.getMinutes()*6+')'||
    dialMinute!==now.getHours()*60+now.getMinutes()))return false
 const area=main.getBoundingClientRect()
 return [...main.children].some(row=>{
  const r=row.getBoundingClientRect()
  return !row.hidden&&row.textContent.trim()&&visible(row)&&r.bottom>area.top&&r.top<area.bottom
 })
}
tick();setInterval(clockStep,1000)

let viewport=''
function remeasure(){
 const dims=[main.clientWidth,main.clientHeight,innerWidth,innerHeight].join(',')
 if(dims!==viewport){viewport=dims;nextChange=0;tick()}
}
// Measure after layout has settled. Changing the observed height inside the
// observer callback can cause a resize loop when weather changes position.
let frame=0
if(window.ResizeObserver)new ResizeObserver(()=>{
 if(!frame)frame=requestAnimationFrame(()=>{frame=0;remeasure()})
}).observe(main)
window.addEventListener('resize',remeasure)
document.fonts?.ready.then(()=>{nextChange=0;tick()})
