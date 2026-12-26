
const el=id=>document.getElementById(id), main=document.querySelector('main')
let use24=false,data={},day='',last='',pastMode=0,today=[],tomorrow=[],empty='',nextChange=0,previous=0,chosenTheme=0,dimAtNight=true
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
 previous=+now
 if(independent){clockAt=+now;clockBeat++}
}
function addRow([a,b,all,title,note],i,base){
   const row=text(main,'article',''),t=new Date(a)
   row.dataset.id=i+':'+a
   const before=!all&&t.toDateString()!==base.toDateString()
   text(row,'div',all?'All day':before?'Continues':hour(t)+(use24?'':' '+period(t)),'when')
   const box=text(row,'section','')
   text(box,'div',title||'Appointment')
   if(note)text(box,'p',note)
   return row
}
function mark(row,label,cls){
 row.classList.add(cls);text(row.querySelector('.when'),'span',label,'tag')
}
function layout(now){
 const oldScroll=main.scrollTop
 const oldPin=main.querySelector('.pinned')?.dataset.id
 nextChange=Infinity
 main.replaceChildren()
 const done=[],active=[],upcoming=[],clock=new Date(now)
 for(const [i,event] of today.entries()){
   const [a,b,all]=event
   const row=addRow(event,i,clock)
   if(all)continue
   const end=Math.max(a,b)
   if(end<=now){
     done.push(row);row.classList.add('past')
   }else if(a>now){
     upcoming.push([row,a]);nextChange=Math.min(nextChange,a)
   }else{
     active.push(row);nextChange=Math.min(nextChange,end)
   }
 }
 active.forEach(row=>mark(row,'Now','current'))
 if(upcoming.length){
   const first=upcoming[0][1]
   upcoming.filter(([,a])=>a===first).forEach(([row])=>mark(row,'Next','next'))
 }
 if(!today.length)text(main,'div',empty).id='message'
 // Tomorrow appears once nothing timed is left today: after the last one, or from 5pm.
 const evening=+new Date(clock.getFullYear(),clock.getMonth(),clock.getDate(),17)
 if(now<evening)nextChange=Math.min(nextChange,evening)
 const showTomorrow=!active.length&&!upcoming.length&&(done.length>0||now>=evening)&&tomorrow.length>0
 const overflow=()=>main.scrollHeight>main.clientHeight+1
 const addTomorrow=()=>{
   if(!showTomorrow)return
   const next=new Date(clock.getFullYear(),clock.getMonth(),clock.getDate()+1)
   text(main,'h3','Tomorrow, '+fmt(next,{weekday:'long'}),'tomorrow')
   tomorrow.forEach((event,i)=>addRow(event,'t'+i,next))
 }
 addTomorrow()
 if(pastMode===1||(pastMode===0&&overflow())){
   done.forEach(row=>row.hidden=true)
   if(done.length&&done.length===today.length){
     const line=document.createElement('div')
     line.id='message';line.textContent='No more plans for today'
     main.prepend(line)
   }
 }
 const pin=upcoming[0]?.[0]||active[0]
 if(pin&&overflow()){
   main.prepend(pin)
   pin.classList.add('pinned')
   if(pin.offsetHeight>main.clientHeight*.48){
     const box=pin.querySelector('section'),label=box.firstElementChild,note=box.querySelector('p')
     const details=document.createElement('div')
     details.className='details'
     if(note)details.append(note)
     if(pin.offsetHeight>main.clientHeight*.48){
       pin.classList.add('short')
       if(label.scrollWidth>label.clientWidth)details.prepend(label.cloneNode(true))
     }
     if(details.childElementCount)pin.after(details)
   }
   main.scrollTop=oldPin===pin.dataset.id?oldScroll:0
 }else main.scrollTop=0
}
function eventsOn(y,m,d){
 const start=+new Date(y,m,d),end=+new Date(y,m,d+1),utc=Date.UTC(y,m,d)
 return (data.rows||[]).filter(([a,b,all])=>{
  const lo=all?utc:start, hi=all?utc+86400000:end
  return a<hi && Math.max(a+1,b)>lo
 }).sort((a,b)=>Number(b[2])-Number(a[2])||a[0]-b[0])
}
function partOfDay(h){return h<6||h>=21?'night time':h<12?'morning':h<18?'afternoon':'evening'}
function render(now){
 el('time').textContent=hour(now);el('period').textContent=period(now)
 const part=partOfDay(now.getHours())
 el('part').textContent=part
 const night=part==='night time'&&dimAtNight
 document.body.classList.toggle('night',night)
 document.body.dataset.theme=night&&chosenTheme!==3?1:chosenTheme
 let key=now.toDateString()+now.getTimezoneOffset()
 if(day===key)return
 day=key
 el('weekday').textContent=fmt(now,{weekday:'long'})
 el('full').textContent=fmt(now,{day:'numeric',month:'long',year:'numeric'})
 const y=now.getFullYear(),m=now.getMonth(),d=now.getDate(),start=+new Date(y,m,d)
 const rows=eventsOn(y,m,d),next=eventsOn(y,m,d+1)
 const none=!data.rows?'Waiting for calendar':start<data.from||start>=data.until?'Calendar unavailable':'No plans for today'
 const state=JSON.stringify([key,use24,rows,next,rows.length?'':none])
 if(state===last)return
 today=rows;tomorrow=next;empty=none;last=state;main.replaceChildren();main.scrollTop=0
 return true
}
function show(snapshot,clock24=false,size=1,theme=0,mode=0,night=0){
 chosenTheme=theme;dimAtNight=night!==1
 if(pastMode!==mode||document.body.dataset.size!==String(size))nextChange=0
 pastMode=mode
 document.body.dataset.size=size
 document.body.style.setProperty('--scale',[.86,1,1.18,1.38][size]||1)
 use24=clock24;data=snapshot;day='';tick()}
// Only the independent timer proves the clock is running. show() also calls
// tick on every sync, so counting those calls would mask a stalled timer.
let clockBeat=0,clockAt=0,layoutComplete=false
function clockStep(){tick(new Date(),true)}
function displayHealthy(snapshot){
 const now=new Date(),age=+now-clockAt
 if(age<0||age>4000||snapshot!==data||!layoutComplete||document.hidden)return false
 if(!(data.from<=+now&&+now<data.until)||el('time').textContent!==hour(now)||
    el('period').textContent!==period(now)||el('weekday').textContent!==fmt(now,{weekday:'long'})||
    el('full').textContent!==fmt(now,{day:'numeric',month:'long',year:'numeric'}))return false
 const visible=node=>{
  const r=node.getBoundingClientRect(),style=getComputedStyle(node)
  return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&style.visibility==='visible'&&style.opacity!=='0'
 }
 if(!visible(el('time'))||!visible(main))return false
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
new ResizeObserver(remeasure).observe(main)
window.addEventListener('resize',remeasure)
document.fonts.ready.then(()=>{nextChange=0;tick()})
