'use strict'
const storageKey='today.display.2',contactKey='today.contact.1',dialog=el('prefs')
const contactFields=['contactName','contactPhone','contactMessage']
let contact={}
try{contact=JSON.parse(localStorage.getItem(contactKey)||'{}')}catch{}
const selects=['spacing','clockStyle','format','size','theme','past','night','soon','weather','unit','words','clothing','scroll','focusMode','previewDay']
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
 replaceContent(el('current'))
 if(config.names?.length>1){
  text(el('current'),'p','Short names appear alongside appointments. Colours follow your theme.')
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
  if(config.id!==id||checkin!==link||choosing||switching||dialog.open||document.hidden||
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
 const {from,until,read,failed=[]}=result
 if(!Array.isArray(result.rows)||read<0||![from,until,read].every(Number.isSafeInteger)||until<=from||
    !Array.isArray(failed)||failed.length>=count||failed.some(i=>!Number.isInteger(i)||i<0||i>=count)||
    !result.rows.every(row=>validRow(row,count)&&!failed.includes(row[5]??0))||
    (failed.length&&(!old||replacing))||count>5||
    (names&&(!Array.isArray(names)||!names.length||names.some(n=>typeof n!=='string'))))throw Error()
 const labels=names?.map((name,i)=>{
   const label=calendarLabel(name,i)
   return prior.labels?.[i]||(names.filter((n,j)=>calendarLabel(n,j)===label).length>1?label.slice(0,21)+' '+(i+1):label)
 })
 const sources=Array.from({length:count},(_,i)=>{
   if(!failed.includes(i))return {from,until,read}
   const previous=old.sources?.[i]||old
   return {from:previous.from,until:previous.until,read:previous.read}
 })
 const snapshot={sources,failed,rows:result.rows.concat(failed.length?old.rows.filter(r=>failed.includes(r[5]??0)):[]),
   from:Math.max(...sources.map(s=>s.from)),until:Math.min(...sources.map(s=>s.until)),read:Math.min(...sources.map(s=>s.read))}
 const next={...prior,id,name:result.name||prior.name,names,labels,snapshot}
 if(replacing){
   // localStorage.setItem is atomic. Do not erase the old display if it fails.
   const same=!!config.id&&result.sameOwner===true
   if(same){
    if(result.sameSelection&&config.labels?.length===count)next.labels=config.labels
    for(const k of [...selects,'autoReload','settingsButton','place'])if(k in config)next[k]=config[k]
   }
   localStorage.setItem(storageKey,JSON.stringify(next))
   if(!same){
    localStorage.removeItem(contactKey);contact={};localStorage.removeItem(weatherKey);reading=null
   }
   localStorage.removeItem(checkinKey);changeLink('')
   config=next;choosing=false;signInLost=false;error='';quietUntil=0;showContact();apply()
 }else storeConfig(next)
}
// Check the local clock every 30 seconds. Only contact Google when due.
// The 15-minute approach window is independent of the visual Soon setting.
// A longer interval only takes effect after a successful sync at the new cadence.
let lastAttempt=0,lastInterval=0,failures=0,retryAt=0,resync=false,pollTimer=0
function cadence(now){
 const h=new Date(now).getHours()
 if(config.snapshot?.rows.some(([start,end,all])=>!all&&start>now&&start-now<=900000))return 30000
 if(h>=6&&h<21)return 120000
 return checkin?checkinEvery:900000
}
function schedulePoll(){
 clearTimeout(pollTimer)
 if(!config.id||document.hidden||busy||switching||choosing)return
 const now=Date.now(),due=failures?retryAt:lastAttempt+Math.min(lastInterval,cadence(now))
 // Recheck the approach window and day/night transitions even on quiet nights.
 pollTimer=setTimeout(poll,Math.min(30000,Math.max(0,due-now)))
}
function poll(){
 if(document.hidden||!config.id||busy)return
 const now=Date.now()
 if(!lock&&navigator.wakeLock)wake()
 if(!switching&&(now<lastAttempt||now>=(failures?retryAt:lastAttempt+Math.min(lastInterval,cadence(now)))))return sync()
 schedulePoll()
}
function synced(){
 failures=retryAt=0
 const now=Date.now()
 lastInterval=cadence(now)
 quietUntil=lastInterval>=staleAfter?now+lastInterval+30000:0
}
async function sync(){
 if(busy||switching||choosing||!config.id||document.hidden)return
 busy=true;lastAttempt=Date.now();status()
 const id=config.id
 try{
  const result=await call('sync',id)
  if(!switching&&config.id===id&&JSON.parse(localStorage.getItem(storageKey)||'{}').id===id){
   saveSnapshot(id,result);signInLost=false;error='';synced()
   if(result.failed?.length){
    quietUntil=0;lastInterval=Math.min(lastInterval,120000)
    error='Using saved plans for '+result.failed.map(i=>config.labels[i]).join(', ')+'. Check calendar access. Automatic check-ins paused.'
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
  if(resync){resync=false;sync()}else schedulePoll()
 }
}
async function start(){
 if(switching)return
 if(config.id&&!choosing&&!confirm('Choose calendars again? Saved plans stay until the new selection succeeds. Set up check-ins again afterwards. A different or unrecognised account also clears contact details and preferences.'))return
 switching=true
 try{
  const {url}=await call('start')
  if(!url)throw Error()
  location.assign(url)
 }catch(e){switching=false;schedulePoll();error=notice.textContent=describe(e);status()}
}
el('connect').onclick=el('switch').onclick=el('reconnect').onclick=start
el('retry').onclick=sync
el('forget').onclick=async()=>{
 if(!confirm('Sign out of Today and remove this display’s saved calendar?'))return
 switching=true
 try{await call('logout');localStorage.removeItem(contactKey);reset();location.replace('/')}
 catch(e){switching=false;schedulePoll();error='Could not sign out. '+describe(e);status()}
}
// Slot order follows the order of selection, independent of Google's list order.
const picked=[]
function refreshPicker(){
 const n=picked.length
 for(const box of el('calendars').querySelectorAll('input')){
   const slot=picked.indexOf(box)
   box.disabled=slot<0&&n===5
   const label=box.nextElementSibling
   label.className=slot<0?'':'source'
   label.dataset.slot=slot
 }
 el('chosenCount').textContent=n+' of 5 selected'+(n===5?' · Untick one to choose another.':'')
 el('selectCalendar').disabled=!n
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
 clearTimeout(choiceTimer);choosing=false;pairing='';picked.length=0;replaceContent(el('calendars'))
 el('picker').hidden=true;el('backToPlans').hidden=true
 notice.textContent='';apply();resume()
}
el('backToPlans').onclick=cancelChoice
async function pick(){
 choosing=true;extendChoice();apply()
 el('backToPlans').hidden=!config.id
 notice.textContent='Loading calendars…'
 try{
  const list=await call('list')
  if(!choosing)return
  pairing=list.id
  if(!list.items.length){notice.textContent='No readable calendars. Try a different account.';return}
  for(const calendar of list.items){
   const name=calendar.name+(calendar.primary?' (primary)':'')
   const label=text(el('calendars'),'label','')
   const box=text(label,'input','')
   box.type='checkbox';box.value=calendar.id
   text(label,'span',name)
   box.onchange=()=>{
    if(box.checked)picked.push(box)
    else picked.splice(picked.indexOf(box),1)
    refreshPicker()
   }
  }
  refreshPicker()
  el('picker').hidden=false
  el('connect').textContent='Use another account'
  notice.textContent=''
 }catch(e){notice.textContent=describe(e)}
}
el('selectCalendar').onclick=async()=>{
 if(!picked.length||picked.length>5)return
 el('backToPlans').disabled=el('connect').disabled=true
 el('calendars').parentElement.disabled=true
 el('selectCalendar').disabled=true;notice.textContent='Loading plans…'
 navigator.storage?.persist?.().catch(()=>{})
 try{
  const result=await call('choose',pairing,{stage:true,calendars:picked.map(box=>box.value)})
  if(!result.names||result.names.length!==picked.length)throw Error()
  if((JSON.parse(localStorage.getItem(storageKey)||'{}').id||'')!==(config.id||'')){location.reload();return}
  saveSnapshot(pairing,result,true);lastAttempt=Date.now();synced()
  clearTimeout(choiceTimer);pairing='';el('backToPlans').hidden=true
  sync()
  picked.length=0;replaceContent(el('calendars'));el('picker').hidden=true;notice.textContent=''
  wake()
 }catch(e){notice.textContent=describe(e)}
 finally{el('backToPlans').disabled=el('connect').disabled=false;el('calendars').parentElement.disabled=false;refreshPicker()}
}
el('form').onsubmit=e=>{
 e.preventDefault()
 if(el('save').disabled)return
 const next={...config,settingsButton:el('settingsButton').checked,autoReload:el('autoReload').checked}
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
  storeConfig(next);schedulePoll();dialog.close()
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
 if(config.id){wake();if(busy)resync=true;else sync()}
}
window.addEventListener('storage',e=>{
 if(!e.key||e.key===checkinKey)changeLink(currentLink())
 if(!e.key||e.key===storageKey){
 if(JSON.parse(e.newValue||'{}').id!==config.id)location.reload()
}})
document.addEventListener('visibilitychange',resume)
window.addEventListener('online',resume)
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
