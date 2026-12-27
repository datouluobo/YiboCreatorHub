importScripts('pair.js','parse.js')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function local(path,data){
 const res=await fetch('http://127.0.0.1:57328/'+path,{method:'POST',headers:{'X-Yibo':pair},body:JSON.stringify(data||{}),signal:AbortSignal.timeout(5000),redirect:'error'})
 if(!res.ok)throw Error('本机服务不可用')
 return res.json()
}
async function inspect(id,url,action){
 const [{result}]=await chrome.scripting.executeScript({target:{tabId:id},args:[url,action],func:(url,action)=>{
   if(location.href!==url)return null
   if(action==='next'){
     const next=document.querySelector('li[title="Next Page"] button:not([disabled])')
     if(next){next.click();return true}
     return false
   }
   if(action==='menu'){
     document.querySelector('button[aria-label="Open menu"]')?.click()
     return true
   }
   const rows=Array.from(document.querySelectorAll('tbody tr,[role=row]'),r=>Array.from(r.querySelectorAll('td,[role=cell]'),c=>c.innerText.trim())).filter(r=>r.length)
   if(action==='comments'&&!rows.length)
     for(const item of document.querySelectorAll('.ant-list-item,.ant-comment'))rows.push([item.innerText.trim()])
   return {body:document.body.innerText,rows}
 }})
 return result
}
async function capture(key,url){
 const tab=await chrome.tabs.create({url,active:false})
 let reason='未识别数据，请检查登录、筛选条件或页面变化'
 try{
  for(let i=0;i<18;i++){
   await delay(1050)
   let page=await inspect(tab.id,url,key).catch(()=>null)
   if(!page)continue
   if(/安全验证|Just a moment|Cloudflare Ray ID/.test(page.body)){reason='需要在 Chrome 完成网站验证';continue}
   if(/需要登录|Sign in to continue/.test(page.body)){reason='请在 Chrome 重新登录';continue}
   let data=parse(key,page.body,page.rows)
   if(!data)continue
   if(key==='comments'&&!data.messages.length&&i<3)continue
   if(key==='revenue'&&data.points==null){
    await inspect(tab.id,url,'menu');await delay(1200)
    const expanded=await inspect(tab.id,url,key)
    if(expanded)data=parse(key,expanded.body,expanded.rows)||data
   }
   if(key==='nb'){
    let previous=JSON.stringify(data.items)
    for(let p=1;p<20&&data.items.length<data.count;p++){
     if(!await inspect(tab.id,url,'next'))break
     let added=false
     for(let j=0;j<10;j++){
      await delay(650)
      const x=await inspect(tab.id,url,key)
      const part=x&&parse(key,x.body,x.rows)
      if(part&&JSON.stringify(part.items)!==previous){
        previous=JSON.stringify(part.items);data.items.push(...part.items);added=true;break
      }
     }
     if(!added)break
    }
    if(data.items.length<data.count)data.partial=true
   }
   return {key,data}
  }
  return {key,error:reason}
 }finally{
  const current=await chrome.tabs.get(tab.id).catch(()=>null)
  if(current&&!current.active&&current.url===url)await chrome.tabs.remove(tab.id).catch(()=>{})
 }
}
let busy=false
async function run(force=false){
 if(busy)return
 busy=true
 try{
   const {due}=await local('poll',{force})
   if(!due)return
   await chrome.action.setBadgeText({text:'…'})
   const sites=await (await fetch(chrome.runtime.getURL('sites.json'))).json()
   let failures=0
   for(const [key,url] of Object.entries(sites)){
     const packet=await capture(key,url).catch(()=>({key,error:'页面不可用，请检查 Chrome 登录状态'}))
     if(packet.error)failures++
     await local('save',packet)
   }
   await local('done')
   await chrome.action.setBadgeText({text:failures?'!':''})
 }catch{await chrome.action.setBadgeText({text:'OFF'})}
 finally{busy=false}
}
function start(){chrome.alarms.create('poll',{periodInMinutes:1});run()}
chrome.runtime.onInstalled.addListener(start)
chrome.runtime.onStartup.addListener(start)
chrome.alarms.onAlarm.addListener(()=>run())
chrome.action.onClicked.addListener(()=>run(true))
