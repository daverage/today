// Weather is secondary: nothing here may affect the clock, the plans or the check-ins.
// The browser asks Open-Meteo directly. The place never goes to our server.
const weatherKey='today.weather.1',weatherEvery=30*60000,weatherOld=2*3600000
const weatherBox=document.createElement('div')
weatherBox.id='weatherView'
weatherBox.setAttribute('role','region');weatherBox.setAttribute('aria-label','Weather')
let reading=null,weatherBusy=false,weatherRetry=0,weatherDrawn='',places=[]
try{reading=JSON.parse(localStorage.getItem(weatherKey)||'null')}catch{}
const placeId=()=>config.place?config.place.lat+','+config.place.lon:''
function currentReading(now){
 const age=now-reading?.at
 return config.id&&config.weather&&config.place&&reading?.place===placeId()&&age>-300000&&age<weatherOld?reading:null
}
// Codes are from the World Meteorological Organization: [icon, words].
function sky(code,day=true){
 if(code<=1)return day?['sun','Sunny']:['moon','Clear']
 if(code===2)return [day?'part':'cloud','Some cloud']
 if(code===3)return ['cloud','Cloudy']
 if(code<=48)return ['fog','Foggy']
 if(code<=55)return ['rain','Light rain']
 if([56,57,66,67].includes(code))return ['rain','Icy rain']
 if(code<=65)return ['rain','Rain']
 if(code<=77||code===85||code===86)return ['snow','Snow']
 if(code<=82)return ['rain','Showers']
 return ['storm','Thunder']
}
function falling(code){
 return code<=48?'':code>=95?'Thunder':code>=71&&code<=77||code===85||code===86?'Snow':'Rain'
}
const clockTime=t=>hour(new Date(t))+(use24?'':' '+period(new Date(t)))
// The rest of today, up to 9pm, matters more than this minute.
function outlook(r,now){
 const day=new Date(now).toDateString()
 const left=r.hours.filter(([t])=>t>now&&new Date(t).toDateString()===day&&new Date(t).getHours()<21)
 const current=falling(r.code)
 let later='',change=false
 if(left.length){
  if(current){
   const dry=left.findIndex(([,,code],i)=>!falling(code)&&!falling(left[i+1]?.[2]??0))
   change=dry>=0
   later=change?'Dry from '+clockTime(left[dry][0]):current+(new Date(now).getHours()<17?' all day':' all evening')
  }else{
   const wet=left.find(([,,code])=>falling(code))
   change=!!wet
   later=wet?falling(wet[2])+' from '+clockTime(wet[0]):'Staying dry'
  }
 }
 // No clothing advice in the evening or at night, when it might prompt someone to go out.
 let wear='';const h=new Date(now).getHours()
 if(h>=7&&h<19){
  const feels=Math.min(r.feels,...left.map(x=>x[3])),wet=current||left.some(x=>falling(x[2]))
  wear=feels<5?(wet?'a warm raincoat':'a warm coat'):wet?'a raincoat':feels<13?'a coat':feels>=23?'light clothes':''
  if(wear)wear='Going out? Wear '+wear
 }
 return {later,change,wear}
}
const degrees=c=>Math.round(config.unit?c*9/5+32:c)+'°'+(config.unit?'F':'C')
function weatherIcon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true')
 use.setAttribute('href','#w-'+name);svg.append(use)
 return svg
}
// detail: 2 shows everything, 1 leaves out clothing, 0 leaves out the outlook too.
function placeWeather(mode,r,now,detail=2){
 const [icon,words]=sky(r.code,r.day),{later,change,wear}=outlook(r,now),temp=degrees(r.temp),brief=!!config.words
 const heading=document.querySelector('h1')
 // The icon is described only when its words are not beside it.
 const describe=()=>{if(!weatherBox.textContent.includes(words)){const svg=weatherBox.firstChild;svg.removeAttribute('aria-hidden');svg.setAttribute('role','img');svg.setAttribute('aria-label',words)}}
 replaceContent(weatherBox,weatherIcon(icon))
 document.body.dataset.weather=mode
 if(mode===1){
  heading.append(weatherBox)
  const label=text(weatherBox,'span','')
  const choices=brief?[temp]:[...(change?[words+' · '+temp+' · '+later]:[]),words+' · '+temp,temp]
  const edge=heading.getBoundingClientRect().right-parseFloat(getComputedStyle(heading).paddingRight)+1
  for(const choice of choices){
   label.textContent=choice
   if(weatherBox.getBoundingClientRect().right<=edge)return describe()
  }
  weatherBox.remove();return
 }
 if(mode===2)document.querySelector('header').after(weatherBox)
 else document.querySelector('header').append(weatherBox)
 text(weatherBox,'span',temp,'temp')
 if(!brief){
  text(weatherBox,'span',words,'words')
  if(later&&detail)text(weatherBox,'span',later,'later')
 }
 if(config.clothing&&wear&&detail>1)text(weatherBox,'span',wear,'wear')
 describe()
}
function drawWeather(){
 try{
  // With weather or contact details the clock stays at the top, so that it never moves.
  document.body.classList.toggle('anchored',!!config.weather||!el('contact').hidden)
  const now=Date.now(),r=currentReading(now)
  const key=r?JSON.stringify([r,new Date(now).getHours(),config.weather,config.unit,config.words,config.clothing,use24,innerWidth,innerHeight,
   clockStyle,config.size,el('contact').offsetHeight]):''
  if(key===weatherDrawn)return
  weatherDrawn=key
  if(!r){hideWeather();return}
  // Sideways, the left half has its own room. Upright, only a tablet has room beside the clock, and plans must keep enough.
  let mode=config.weather
  const wide=matchMedia('(orientation:landscape)').matches,side=el('side')
  if(clockStyle){
   if(!wide&&innerWidth>=600){
    for(let detail=2;detail>=0;detail--){
     placeWeather(3,r,now,detail)
     if(weatherBox.offsetHeight<=el('clock').offsetHeight&&weatherBox.scrollWidth<=weatherBox.clientWidth+1)return
    }
   }
   // Compact weather never takes a row away from appointments.
   placeWeather(1,r,now)
   return
  }
  if(mode===3&&(wide||innerWidth<600))mode=2
  placeWeather(mode,r,now)
  const crowded=()=>wide?side.scrollHeight>side.clientHeight+1:['header','h1','#contact','#weatherView'].reduce((sum,s)=>sum+document.querySelector(s).offsetHeight,0)>innerHeight*.72
  for(let detail=1;mode===2&&detail>=0&&crowded();detail--)placeWeather(2,r,now,detail)
  if(mode===2&&crowded())placeWeather(1,r,now)
 }catch{hideWeather()}
}
function hideWeather(){weatherBox.remove();delete document.body.dataset.weather}
async function weatherSync(){
 const now=Date.now(),place=config.place
 if(!config.id||!config.weather||!place||document.hidden||weatherBusy||now<weatherRetry)return
 const age=now-reading?.at
 if(reading?.place===placeId()&&age>=0&&age<weatherEvery)return
 weatherBusy=true;weatherRetry=now+5*60000
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000)
 try{
  const wanted=placeId(),fields='temperature_2m,weather_code,apparent_temperature'
  const r=await fetch('https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:place.lat,longitude:place.lon,
   current:fields+',is_day',hourly:fields,past_days:1,forecast_days:2,timeformat:'unixtime'}),
   {cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal})
  if(!r.ok)throw Error()
  const {current:n,hourly:h}=await r.json()
  const next={at:Date.now(),place:wanted,temp:n.temperature_2m,code:n.weather_code,feels:n.apparent_temperature,day:!!n.is_day,
   hours:h.time.map((t,i)=>[t*1000,h.temperature_2m[i],h.weather_code[i],h.apparent_temperature[i]])}
  if(![next.temp,next.code,next.feels,...next.hours.flat()].every(Number.isFinite))throw Error()
  if(wanted!==placeId())return
  reading=next;weatherRetry=0
  localStorage.setItem(weatherKey,JSON.stringify(next))
 }catch{}finally{clearTimeout(timer);weatherBusy=false;drawWeather()}
}
function clearWeather(){reading=null;weatherRetry=0;localStorage.removeItem(weatherKey);drawWeather()}
function updateWeather(){drawWeather();weatherSync()}

// Settings
const placeText=p=>[p.name,p.admin2!==p.name&&p.admin2,p.admin1,p.country].filter(Boolean).join(', ')
function showPlaces(found){
 places=found;replaceContent(el('places'),...found.map(p=>new Option(p.name)))
 el('placesLabel').hidden=!found.length
}
function weatherSettings(){
 el('place').value=config.place?.name||'';el('placeStatus').textContent='';showPlaces([]);weatherChoices()
}
// Only ask for the rest once weather is wanted.
function weatherChoices(){el('weatherMore').hidden=!el('weather').selectedIndex}
el('weather').addEventListener('change',weatherChoices)
async function findPlace(){
 const typed=el('place').value.trim()
 if(typed.length<2){el('placeStatus').textContent='Type a town or postcode first.';return}
 // Only the first half of a UK postcode is known to the service, and it says less about where someone lives.
 const code=typed.match(/^([a-z]{1,2}\d[a-z\d]?)(\s*\d[a-z]{2})?$/i)
 const query={name:code?code[1].toUpperCase():typed,count:8,language:'en'}
 if(code)query.countryCode='GB'
 el('placeFind').disabled=true;el('placeStatus').textContent='Searching…';showPlaces([])
 try{
  const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams(query),
   {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout?.(15000)})
  if(!r.ok)throw Error()
  const found=((await r.json()).results||[]).map(p=>({name:placeText(p),lat:+p.latitude.toFixed(2),lon:+p.longitude.toFixed(2)}))
  if(el('place').value.trim()!==typed){el('placeStatus').textContent='';return}
  showPlaces(found)
  el('placeStatus').textContent=found.length?'Choose the right place, then save.':'No match. Try the nearest town.'
 }catch{el('placeStatus').textContent='Cannot search. Check your internet connection and retry.'}
 finally{el('placeFind').disabled=false}
}
// The place to save, or false if one is still needed.
function chosenPlace(){
 if(!el('weather').selectedIndex)return config.place
 const typed=el('place').value.trim(),place=places[el('places').selectedIndex]||(typed&&typed===config.place?.name?config.place:undefined)
 if(place)return place
 el('placeStatus').textContent=typed?'Press Find, then choose the place.':'Weather needs a town or postcode.'
 el('place').focus();return false
}
el('placeFind').onclick=findPlace
el('place').addEventListener('input',()=>{showPlaces([]);el('placeStatus').textContent=''})
el('place').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findPlace()}})
window.addEventListener('resize',drawWeather)
setInterval(updateWeather,30000)
