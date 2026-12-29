'use strict'
const storageKey='today.display.2',contactKey='today.contact.1',dialog=el('prefs')
const contactFields=['contactName','contactPhone','contactMessage']
let contact={}
try{contact=JSON.parse(localStorage.getItem(contactKey)||'{}')}catch{}
const selects=['spacing','clockStyle','format','size','theme','past','night','soon','weather','unit','words','clothing','scroll','focusMode','previewDay','identity']
const defaults={size:1,soon:3}
let config={},busy=false,lock=null,error='',offlineReady=false,firstTap=0,taps=0
try{
 localStorage.removeItem('today.display.1')
 const saved=JSON.parse(localStorage.getItem(storageKey)||'{}')
 if(saved?.id){
   config=saved
   if(config.snapshot&&(!Array.isArray(config.snapshot.rows)||!config.snapshot.rows.every(r=>validRow(r,config.names?.length||1))))delete config.snapshot
 }
}catch{}
function apply(){
 document.body.classList.toggle('welcome',!config.id||choosing)
 if(document.body.classList.contains('spaced')!==(config.spacing===1))nextChange=0
 document.body.classList.toggle('spaced',config.spacing===1)
 el('openSettings').hidden=!config.id||choosing||!config.settingsButton
 // Keep the dial for displays that previously showed both clocks.
 if(config.clockStyle===2)config.clockStyle=1
 setClockStyle(config.clockStyle)
 const simple=config.focusMode===1,preview=!simple&&config.previewDay===1
 if(simple!==focusOnly||preview!==previewTomorrow)nextChange=0
 focusOnly=simple;previewTomorrow=preview
 hideIdentity=config.identity===1
 calendarLabels=config.labels||[]
 show(config.snapshot||{},!!config.format,config.size??1,config.theme??0,config.past??0,config.night??0,config.soon??defaults.soon)
 allowScroll(config.scroll===1)
 updateWeather()
}
// Leave browser magnification available on the display and in setup.
if(!dialog.showModal){
 dialog.classList.add('fallback')
 dialog.showModal=()=>{dialog.open=true;dialog.setAttribute('open','')}
 dialog.close=()=>{dialog.open=false;dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'))}
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape')dialog.close()})
}

// Kept apart from the calendar so that signing in again does not lose it.
// Keep just a small re-encoded image, without original file metadata.
let draftPhoto='',photoJob=0
function setPhoto(img,url){
 img.hidden=!url
 if(url)img.src=url
 else img.removeAttribute('src')
}
function previewPhoto(url){
 photoJob++
 draftPhoto=url||''
 setPhoto(el('photoPreview'),draftPhoto)
 el('photoFile').value=''
 el('removePhoto').hidden=!draftPhoto
 el('photoStatus').textContent='Saved on this device only. Replace it here if it changes.'
 el('save').disabled=false
}
el('removePhoto').onclick=()=>previewPhoto('')
el('photoFile').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 const job=++photoJob
 el('save').disabled=true
 try{
  if(file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
  const bitmap=await createImageBitmap(file)
  if(job!==photoJob){bitmap.close();return}
  const canvas=document.createElement('canvas'),side=Math.min(bitmap.width,bitmap.height)
  canvas.width=canvas.height=256
  canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256)
  bitmap.close()
  previewPhoto(canvas.toDataURL('image/jpeg',.85))
 }catch{
  if(job!==photoJob)return
  previewPhoto(draftPhoto)
  el('photoStatus').textContent='Choose a JPEG, PNG or WebP up to 12 MB. Your previous selection is unchanged.'
 }
}
function showContact(){
 for(const k of contactFields)el(k+'View').textContent=contact[k]||''
 setPhoto(el('face'),contact.photo)
 el('contact').hidden=!contact.photo&&!contactFields.some(k=>contact[k])
 nextChange=0;tick();drawWeather()
}
function status(){
 const stamp=config.snapshot?.read
 const retry=failures&&retryAt>Date.now()?'Retry at '+new Date(retryAt).toLocaleTimeString('en-GB'):''
 const snap=config.snapshot
 const sources=snap?.sources?.map((item,i)=>(config.labels?.[i]||'Calendar')+' · '+(snap.failed.includes(i)?'Saved copy ':'Updated ')+new Date(item.read).toLocaleString('en-GB')).join('\n')
 const crowded=main.querySelector('.current,.next')&&!priorityVisible()?'Some current or next plans do not fit. Shorten titles or reduce text size.':''
 el('status').textContent=[error,crowded,retry,sources|| (stamp?'Last successful sync '+new Date(stamp).toLocaleString('en-GB'):'')].filter(Boolean).join('\n')
 el('retry').disabled=busy||switching
 el('retry').textContent=busy?'Checking calendar…':'Check calendar now'
 el('reconnect').hidden=!signInLost
 const fresh=stamp&&!staleSince(Date.now())
 const condition=signInLost?'Sign in again':!stamp?'Waiting for calendar':!fresh?'Showing saved plans':error?'Retrying calendar sync':'Calendar up to date'
 const until=config.snapshot?.until
 const coverage=until&&until>Date.now()?' · Saved through '+fmt(new Date(new Date(until).setHours(0,0,0,0)-1),{day:'numeric',month:'long'}):''
 el('localStatus').textContent=condition+coverage+(checkin?' · Check-ins configured':' · Email alerts off')
 el('health').textContent=(offlineReady?'Offline app ready':'Offline app not yet available')+' · '+(lock?'Screen wake lock active':'Check auto-lock settings')
}
// Each colour scheme is chosen from a small picture of it. The hidden select keeps the choice until Save.
const swatches=[...el('theme').options].map((option,i)=>{
 const button=text(el('swatches'),'button',''),mini=text(button,'span','','mini')
 button.type='button';mini.dataset.theme=i;mini.setAttribute('aria-hidden','true')
 const left=text(mini,'span',''),right=text(mini,'span','')
 text(left,'b','3:15');text(left,'i','Tuesday')
 text(right,'i','Now','mini-now');text(right,'i','Soon','mini-near');text(right,'i','Later');text(right,'i','Finished','mini-past')
 text(button,'span',option.text)
 button.onclick=()=>{el('theme').selectedIndex=i;markScheme()}
 return button
})
function markScheme(){el('current').dataset.theme=el('theme').selectedIndex;swatches.forEach((b,i)=>b.setAttribute('aria-pressed',i===el('theme').selectedIndex))}
function planOptions(){
 const simple=el('focusMode').selectedIndex===1
 el('focusHelp').hidden=!simple
 el('pastLabel').hidden=el('previewLabel').hidden=simple
}
el('focusMode').onchange=planOptions
function clockHint(){el('autoPosition').hidden=!el('clockStyle').selectedIndex}
el('clockStyle').onchange=clockHint
function settings(){
 if(dialog.open||choosing||!config.id)return
 el('advanced').open=false
 el('settingsButton').checked=!!config.settingsButton
 el('preset').selectedIndex=0
 refreshSettings()
 const names=config.names||[config.name||'Current calendar']
 el('identityLabel').hidden=names.length<2
 replaceContent(el('selectedList'))
 names.forEach((name,i)=>{
   const row=text(el('selectedList'),'div','')
   row.append(calendarBadge(config.labels?.[i]||name,i))
   if(config.accounts?.[i])text(row,'small',config.accounts[i])
 })
 el('linkAccount').disabled=names.length>=5
 el('accountHelp').textContent=names.length>=5?'Five calendars selected. Choose Add or change calendars to swap one.':'Sign in to edit an account. Other calendars stay ticked unless you remove them.'
 replaceContent(el('current'))
 if(config.names?.length>1){
  text(el('current'),'p','You can hide these names under Appointments. Colours follow your theme.')
  config.names.forEach((name,i)=>{
   const label=text(el('current'),'label','')
   label.append(calendarBadge(name,i))
   const input=text(label,'input','')
   input.maxLength=24;input.value=config.labels?.[i]||calendarLabel(name,i)
   input.autocomplete='off'
  })
 }else el('current').textContent=config.name||''
 for(const k of selects)el(k).selectedIndex=config[k]??defaults[k]??0
 planOptions()
 markScheme()
 for(const k of contactFields)el(k).value=contact[k]||''
 previewPhoto(contact.photo)
 clockHint()
 weatherSettings()
 el('checkin').value=checkin
 el('autoReload').checked=config.autoReload!==false
 if(!checkin)el('checkinStatus').textContent='Off'
 status();dialog.showModal();el('cancel').focus();dialog.scrollTop=0;stayOpen()
}
// Settings left open would cover the plans and pause check-ins. Time spent in
// another tab, such as Healthchecks.io, does not count.
let idle=0
function stayOpen(){
 clearTimeout(idle)
 if(dialog.open)idle=setTimeout(()=>document.hidden?stayOpen():dialog.close(),180000)
}
for(const type of ['pointerdown','keydown','input','scroll'])dialog.addEventListener(type,stayOpen,{passive:true})
document.addEventListener('visibilitychange',stayOpen)
function knock(){
 const t=performance.now()
 if(!taps||t-firstTap>2400){firstTap=t;taps=0}
 if(++taps===5){taps=0;settings()}
}
el('openSettings').onclick=settings
el('preset').onchange=()=>{
 const preset=[null,[1,3,1,0,0],[0,1,1,0,1],[0,1,2,1,1]][el('preset').selectedIndex]
 if(!preset)return
 ;['focusMode','size','past','previewDay','weather'].forEach((key,i)=>el(key).selectedIndex=preset[i])
 planOptions();weatherChoices()
 if(preset[4]&&!config.place){el('advanced').open=true;el('place').focus();el('placeStatus').textContent='Choose a town or turn weather off.'}
}
let hold
const clockNode=el('clock')
clockNode.addEventListener('pointerdown',e=>{
 clearTimeout(hold)
 if(e.isPrimary)hold=setTimeout(()=>{taps=0;settings()},1300)
})
for(const type of ['pointercancel','pointerup','pointerleave'])clockNode.addEventListener(type,()=>clearTimeout(hold))
clockNode.addEventListener('pointerup',()=>{if(!dialog.open)knock()})
clockNode.addEventListener('contextmenu',e=>e.preventDefault())
clockNode.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();settings()}})
document.addEventListener('keydown',e=>{
 if(config.id&&!dialog.open&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='s'){e.preventDefault();knock()}
})
function storeConfig(next){
 localStorage.setItem(storageKey,JSON.stringify(next))
 config=next;apply()
}
const notice=el('notice')
// An outside service emails the carer when these check-ins stop. The link never goes to our server.
const checkinKey='today.checkin.2',checkinEvery=300000
// Allow for network jitter when two overnight requests are five minutes apart.
const pingTolerance=15000
const checkinLink=/^https:\/\/hc-ping\.com\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
let checkin='',lastCheckin=0,pendingPing=null
function currentLink(){
 try{
  const saved=JSON.parse(localStorage.getItem(checkinKey)||'{}')
  return config.id&&saved.id===config.id&&checkinLink.test(saved.url)?saved.url:''
 }catch{return ''}
}
// A legacy URL has no owner. Never silently assign it to a different calendar.
try{localStorage.removeItem('today.checkin.1')}catch{}
checkin=currentLink()
function changeLink(link){
 pendingPing?.abort()
 checkin=link;lastCheckin=0
 el('checkin').value=link
 el('checkinStatus').textContent=link?'Saved':'Off'
}
async function sendCheckin(test=false){
 const url=checkin
 if(!url||url!==currentLink()||pendingPing||document.hidden||switching)return
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000)
 pendingPing=c
 let message='Could not reach the check-in service.'
 try{
  const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:c.signal})
  const reply=await r.text()
  if(reply.includes('not found'))message='Link not recognised. Copy it again from Healthchecks.io.'
  else if(!r.ok)message='The check-in service did not accept this.'
  else if(!c.signal.aborted){
   if(!test)lastCheckin=Date.now()
   message=test?'Link test succeeded. This tests delivery only.':'On. Last check-in '+new Date(lastCheckin).toLocaleTimeString('en-GB')
  }
 }catch{}finally{
  clearTimeout(timer);pendingPing=null
  if(url===checkin)el('checkinStatus').textContent=message
 }
}
function checkIn(id,snapshot){
 if(snapshot.failed?.length||choosing||!checkin||Date.now()-lastCheckin<checkinEvery-pingTolerance||document.hidden||dialog.open)return
 // Require a fresh timer tick and a paint opportunity after this particular sync.
 const beat=clockBeat,started=Date.now(),link=checkin
 setTimeout(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(failures||config.id!==id||checkin!==link||choosing||switching||dialog.open||document.hidden||
     Date.now()-started>6000||Date.now()-lastCheckin<checkinEvery-pingTolerance||
     JSON.parse(localStorage.getItem(storageKey)||"{}").id!==id)return
  if(clockBeat===beat||!displayHealthy(snapshot)){
   el('checkinStatus').textContent='Paused. Waiting for the clock and plans to update.'
   return
  }
  sendCheckin()
 })),1500)
}
function saveCheckin(){
 const link=el('checkin').value.trim()
 if(link&&!checkinLink.test(link)){
  el('checkinStatus').textContent='Paste the whole link, starting https://hc-ping.com/'
  el('advanced').open=true;el('checkin').focus();return false
 }
 if(link)localStorage.setItem(checkinKey,JSON.stringify({id:config.id,url:link}));else localStorage.removeItem(checkinKey)
 if(link!==checkin)changeLink(link)
 return true
}
el('checkinTest').onclick=async()=>{
 el('checkinTest').disabled=true
 try{if(saveCheckin()&&checkin){el('checkinStatus').textContent='Checking…';await sendCheckin(true)}}
 catch{el('checkinStatus').textContent='Cannot save settings on this device.'}
 finally{el('checkinTest').disabled=false}
}
let pairing='',switching=false,choosing=false
async function call(action,id='',payload={}){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),30000)
 try{
  const r=await fetch('./api.php?action='+action,{method:'POST',cache:'no-store',redirect:'error',
   headers:{'Content-Type':'application/json','X-Today':'2','X-Display':id,'X-Partial':'1'},
   body:JSON.stringify(payload),signal:c.signal})
  // Some hosts return an HTML error page with status 200. Never display that response.
  let data
  try{data=await r.json()}catch(e){
   if(e.name!=='SyntaxError')throw e
  }
  if(!data||typeof data!=='object'||Array.isArray(data)){
   throw Object.assign(new Error('Today’s server returned an unexpected response (HTTP '+r.status+'). Please contact the site owner.'),{status:r.status})
  }
  if(!r.ok)throw Object.assign(new Error(data.error||'Please try again.'),{status:r.status})
  return data
 }finally{clearTimeout(timer)}
}
function describe(e){
 if(e.name==='QuotaExceededError')return 'Storage full. Previous plans kept. Free space and retry.'
 if(e.status)return e.message
 if(e.name==='AbortError')return 'Today’s server took too long to respond. Please try again.'
 if(e.name==='TypeError')return navigator.onLine===false?'This device appears to be offline. Check its connection.':'Could not reach Today’s server. Please try again.'
 return 'Today could not load the calendar data. Please try again.'
}
function reset(){
 failures=lastAttempt=retryAt=quietUntil=0
 localStorage.removeItem(checkinKey);changeLink('')
 localStorage.removeItem(contactKey);contact={};showContact()
 localStorage.removeItem(storageKey);config={};error='';signInLost=false;clearWeather();apply();dialog.close()
}
function calendarLabel(name,i){
 return name&&!name.includes('@')?name.slice(0,24):'Calendar '+(i+1)
}
function validRow(row,count){
 if(!Array.isArray(row)||row.length<5)return false
 const [a,b,all,title,note,slot=0,uid='']=row
 return [a,b].every(t=>Number.isSafeInteger(t)&&Math.abs(t)<8640000000000000)&&b>=a&&
  typeof all==='boolean'&&typeof title==='string'&&typeof note==='string'&&typeof uid==='string'&&
  Number.isInteger(slot)&&slot>=0&&slot<count&&(count===1||row.length>=6)
}
// Keep raw rows separate by source. Only the display merges duplicate occurrences.
function saveSnapshot(id,result,replacing=false){
 const prior=replacing?{}:config,old=prior.snapshot
 const names=result.names||prior.names,count=names?.length||1
 const {from,until,read,failed=[],expired=[]}=result
 const checked=result.checked||Array.from({length:count},(_,i)=>i)
 if(!Array.isArray(checked)||!checked.length||checked.some(i=>!Number.isInteger(i)||i<0||i>=count)||
    (!old&&checked.length!==count)||!Array.isArray(expired))throw Error()
 if(!Array.isArray(result.rows)||read<0||![from,until,read].every(Number.isSafeInteger)||until<=from||
    !Array.isArray(failed)||failed.length>=count||failed.some(i=>!checked.includes(i))||
    !result.rows.every(row=>validRow(row,count)&&checked.includes(row[5]??0)&&!failed.includes(row[5]??0))||
    (failed.length&&(!old||replacing))||count>5||
    (names&&(!Array.isArray(names)||!names.length||names.some(n=>typeof n!=='string'))))throw Error()
 const labels=names?.map((name,i)=>{
   const label=calendarLabel(name,i)
   return prior.labels?.[i]||(names.filter((n,j)=>calendarLabel(n,j)===label).length>1?label.slice(0,21)+' '+(i+1):label)
 })
 const received=i=>checked.includes(i)&&!failed.includes(i)
 const sources=Array.from({length:count},(_,i)=>{
   if(received(i))return {from,until,read,checkedAt:Date.now()}
   const previous=old.sources?.[i]||old
   return {from:previous.from,until:previous.until,read:previous.read,checkedAt:previous.checkedAt||previous.read,
     tried:checked.includes(i)?Date.now():previous.tried}
 })
 const carry=key=>[...(old?.[key]||[]).filter(i=>!checked.includes(i)),...(result[key]||[])]
 const snapshot={sources,failed:carry('failed'),expired:carry('expired'),
   rows:result.rows.concat(old?old.rows.filter(r=>!received(r[5]??0)):[]).sort((a,b)=>(a[5]??0)-(b[5]??0)),
   from:Math.max(...sources.map(s=>s.from)),until:Math.min(...sources.map(s=>s.until)),read:Math.min(...sources.map(s=>s.read))}
 const next={...prior,id,name:result.name||prior.name,names,labels,snapshot}
 if(replacing){
   // localStorage.setItem is atomic. Do not erase the old display if it fails.
   const same=!!config.id&&result.sameOwner===true
   if(same){
    if(result.priorSlots)next.labels=labels.map((name,i)=>config.labels?.[result.priorSlots[i]]||name)
    if(config.refresh&&result.priorSlots){
      next.refresh={...config.refresh,rates:result.priorSlots.map(slot=>config.refresh.rates[slot]||0)}
    }
    for(const k of [...selects,'autoReload','settingsButton','place','lowHours'])if(k in config)next[k]=config[k]
   }
   if(result.accounts)next.accounts=result.accounts
   const used=new Set()
   next.labels=next.labels.map((label,i)=>{
    let candidate=label,n=i+1
    while(used.has(candidate.toLowerCase()))candidate=label.slice(0,20)+' '+n++
    used.add(candidate.toLowerCase())
    return candidate
   })
   localStorage.setItem(storageKey,JSON.stringify(next))
   if(!same){
    localStorage.removeItem(contactKey);contact={};localStorage.removeItem(weatherKey);reading=null
   }
   localStorage.removeItem(checkinKey);changeLink('')
   config=next;choosing=false;signInLost=false;error='';quietUntil=0;showContact();apply()
 }else storeConfig(next)
}
// The local clock, health checks and Calendar API have separate schedules.
const minute=60000
const intervals=[2,5,10,15,30,60,120,360,720,1440]
function timings(){
 const single=(config.names?.length||1)===1
 return config.refresh||{day:single?2:15,night:single?15:60,boost:single,rates:[]}
}
function rateSelect(select,minutes,allowDefault){
 replaceContent(select)
 if(allowDefault)select.add(new Option('Use normal and low-use hours','0'))
 for(const m of intervals){
   if(!allowDefault&&m>120)continue
   select.add(new Option(m<60?m+' minutes':m===60?'1 hour':m/60+' hours',String(m)))
 }
 select.value=String(minutes)
}
function chosenRates(){
 return {day:+el('dayRate').value,night:+el('nightRate').value,boost:el('boost').checked,
   rates:[...el('rates').querySelectorAll('select')].map(node=>+node.value)}
}
const defaultHours={start:'21:00',end:'06:00'}
function minutesOfDay(value){
 const [hours,minutes]=value.split(':').map(Number)
 return hours*60+minutes
}
function lowDuration(hours){
 return (minutesOfDay(hours.end)-minutesOfDay(hours.start)+1440)%1440
}
function lowUseAt(now,hours=config.lowHours||defaultHours){
 const date=new Date(now),local=date.getHours()*60+date.getMinutes()
 return (local-minutesOfDay(hours.start)+1440)%1440<lowDuration(hours)
}
function readHours(){
 const start=el('lowStart').value,end=el('lowEnd').value
 if(![start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))return null
 return {start,end}
}
function estimate(){
 const hours=readHours()
 if(!hours){
   el('windowSummary').textContent='Enter both times to save.'
   el('estimate').textContent=''
   return
 }
 const low=lowDuration(hours)
 el('nightRate').disabled=!low
 el('windowSummary').textContent=!low?'Matching times turn low-use hours off.':hours.start+' to '+hours.end+(hours.start>hours.end?' the next day.':'.')
 const {day,night,rates,boost}=chosenRates()
 const calls=rates.reduce((sum,m)=>sum+(m?1440/m:(1440-low)/day+low/night),0)
 el('estimate').textContent='About '+Math.ceil(calls)+' Calendar event requests per day on this display.'+(boost?' Faster checks will add requests.':'')
}
el('refreshOptions').oninput=el('refreshOptions').onchange=estimate
function refreshSettings(){
 const r=timings()
 el('refreshOptions').open=false
 const hours=config.lowHours||defaultHours
 el('lowStart').value=hours.start
 el('lowEnd').value=hours.end
 rateSelect(el('dayRate'),r.day,false);rateSelect(el('nightRate'),r.night,false)
 el('boost').checked=r.boost
 replaceContent(el('rates'))
 const names=config.labels||config.names||[config.name||'Calendar']
 names.forEach((name,i)=>{
   const label=text(el('rates'),'label',name+' · fixed interval')
   rateSelect(text(label,'select',''),r.rates[i]||0,true)
 })
 estimate()
}
let lastAttempt=0,failures=0,retryAt=0,pollTimer=0
function cadence(now,i=0){
 const r=timings()
 if(r.rates[i])return r.rates[i]*minute
 if(lowUseAt(now))return r.night*minute
 if(r.boost&&config.snapshot?.rows.some(([start,,all,,,slot=0])=>slot===i&&!all&&start>now&&start-now<=900000))return 30000
 return r.day*minute
}
function deadlines(now){
 const snap=config.snapshot
 return Array.from({length:config.names?.length||1},(_,i)=>{
   const source=snap?.sources?.[i]
   if(!source)return 0
   const stamp=source.tried||source.checkedAt||source.read
   if(stamp>now)return 0
   return stamp+(source.tried?Math.max(5*minute,cadence(now,i)):cadence(now,i))
 })
}
function planWarning(now){
 const snap=config.snapshot
 quietUntil=!failures&&snap?.sources&&!snap.failed?.length?Math.min(...deadlines(now))+30000:0
}
function schedulePoll(){
 clearTimeout(pollTimer)
 if(!config.id||document.hidden||busy||switching||choosing)return
 const now=Date.now(),due=failures?retryAt:Math.min(...deadlines(now))
 pollTimer=setTimeout(poll,Math.min(30000,Math.max(0,due-now)))
}
function poll(){
 if(document.hidden||!config.id||busy||switching||choosing)return
 const now=Date.now()
 if(!lock&&navigator.wakeLock)wake()
 planWarning(now)
 const due=deadlines(now).map((t,i)=>t<=now?i:-1).filter(i=>i>=0)
 if(failures?(now>=retryAt||now<lastAttempt):due.length)return sync(due.length?due:undefined)
 if(!failures&&config.snapshot&&!staleSince(now)&&!signInLost)checkIn(config.id,config.snapshot)
 schedulePoll()
}
function synced(){
 failures=retryAt=0
 planWarning(Date.now())
}
async function sync(slots){
 if(busy||switching||choosing||!config.id||document.hidden)return
 busy=true;lastAttempt=Date.now();status()
 const id=config.id
 try{
  const result=await call('sync',id,slots?{slots}:{})
  if(slots&&slots.length<(config.names?.length||1)&&JSON.stringify(result.checked)!==JSON.stringify(slots))throw Error()
  if(!switching&&config.id===id&&JSON.parse(localStorage.getItem(storageKey)||'{}').id===id){
   saveSnapshot(id,result);signInLost=false;error='';synced()
   if(config.snapshot.failed.length){
    quietUntil=0
    if(config.snapshot.expired.length)signInLost=true
    error='Using saved plans for '+config.snapshot.failed.map(i=>config.labels[i]).join(', ')+'. Check calendar access. Automatic check-ins paused.'
   }else checkIn(id,config.snapshot)
   tick()
  }
 }catch(e){
  if(switching||config.id!==id||JSON.parse(localStorage.getItem(storageKey)||'{}').id!==id)return
  if(e.status===409||e.status===401)signInLost=true
  failures=Math.min(failures+1,6)
  const delay=signInLost?900000:Math.min(900000,30000*2**(failures-1))
  retryAt=Date.now()+delay
  quietUntil=0
  error=describe(e)
  tick()
 }finally{
  busy=false;status();readyToReload()
  schedulePoll()
 }
}
async function start(mode='edit'){
 if(typeof mode!=='string')mode='edit'
 if(switching)return
 if(mode==='replace'&&!confirm('Replace all calendars? Previous plans stay until you save. A different account clears contact details and preferences.'))return
 if(config.id&&checkin&&!confirm('Saving a new calendar selection will remove the check-in link. You will need to set it up again. Continue?'))return
 switching=true
 try{
  sessionStorage.setItem('today.mode',mode)
  const {url}=await call('start')
  if(!url)throw Error()
  location.assign(url)
 }catch(e){switching=false;schedulePoll();error=notice.textContent=describe(e);status()}
}
el('connect').onclick=()=>start(choosing?pickerMode:'edit')
el('manage').onclick=el('reconnect').onclick=()=>start('edit')
el('linkAccount').onclick=()=>start('add')
el('switch').onclick=()=>start('replace')
el('retry').onclick=()=>sync()
el('forget').onclick=async()=>{
 if(!confirm('Sign out of Today and remove this display’s saved calendar?'))return
 switching=true
 try{await call('logout');localStorage.removeItem(contactKey);reset();location.replace('/')}
 catch(e){switching=false;schedulePoll();error='Could not sign out. '+describe(e);status()}
}
// Slot order follows the order of selection, independent of Google's list order.
const picked=[]
let pickerMode='edit',accountName='',originalCount=0
function refreshPicker(){
 const n=picked.length,hasNew=picked.some(box=>box.previous===undefined)
 for(const box of el('picker').querySelectorAll('input')){
   const slot=picked.indexOf(box)
   box.disabled=slot<0&&n===5
   const label=box.parentElement
   label.classList.toggle('checked',slot>=0)
   label.classList.toggle('unavailable',box.disabled)
   label.lastElementChild.textContent=slot<0?'':String(slot+1)
   label.lastElementChild.dataset.slot=slot
 }
 const removing=!hasNew&&n>0&&n<originalCount
 el('chosenCount').textContent=n+' of 5 selected'+(n===5?' · Untick one to swap.':removing?' · Only ticked calendars will stay.':!hasNew&&n?' · Tick a calendar from this account.':'')
 el('selectCalendar').textContent=removing?'Keep selected calendars':'Show plans'
 el('selectCalendar').disabled=!hasNew&&!removing
 el('addAnother').hidden=n===5
 el('addAnother').disabled=!hasNew
}
function calendarChoice(parent,title,id,previous){
 const label=text(parent,'label','')
 const box=text(label,'input','')
 box.type='checkbox';box.value=id;box.previous=previous
 text(label,'span',title)
 const number=text(label,'b','','source')
 number.setAttribute('aria-hidden','true')
 box.onchange=()=>{
   if(box.checked)picked.push(box)
   else picked.splice(picked.indexOf(box),1)
   refreshPicker()
 }
 return box
}
function clearPicker(){
 picked.length=0
 for(const key of ['calendars','priorCalendars','pickerStatus'])replaceContent(el(key))
 el('accountHeading').textContent='Signed-in account'
 accountName=''
 el('picker').hidden=true;el('backToPlans').hidden=true
 document.body.classList.remove('picking')
}
let choiceTimer
function extendChoice(){
 clearTimeout(choiceTimer)
 if(config.id&&choosing)choiceTimer=setTimeout(()=>{
   if(el('backToPlans').disabled)extendChoice()
   else cancelChoice()
 },180000)
}
for(const kind of ['pointerdown','keydown','input','scroll'])el('landing').addEventListener(kind,extendChoice,{passive:true})
function cancelChoice(){
 if(pairing)call('cancel',pairing).catch(()=>{})
 clearTimeout(choiceTimer);choosing=false;pairing='';clearPicker()
 notice.textContent='';apply();resume()
}
el('backToPlans').onclick=cancelChoice
async function pick(){
 choosing=true;extendChoice();apply()
 el('backToPlans').hidden=!config.id
 notice.textContent='Loading calendars…'
 try{
  pickerMode=sessionStorage.getItem('today.mode')||'edit'
  sessionStorage.removeItem('today.mode')
  const list=await call('list',config.id||'')
  if(!choosing)return
  pairing=list.id
  if(!list.items.length&&!config.id){notice.textContent='No readable calendars. Try a different account.';return}
  const mainAccount=list.items.find(c=>c.primary)
  accountName=mainAccount?.id||mainAccount?.name||'Google account'
  el('accountHeading').textContent=accountName
  const boxes=new Map()
  for(const calendar of list.items){
    const name=calendar.name+(calendar.primary?' (main)':'')
    boxes.set(calendar.id,calendarChoice(el('calendars'),name,calendar.id))
  }
  let missing=false
  originalCount=config.id?(config.names?.length||1):0
  if(config.id&&pickerMode!=='replace'){
    const names=config.names||[config.name||'Saved calendar']
    names.forEach((name,i)=>{
      const match=list.matches?.find(item=>item.slot===i)
      const previous=config.accounts?.[i]
      const box=match?boxes.get(match.id):calendarChoice(el('priorCalendars'),name+(previous?' · '+previous:''),'',i)
      if(!box){missing=true;return}
      box.checked=true;picked.push(box)
    })
  }
  el('priorGroup').hidden=!el('priorCalendars').childElementCount
  el('missingChoice').hidden=!missing
  refreshPicker()
  el('picker').hidden=false
  document.body.classList.add('picking')
  el('pickerHeading').focus()
  el('landing').scrollTop=0
  el('connect').textContent='Choose a different sign-in instead'
  notice.textContent=''
 }catch(e){notice.textContent=describe(e)}
}
el('selectCalendar').onclick=()=>saveChoice(false)
el('addAnother').onclick=()=>saveChoice(true)
async function saveChoice(another){
 if(!picked.length||picked.length>5||el('selectCalendar').disabled)return
 const status=el('pickerStatus')
 for(const k of ['backToPlans','connect','newGroup','priorGroup','addAnother','selectCalendar'])el(k).disabled=true
 status.textContent='Loading plans…'
 navigator.storage?.persist?.().catch(()=>{})
 try{
  const calendars=picked.filter(box=>box.previous===undefined).map(box=>box.value)
  const result=await call('choose',pairing,{stage:true,calendars,previous:config.id||'',order:picked.map(box=>box.previous??null)})
  if(!result.names||result.names.length!==picked.length)throw Error()
  if((JSON.parse(localStorage.getItem(storageKey)||'{}').id||'')!==(config.id||'')){location.reload();return}
  result.names=result.names.map((name,i)=>name??config.names?.[picked[i].previous]??config.name??'Saved calendar')
  result.name=result.names[0]
  result.accounts=picked.map(box=>box.previous===undefined?accountName:config.accounts?.[box.previous]||'Previously connected')
  saveSnapshot(pairing,result,true);lastAttempt=Date.now();synced()
  clearTimeout(choiceTimer);pairing='';clearPicker();notice.textContent=''
  wake()
  // Acknowledge the cached snapshot without reading every calendar twice.
  try{await call('activate',config.id);schedulePoll()}
  catch(e){error=describe(e);failures=1;retryAt=Date.now()+30000;schedulePoll();settings();return}
  if(another&&!error)await start('add')
  else if(another)settings()
 }catch(e){status.textContent=describe(e)}
 finally{
  for(const k of ['backToPlans','connect','newGroup','priorGroup'])el(k).disabled=false
  refreshPicker()
 }
}
el('form').onsubmit=e=>{
 e.preventDefault()
 if(el('save').disabled)return
 const next={...config,settingsButton:el('settingsButton').checked,autoReload:el('autoReload').checked}
 next.lowHours=readHours()
 if(!next.lowHours){
  el('refreshOptions').open=true;estimate()
  el(!el('lowStart').value?'lowStart':'lowEnd').focus()
  return
 }
 const settingsRates=chosenRates(),was=timings()
 if(config.refresh||settingsRates.day!==was.day||settingsRates.night!==was.night||settingsRates.boost!==was.boost||settingsRates.rates.some(Boolean))next.refresh=settingsRates
 for(const k of selects)next[k]=el(k).selectedIndex
 if(config.names?.length>1)next.labels=[...el('current').querySelectorAll('input')].map((input,i)=>input.value.trim()||calendarLabel(config.names[i],i))
 try{
  if(next.labels&&new Set(next.labels.map(v=>v.toLowerCase())).size!==next.labels.length){
   error='Please give each calendar a different short name.';el('advanced').open=true;status();el('current').querySelector('input').focus();return
  }
  const place=chosenPlace()
  if(place===false){el('advanced').open=true;return}
  if(!saveCheckin())return
  next.place=place
  const updated=Object.fromEntries(contactFields.map(k=>[k,el(k).value.trim()]))
  if(draftPhoto)updated.photo=draftPhoto
  localStorage.setItem(contactKey,JSON.stringify(updated))
  contact=updated;showContact()
  if(error.startsWith('Please give each calendar'))error=''
  storeConfig(next);planWarning(Date.now());tick();schedulePoll();dialog.close()
 }catch{error='Cannot save settings on this device.';status()}
}
el('cancel').onclick=()=>dialog.close()
let waking=false
async function wake(){
 if(!document.hidden&&!lock&&!waking&&navigator.wakeLock){
  waking=true
  try{lock=await navigator.wakeLock.request('screen')
   lock.onrelease=()=>{lock=null;status()}
  }catch{}finally{waking=false}
 }
 status()
}
const updateStatus=el('updateStatus'),updateButton=el('updateNow')
let registration=null,reloadPending=false
function readyToReload(){
 if(!reloadPending||dialog.open||switching||busy||choosing||document.hidden||config.autoReload===false)return
 location.reload()
}
function installed(){
 reloadPending=true
 updateStatus.textContent='Update ready. Save your settings before reloading.'
 updateButton.textContent='Reload now'
 updateButton.disabled=false
 readyToReload()
}
function follow(worker){
 updateStatus.textContent='Downloading update…'
 updateButton.disabled=true
 function changed(){
  if(worker.state==='redundant'){
   updateStatus.textContent='Update failed. Your current version still works.'
   updateButton.disabled=false
  }
 }
 worker.addEventListener('statechange',changed)
 changed()
}
async function checkUpdates(){
 if(reloadPending){
  if(confirm('Reload Today? Unsaved settings will be lost.'))location.reload()
  return
 }
 if(!registration||updateButton.disabled)return
 updateButton.disabled=true
 updateStatus.textContent='Checking for updates…'
 try{
  if(navigator.onLine===false)throw Error()
  await registration.update()
  if(reloadPending)return
  if(registration.installing||registration.waiting)return
  updateStatus.textContent='Up to date. Checked at '+new Date().toLocaleTimeString('en-GB')
 }catch{
  updateStatus.textContent=navigator.onLine===false?'Could not check for updates. Try again when online.':'Could not check for updates. Try again later.'
 }
 updateButton.disabled=false
}
updateButton.onclick=checkUpdates
dialog.addEventListener('close',readyToReload)
if('serviceWorker' in navigator){
 let controlled=!!navigator.serviceWorker.controller
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(controlled)installed()
  controlled=true
 })
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(reg=>{
  registration=reg;offlineReady=true;status()
  if(!reloadPending){
   updateButton.disabled=false
   updateStatus.textContent='Checks hourly while open.'
  }
  reg.addEventListener('updatefound',()=>{if(reg.installing)follow(reg.installing)})
  if(reg.installing)follow(reg.installing)
  setInterval(()=>{if(!document.hidden&&!reloadPending)checkUpdates()},3600000)
 }).catch(()=>{updateStatus.textContent='Update service unavailable. Reopen Today online.'})
}else updateStatus.textContent='This browser cannot install offline updates.'
function resume(){
 if(choosing)return
 readyToReload()
 if(document.hidden)return
 if(config.id&&JSON.parse(localStorage.getItem(storageKey)||'{}').id!==config.id){location.reload();return}
 apply()
 if(config.id){planWarning(Date.now());tick();poll()}
}
window.addEventListener('storage',e=>{
 if(!e.key||e.key===checkinKey)changeLink(currentLink())
 if(!e.key||e.key===storageKey){
 if(JSON.parse(e.newValue||'{}').id!==config.id)location.reload()
}})
document.addEventListener('visibilitychange',resume)
window.addEventListener('online',()=>{if(failures)retryAt=0;resume()})
window.addEventListener('pageshow',()=>{switching=false;resume()})
document.addEventListener('pointerup',()=>{if(config.id)wake()})
// pageshow starts the schedule, including when returning from browser history.
showContact();apply()
const flow=location.hash.slice(1)
if(flow)history.replaceState(null,'','/')
if(flow==='choose')pick()
else notice.textContent=({
 session:'Sign-in session expired. Try connecting in the same browser.',
 failed:'Google sign-in failed. Check the site configuration and try again.',
 cancelled:'Google sign-in cancelled.',
 permissions:'Allow both read permissions so Today can list calendars and show events.'
})[flow]||''
