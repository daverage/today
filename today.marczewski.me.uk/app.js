'use strict'
const storageKey='today.display.2',contactKey='today.contact.1',dialog=el('prefs')
const contactFields=['contactName','contactPhone','contactMessage']
let contact={}
try{contact=JSON.parse(localStorage.getItem(contactKey)||'{}')}catch{}
let config={},busy=false,lock=null,error='',offlineReady=false,firstTap=0,taps=0
try{localStorage.removeItem('today.display.1');config=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
function apply(){
 document.body.classList.toggle('welcome',!config.id)
 show(config.snapshot||{},!!config.format,config.size??1,config.theme??0,config.past??0,config.night??0)
}
// Kept apart from the calendar so that signing in again does not lose it.
function showContact(){
 for(const k of contactFields)el(k+'View').textContent=contact[k]||''
 el('contact').hidden=!contactFields.some(k=>contact[k])
}
function status(){
 const stamp=config.snapshot?.read
 el('status').textContent=[error,stamp?'Last successful sync '+new Date(stamp).toLocaleString('en-GB'):''].filter(Boolean).join('\n')
 el('health').textContent=(offlineReady?'Offline app ready':'Offline app not yet available')+' · '+(lock?'Screen wake lock active':'Check auto-lock settings')
}
function settings(){
 if(dialog.open)return
 el('current').textContent=config.name||''
 for(const k of ['format','size','theme','past','night'])el(k).selectedIndex=config[k]??(k==='size'?1:0)
 for(const k of contactFields)el(k).value=contact[k]||''
 loadAlerts()
 status();dialog.showModal();el('cancel').focus();dialog.scrollTop=0
}
el('clock').addEventListener('pointerup',()=>{
 const t=performance.now()
 if(!taps||t-firstTap>2400){firstTap=t;taps=0}
 if(++taps===5){taps=0;settings()}
})
function storeConfig(next){
 localStorage.setItem(storageKey,JSON.stringify(next))
 config=next;apply()
}
const notice=el('notice')
function showAlerts(a){
 el('alerts').hidden=!a.available&&!a.email
 el('alertEmail').value=a.email
 el('alertHours').value=String(a.hours)
 el('alertStatus').textContent=!a.email?'Off':a.confirmed?'On':'Waiting: open the link in the email to turn alerts on.'
}
async function loadAlerts(){
 el('alerts').hidden=true
 if(!config.id)return
 try{showAlerts(await call('alerts',config.id))}catch{}
}
const saveAlerts=(id,email,hours,name)=>call('alert-save',id,{email,hours:Number(hours),name})
el('alertSave').onclick=async()=>{
 const field=el('alertEmail')
 if(!field.checkValidity()){el('alertStatus').textContent='Check the email address.';return}
 el('alertSave').disabled=true;el('alertStatus').textContent='Saving…'
 try{showAlerts(await saveAlerts(config.id,field.value,el('alertHours').value,config.name))}
 catch(e){el('alertStatus').textContent=describe(e)}
 finally{el('alertSave').disabled=false}
}
let pairing='',switching=false
async function call(action,id='',payload={}){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),30000)
 try{
  const r=await fetch('./api.php?action='+action,{method:'POST',cache:'no-store',redirect:'error',
   headers:{'Content-Type':'application/json','X-Today':'2','X-Display':id},
   body:JSON.stringify(payload),signal:c.signal})
  const data=await r.json()
  if(!r.ok)throw Object.assign(new Error(data.error||'Please try again.'),{status:r.status})
  return data
 }finally{clearTimeout(timer)}
}
function describe(e){
 if(e.name==='QuotaExceededError')return 'Storage full. Free space and reconnect.'
 return e.status?e.message:'Cannot connect. Check your internet connection and retry.'
}
function reset(){
 localStorage.removeItem(storageKey);config={};error='';apply();dialog.close()
}
function saveSnapshot(id,result){
 if(!Array.isArray(result.rows)||!Number.isFinite(result.read)||!(result.until>result.from))throw Error()
 storeConfig({...config,id,name:result.name||config.name,snapshot:result})
}
async function sync(){
 if(busy||switching||!config.id||document.hidden)return
 busy=true
 const id=config.id
 try{
  const result=await call('sync',id)
  if(!switching&&config.id===id&&JSON.parse(localStorage.getItem(storageKey)||'{}').id===id){
   saveSnapshot(id,result);error=''
  }
 }catch(e){
  if(e.status===409)reset()
  error=describe(e)
 }finally{busy=false;status()}
}
async function start(){
 if(switching)return
 if(config.id&&!confirm('Clear this display and choose a Google account and calendar again?'))return
 switching=true
 try{
  const {url}=await call('start')
  reset();location.assign(url)
 }catch(e){switching=false;error=notice.textContent=describe(e);status()}
}
el('connect').onclick=el('switch').onclick=start
el('forget').onclick=async()=>{
 if(!confirm('Sign out of Today and remove this display’s saved calendar?'))return
 switching=true
 try{await call('logout');localStorage.removeItem(contactKey);reset();location.replace('/')}
 catch(e){switching=false;error='Connect to the internet to sign out, or clear this site’s data in your browser.';status()}
}
async function pick(){
 notice.textContent='Loading calendars…'
 try{
  const list=await call('list')
  pairing=list.id
  if(!list.items.length){notice.textContent='No readable calendars. Try a different account.';return}
  for(const calendar of list.items){
   const name=calendar.name+(calendar.primary?' (primary)':'')
   el('calendars').add(new Option(name,calendar.id))
  }
  el('picker').hidden=false
  el('setupAlerts').hidden=!list.alerts
  el('setupEmail').value=list.email||''
  el('connect').textContent='Use another account'
  notice.textContent=''
 }catch(e){notice.textContent=describe(e)}
}
el('selectCalendar').onclick=async()=>{
 const email=el('setupAlerts').hidden?'':el('setupEmail').value.trim()
 if(email&&!el('setupEmail').checkValidity()){notice.textContent='Check the email address, or leave it empty.';return}
 el('selectCalendar').disabled=true;notice.textContent='Loading plans…'
 navigator.storage?.persist?.().catch(()=>{})
 try{
  const result=await call('choose',pairing,{calendar:el('calendars').value})
  saveSnapshot(pairing,result)
  // The display is already showing. A failed email can be retried in settings.
  if(email)saveAlerts(pairing,email,3,result.name).catch(()=>{})
  el('calendars').replaceChildren();el('picker').hidden=true;notice.textContent=''
  wake()
 }catch(e){notice.textContent=describe(e)}
 finally{el('selectCalendar').disabled=false}
}
el('form').onsubmit=e=>{
 e.preventDefault()
 const next={...config}
 for(const k of ['format','size','theme','past','night'])next[k]=el(k).selectedIndex
 try{
  contact=Object.fromEntries(contactFields.map(k=>[k,el(k).value.trim()]))
  localStorage.setItem(contactKey,JSON.stringify(contact));showContact()
  storeConfig(next);dialog.close()
 }catch{error='Cannot save settings on this device.';status()}
}
el('cancel').onclick=()=>dialog.close()
async function wake(){
 if(!document.hidden&&!lock&&navigator.wakeLock){
  try{lock=await navigator.wakeLock.request('screen')
   lock.onrelease=()=>{lock=null;status()}
  }catch{}
 }
 status()
}
if('serviceWorker' in navigator){
 let controlled=!!navigator.serviceWorker.controller
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled)location.reload();controlled=true})
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(reg=>{
  offlineReady=true;status()
  setInterval(()=>{if(!document.hidden)reg.update().catch(()=>{})},3600000)
 }).catch(()=>status())
}
function resume(){
 if(document.hidden)return
 if(config.id&&JSON.parse(localStorage.getItem(storageKey)||'{}').id!==config.id){location.reload();return}
 apply()
 if(config.id){wake();sync()}
}
window.addEventListener('storage',e=>{if(!e.key||e.key===storageKey){
 if(JSON.parse(e.newValue||'{}').id!==config.id)location.reload()
}})
document.addEventListener('visibilitychange',resume)
window.addEventListener('online',resume)
window.addEventListener('pageshow',resume)
document.addEventListener('pointerup',()=>{if(config.id)wake()})
setInterval(()=>{if(!document.hidden&&config.id){wake();sync()}},30000)
showContact();apply()
const flow=location.hash.slice(1)
if(flow)history.replaceState(null,'','/')
if(flow==='choose'&&!config.id)pick()
else notice.textContent=({
 session:'Sign-in session expired. Try connecting in the same browser.',
 failed:'Google sign-in failed. Check the site configuration and try again.',
 cancelled:'Google sign-in cancelled.',
 permissions:'Allow both read permissions so Today can list calendars and show events.'
})[flow]||''
