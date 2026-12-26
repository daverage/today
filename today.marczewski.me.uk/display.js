
const el=id=>document.getElementById(id), main=document.querySelector('main')
let use24=false,data={},day='',last='',pastMode=0,today=[],nextChange=0,previous=0
const fmt=(d,options)=>d.toLocaleDateString('en-GB',options)
const hour=d=>(use24?('0'+d.getHours()).slice(-2):(d.getHours()%12||12))+':'+('0'+d.getMinutes()).slice(-2)
const period=d=>use24?'':d.getHours()<12?'am':'pm'
function text(parent,tag,value,cls){
 const n=document.createElement(tag);n.textContent=value;n.className=cls||'';parent.appendChild(n);return n
}
function tick(now=new Date()){
 const changed=render(now)
 if(changed||+now>=nextChange||+now<previous)layout(+now)
 previous=+now
}
function layout(now){
 const oldScroll=main.scrollTop
 const oldPin=main.querySelector('.pinned')?.dataset.id
 nextChange=Infinity
 if(!today.length)return
 main.replaceChildren()
 const done=[],active=[],upcoming=[]
 for(const [i,[a,b,all,title,note]] of today.entries()){
   const row=text(main,'article',''),t=new Date(a)
   row.dataset.id=String(i)+':'+a
   const before=t.toDateString()!==new Date(now).toDateString()
   text(row,'div',all?'All day':before?'Continues':hour(t)+(use24?'':' '+period(t)),'when')
   const box=text(row,'section','')
   text(box,'div',title||'Appointment')
   if(note)text(box,'p',note)
   if(all)continue
   const end=Math.max(a,b)
   if(end<=now){
     done.push(row);row.classList.add('past')
   }else if(a>now){
     upcoming.push(row);nextChange=Math.min(nextChange,a)
   }else{
     active.push(row);nextChange=Math.min(nextChange,end)
   }
 }
 const overflow=()=>main.scrollHeight>main.clientHeight+1
 if(pastMode===1||(pastMode===0&&overflow())){
   done.forEach(row=>row.hidden=true)
   if(done.length===today.length)text(main,'div','No more plans for today').id='message'
 }
 const pin=upcoming[0]||active[0]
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
function render(now){
 el('time').textContent=hour(now);el('period').textContent=period(now)
 let key=now.toDateString()+now.getTimezoneOffset()
 if(day===key)return
 day=key
 el('weekday').textContent=fmt(now,{weekday:'long'})
 el('full').textContent=fmt(now,{day:'numeric',month:'long',year:'numeric'})
 let y=now.getFullYear(),m=now.getMonth(),d=now.getDate()
 let start=+new Date(y,m,d),end=+new Date(y,m,d+1),utc=Date.UTC(y,m,d)
 const rows=(data.rows||[]).filter(([a,b,all])=>{
 let lo=all?utc:start, hi=all?utc+86400000:end
 return a<hi && Math.max(a+1,b)>lo
 }).sort((a,b)=>Number(b[2])-Number(a[2])||a[0]-b[0])
 let empty=!data.rows?'Waiting for calendar':start<data.from||start>=data.until?'Calendar unavailable':'No plans for today'
 let state=JSON.stringify([key,use24,rows,rows.length?'':empty])
 if(state===last)return
 today=rows;last=state;main.replaceChildren();main.scrollTop=0
 if(!rows.length)text(main,'div',empty).id='message'
 return true
}
function show(snapshot,clock24=false,size=1,theme=0,mode=0){
 if(pastMode!==mode||document.body.dataset.size!==String(size))nextChange=0
 pastMode=mode
 document.body.dataset.theme=theme
 document.body.dataset.size=size
 document.body.style.setProperty('--scale',[.86,1,1.18,1.38][size]||1)
 use24=clock24;data=snapshot;day='';tick()}
tick();setInterval(()=>tick(),1000)

let viewport=''
function remeasure(){
 const dims=[main.clientWidth,main.clientHeight,innerWidth,innerHeight].join(',')
 if(dims!==viewport){viewport=dims;nextChange=0;tick()}
}
new ResizeObserver(remeasure).observe(main)
window.addEventListener('resize',remeasure)
document.fonts.ready.then(()=>{nextChange=0;tick()})
