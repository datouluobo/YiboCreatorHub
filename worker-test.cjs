// Local, offline Chrome API contract check. No account, network, or database access.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const sites=require('./extension/sites.json')
const pages={
 cf:'Yesterday vs. Same Day Last Week 1 Last 7 days 2 Last 30 days 3 Total Project Downloads 4',
 projects:'Projects',revenue:'Estimated last month revenue US$1 Estimated Year to Date Revenue US$3 My Balance 80 $4.00',
 wa:'Total Downloads 1 Weekly Downloads 1 Daily Downloads 0\nA - addon\nProject ID: abc\n1',
 nb:'数据概览 7天 内容创作总量 2 总收藏量 1 总下载量 4',
 bill:'账单数据 7天 收益总览 总收益 / 总订单 ¥0.00 昨日新增 ¥0.00',
 comments:'内容评论 暂无评论',ms:'过去 1 个月 页面视图 查看图表 总计 10 安装 查看图表 总计 2 转化 (按页面浏览量列出的安装数) 查看图表 总计 20 %'
}
const event={addListener(){}},packets=[]
let page=1,closed=0,done=false
const chrome={
 alarms:{onAlarm:event},action:{onClicked:event,setBadgeText(){}},
 runtime:{onInstalled:event,onStartup:event,getURL:x=>x},
 tabs:{async create({url,active}){assert.equal(active,false);return {id:Object.keys(sites).find(k=>sites[k]===url)}},
 async get(id){return {url:sites[id],active:id==='wa'}},async remove(id){assert.notEqual(id,'wa');closed++}},
 scripting:{async executeScript({target:{tabId:k},args:[url,action]}){
 assert.equal(url,sites[k])
 if(action==='next'){page++;return [{result:true}]}
 const rows=k==='nb'?[['Test'+page,'addon','free','2','2','-']]:k==='projects'?[['Test','wow','add','date','time','Owner','Approved','1']]:[]
 return [{result:{rows,body:pages[k]}}]
 }}
}
const sandbox=vm.createContext({chrome,AbortSignal,setTimeout:f=>f(),pair:'fixture',importScripts(){},parse:require('./extension/parse.js'),
 fetch:async(url,opts)=>{
 if(url==='sites.json')return {json:async()=>sites}
 assert.ok(url.startsWith('http://127.0.0.1:57328/'))
 assert.equal(opts.headers['X-Yibo'],'fixture')
 if(url.endsWith('save'))packets.push(JSON.parse(opts.body))
 if(url.endsWith('done'))done=true
 return {ok:true,json:async()=>({due:true})}
 }})
vm.runInContext(fs.readFileSync('extension/worker.js','utf8')+'\nrun()',sandbox).then(()=>{
 assert.equal(done,true);assert.equal(closed,7)
 assert.equal(packets.length,8);assert.ok(packets.every(p=>p.data))
 assert.equal(packets.find(p=>p.key==='nb').data.items.length,2)
 console.log('Worker simulation passed, 8 sources, pagination, active tab retained')
})
