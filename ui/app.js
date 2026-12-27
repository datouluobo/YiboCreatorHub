'use strict'
const $=s=>document.querySelector(s),send=s=>chrome.webview.postMessage(s)
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=v=>typeof v==='number'?v.toLocaleString('zh-CN'):esc(v)
const color={cf:'#ef8244',wa:'#df5469',nb:'#119c86',ms:'#4588df'}
const names={cf:'CurseForge',wa:'Wago',nb:'新手盒子',ms:'Microsoft Store',projects:'CurseForge · 项目',revenue:'CurseForge · 收益',bill:'新手盒子 · 账单',comments:'新手盒子 · 评论'}
const platforms=Object.keys(color),units={cf:'累计下载',wa:'累计下载',nb:'近 7 天下载',ms:'近一个月安装'}
const titles=['数据总览','作品与下载','收益与积分','评论中心','每日简报','同步设置']
const icons=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M4 20V11M12 20V4M20 20V8','M3 6h18v14H3z M3 6l14-4v4 M21 11h-6v4h6','M3 4h18v13H9l-6 4z M8 9h8 M8 13h5','M5 2h10l4 4v16H5z M9 10h6 M9 14h6 M9 18h4','M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z']
const nav=i=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[i]+'"/></svg>'+titles[i]
const dot=k=>'<i style="--c:'+color[k]+'"></i>'
const action=(s,t,c='')=>'<button class="'+c+'" data-action="'+s+'">'+t+'</button>'
const openBtn=k=>action('open:'+k,'查看后台 ↗','link')
$('nav').innerHTML=titles.slice(0,5).map((t,i)=>'<button data-tab="'+i+'">'+nav(i)+'</button>').join('')
$('#setup').innerHTML=nav(5)
$('#links').innerHTML=platforms.map(k=>action('open:'+k,dot(k)+names[k])).join('')
let db,state={},tab=0,latest={},dates=[],selected='',series='cf',period=30,ranking='nb',lastNotice=''
let aliases=JSON.parse(localStorage.aliases||'{}'),seen=new Set(JSON.parse(localStorage.seen||'[]')),manual=JSON.parse(localStorage.manual||'[]')
const lookup=rows=>Object.fromEntries(rows.map(r=>[r.key,r]))
const items=(key)=>latest[key]?.data.items||[]
const card=(k,t,v,d)=>'<div class="card" style="--c:'+color[k]+'">'+t+'<b>'+fmt(v)+'</b><small>'+d+'</small></div>'
const box=(title,html)=>'<section><h2>'+title+'</h2>'+html+'</section>'
const line=(a,b)=>'<div class="line"><span>'+a+'</span><strong>'+b+'</strong></div>'
const table=(cols,rows)=>'<table><thead><tr>'+cols.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const select=(id,opts,val)=>'<select id="'+id+'">'+opts.map(([k,t])=>'<option value="'+k+'" '+(String(k)===String(val)?'selected':'')+'>'+t+'</option>').join('')+'</select>'
const balance=rows=>rows.filter(r=>r.data.points!=null).at(-1)
const amt=(v,s='¥')=>v==null?'—':s+Number(v).toFixed(2)
function summary(records){
 return '<div class="cards">'+platforms.map(k=>card(k,names[k],records[k]?.data.total,units[k])).join('')+'</div>'
}
const groups={cf:['cf','projects','revenue'],wa:['wa'],nb:['nb','bill','comments'],ms:['ms']}
const metricName={cf:'下载统计',wa:'下载统计',nb:'内容分析',ms:'安装与转化',projects:'项目明细',revenue:'收益与积分',bill:'账单总览',comments:'内容评论'}
const logo=k=>'<span class="logo '+k+'">'+({cf:'CF',wa:'W',nb:'盒',ms:'<svg width="17" height="17" viewBox="0 0 16 16"><path fill="currentColor" d="M0 0h7v7H0zM9 0h7v7H9zM0 9h7v7H0zM9 9h7v7H9z"/></svg>'})[k]+'</span>'
function label(k){
 const row=latest[k]
 if(db.errors[k])return ['需检查','bad']
 if(!row)return ['待采集','idle']
 if(row.data.partial)return ['部分数据','bad']
 if(row.day!==db.day)return ['历史记录','idle']
 if(db.synced?.[k]===row.stamp)return ['扩展同步','ok']
 return ['本地快照','idle']
}
function badge(k){
 const [text,kind]=label(k)
 return '<span class="tag '+kind+'">'+text+'</span>'
}
function timeOf(k){
 const r=latest[k]
 return r?esc(r.day===db.day?r.stamp.slice(11,16):r.stamp.slice(5,16)):'—'
}
function rankings(){
 const list=items(ranking)
 const numeric=v=>{let n=String(v).replaceAll(',','');return parseFloat(n)*({K:1e3,M:1e6,B:1e9}[n.slice(-1).toUpperCase()]||1)}
 const top=[...list].sort((a,b)=>numeric(b[1])-numeric(a[1])).slice(0,5)
 const bars=top.map(([name,v],i)=>'<div class="barrow"><small>0'+(i+1)+'</small><span title="'+esc(name)+'">'+esc(name)+'</span><div class="track"><div class="fill" style="width:'+100*numeric(v)/Math.max(1,numeric(top[0][1]))+'%"></div></div><b>'+fmt(v)+'</b></div>').join('')
 return '<section class="ranking"><div class="row"><h2>作品下载排行</h2>'+select('ranking',[['nb','新手盒子 · 近 7 天'],['projects','CurseForge · 累计'],['wa','Wago · 累计']],ranking)+'</div>'+(bars||'<p class="muted">同步项目明细后查看下载排行。</p>')+'</section>'
}
function overview(){
 const cf=latest.cf?.data||{},wa=latest.wa?.data||{},nb=latest.nb?.data||{},ms=latest.ms?.data||{}
 const detail={cf:'昨日 '+fmt(cf.day)+'　近 7 天 '+fmt(cf.week),wa:'当日 '+fmt(wa.day)+'　近 7 天 '+fmt(wa.week),nb:'作品 '+fmt(nb.count)+'　收藏 '+fmt(nb.fav),ms:'浏览 '+fmt(ms.views)+'　转化 '+(ms.rate==null?'—':fmt(ms.rate)+'%')}
 const b=balance(db.rows)
 const strip='<div class="metrics">'+platforms.map(k=>'<div class="metric"><div class="platform">'+logo(k)+names[k]+'</div><div class="amount">'+fmt(latest[k]?.data.total)+' <small>'+units[k]+'</small></div><div class="sub">'+detail[k]+'</div></div>').join('')+'</div>'
 const money='<section class="income"><div class="row"><h2>收益与积分</h2><button data-tab="2" class="link">查看记录 →</button></div>'+line('CurseForge 积分余额',fmt(b?.data.points))+line('积分折合美元',amt(b?.data.usd,'$'))+line('新手盒子近 7 天收益',amt(latest.bill?.data.amount))+line('昨日新增收益',amt(latest.bill?.data.yesterday))+'</section>'
 const rows=platforms.map(k=>{
  const list=groups[k],problem=list.find(x=>db.errors[x]||latest[x]?.data.partial),n=list.filter(x=>latest[x]).length
  return [dot(k)+names[k],list.map(x=>metricName[x]).join('、'),n+' / '+list.length,problem?badge(problem):badge(k),timeOf(k),openBtn(k)]
 })
 return strip+'<div class="grid">'+rankings()+money+'</div><section class="sources"><div class="row"><h2>平台接入</h2><button class="link" data-tab="5">检查全部来源 →</button></div>'+table(['平台','采集范围','已有记录','数据来源','主指标更新','操作'],rows)+'</section>'
}
function graph(){
 let rows=db.rows.filter(r=>r.key===series&&Number.isFinite(+r.data.total)&&Date.parse(db.day)-Date.parse(r.day)<period*86400000)
 const header='<div class="row"><h2>历史趋势</h2><div class="right">'+select('series',platforms.map(k=>[k,names[k]+' · '+units[k]]),series)+select('period',[7,30,90,365].map(n=>[n,n+' 天']),period)+'</div></div>'
 if(rows.length<2)return '<section>'+header+'<p class="muted">保留每天最后一次成功的统计值。有两个日期的精确记录后显示曲线。</p></section>'
 let v=rows.map(r=>Number(r.data.total)),lo=Math.min(...v),hi=Math.max(...v),span=Date.parse(rows.at(-1).day)-Date.parse(rows[0].day)
 let pts=rows.map((r,i)=>[60+700*(Date.parse(r.day)-Date.parse(rows[0].day))/span,hi===lo?95:165-140*(v[i]-lo)/(hi-lo)])
 return '<section>'+header+'<svg class="chart" viewBox="0 0 800 210"><path stroke="#e1e9ec" d="M60 25H760M60 95H760M60 165H760"/><polyline fill="none" stroke="'+color[series]+'" stroke-width="3" points="'+pts.join(' ')+'"/>'+pts.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+color[series]+'"><title>'+rows[i].day+' · '+v[i]+'</title></circle>').join('')+'<g fill="#65808b" font-size="12"><text x="0" y="30">'+hi+'</text><text x="0" y="169">'+lo+'</text><text x="55" y="196">'+rows[0].day+'</text><text x="699" y="196">'+rows.at(-1).day+'</text></g></svg></section>'
}
function works(){
 const map=new Map()
 for(const k of ['projects','wa','nb'])for(const [n,v] of items(k)){
  let label=aliases[k+'|'+n]||n
  if(!map.has(label))map.set(label,{})
  map.get(label)[k]=v
 }
 const links=['projects','wa','nb'].flatMap(k=>items(k).map(([n])=>[k+'|'+n,names[k]+' · '+n]))
 return graph()+box('跨平台作品　·　'+map.size,'<p class="muted">按插件名匹配。K 为平台显示的约数，各列统计周期不同。'+(latest.nb?.data.partial?' 新手盒子只读到部分作品。':'')+'</p>'+table(['作品','CurseForge 累计','Wago 累计','新手盒子近 7 天'],Array.from(map,([n,x])=>[esc(n),fmt(x.projects),fmt(x.wa),fmt(x.nb)]))+
 '<details><summary>调整作品归属</summary><p>选择来源，填写要合并到的作品名。留空恢复原名。</p>'+select('source',links.map(([k,n])=>[esc(k),esc(n)]),'')+' <input id="alias" placeholder="作品名" maxlength="80"> '+action('alias','保存')+'</details>')
}
function revenue(){
 const b=balance(db.rows),rev=latest.revenue?.data
 return '<div class="cards">'+card('cf','积分余额',b?.data.points,'折合 '+amt(b?.data.usd,'$'))+card('cf','上月预估收入',amt(rev?.last,'$'),'CurseForge')+card('nb','近 7 天收益',amt(latest.bill?.data.amount),'新手盒子')+card('nb','昨日新增',amt(latest.bill?.data.yesterday),'新手盒子')+'</div>'+box('收益记录',table(['采集日期','积分余额','美元折合','年内预估收入','新手盒子近 7 天'],dates.map(d=>{let rows=db.rows.filter(r=>r.day===d),b=balance(rows)?.data,x=lookup(rows);return [d,fmt(b?.points),amt(b?.usd,'$'),amt(x.revenue?.data.year,'$'),amt(x.bill?.data.amount)]})))+box('数据来源',line('CurseForge　·　余额与预估收入分列',openBtn('revenue'))+line('新手盒子　·　账单总览',openBtn('bill'))+line('Wago　·　首次检查时奖励计划尚未开通',openBtn('wa'))+line('微软商店　·　获取量报表未提供结算收入',openBtn('ms')))
}
function feedback(){
 const msgs=new Map()
 for(const r of db.rows)if(r.key==='comments')for(const m of r.data.messages)if(!msgs.has(m))msgs.set(m,{day:r.day,platform:'新手盒子',text:m})
 for(const m of manual)msgs.set(m.platform+m.text,m)
 const list=[...msgs.values()].reverse()
 const unread=list.filter(m=>!seen.has(m.platform+m.text))
 return box('反馈收件箱　·　'+unread.length+' 条未读','<div class="row">'+openBtn('comments')+action('seen','全部标为本地已读')+'</div>'+
 (list.map(m=>'<div class="line"><div><small>'+esc(m.platform)+'　'+esc(m.day)+(unread.includes(m)?'　● 未读':'')+'</small><p>'+esc(m.text)+'</p></div></div>').join('')||'<p class="muted">'+(latest.comments?'新手盒子最近一次未发现内容评论。':'等待新手盒子评论同步。')+'</p>')+
 '<p class="muted">自动采集新手盒子当前列表。其他平台可在下方导入。已读状态仅在本机生效。</p>')+box('导入反馈','<p>选择 UTF-8 编码的 JSON 数组文件，支持评论与星级评分。</p><code>[{"platform":"Microsoft Store","day":"2026-12-26","text":"评论正文","rating":5}]</code><input type="file" id="import" accept=".json"> <small id="result"></small>')
}
function report(){
 const d=selected||dates[0]||db.day, rows=db.rows.filter(r=>r.day===d),x=lookup(rows),b=balance(rows)?.data
 const first=rows.find(r=>r.key==='comments'),old=db.rows.filter(r=>r.day<d&&r.key==='comments')
 const fresh=first&&old.length?first.data.messages.filter(m=>!old.some(r=>r.data.messages.includes(m))).length:null
 const prev=new Date(Date.parse(d)-86400000).toISOString().slice(0,10)
 const prior=lookup(db.rows.filter(r=>r.day===prev))
 const delta=k=>{let a=x[k]?.data.total,z=prior[k]?.data.total;return a==null||z==null?'—':(a>=z?'+':'')+fmt(a-z)}
 return '<div class="row"><h2>'+d+(d===db.day?'　今日快照':'　每日简报')+'</h2>'+select('datepick',dates.map(d=>[d,d]),d)+'</div><br>'+summary(x)+
 box('当日记录',line('CurseForge 累计下载较前一日变化',delta('cf'))+line('Wago 累计下载较前一日变化',delta('wa'))+line('CurseForge 积分余额',fmt(b?.points))+line('新手盒子近 7 天收益',amt(x.bill?.data.amount))+line('新手盒子首次见到的评论',fmt(fresh))+'<p class="muted">按电脑本地日期归档，每天采用各来源最后一条成功记录。缺少连续两天数据时，增量显示为 —。</p>')+box('采集时间',rows.map(r=>line(names[r.key],esc(r.stamp))).join('')||'当天尚无记录')
}
function settings(){
 return box('Chrome 扩展','<p>在已登录四个平台的 Chrome 中打开 <b>chrome://extensions</b>，开启开发者模式，选择「加载已解压的扩展程序」，粘贴下方目录。使用同一个 Chrome 配置即可。</p><code>'+esc(db.ext)+'</code>'+action('copy','复制目录')+' '+action('folder','打开目录')+'<p class="muted">安装后会自动连接本机。同步时短暂打开后台标签页，遇到验证请先在对应平台手动完成。目录内包含本机配对信息，请勿分享。</p>')+
 box('运行方式',line('自动同步频率',select('interval',[[0,'仅手动'],[30,'30 分钟'],[60,'1 小时'],[180,'3 小时'],[360,'6 小时']],db.minutes))+line('登录 Windows 后在托盘启动',action('startup',db.startup?'已开启 · 关闭':'开启'))+line('关闭窗口后留在托盘，无消息推送',action('data','打开数据目录')))+
 box('采集明细',table(['来源','快照时间','数据来源','最后扩展同步',''],Object.keys(groups).flatMap(k=>groups[k].map(x=>[names[k]+' · '+metricName[x],esc(latest[x]?.stamp),db.errors[x]?esc(db.errors[x]):badge(x),esc(db.synced?.[x]||'尚未同步'),openBtn(x)]))))
}
function status(){
 if(!db)return
 const errors=Object.keys(db.errors),online=state.online,offline=state.service===false
 const msg=offline?'本机服务不可用':online?'扩展已连接':'扩展未连接'
 const marker=[tab,msg,errors.join(),state.busy,state.requested,state.status].join('|')
 if(marker===lastNotice)return
 lastNotice=marker
 $('#connection').innerHTML='<i style="--c:'+(online?'#76eac2':'#e5b86d')+'"></i>'+msg
 $('#activity').textContent=state.status||''
 const btn=$('#sync')
 btn.disabled=!!(state.busy||state.requested)
 btn.textContent=state.busy?'同步中…':state.requested?'等待响应':online?'↻　立即同步':tab===5?'复制扩展目录':'连接 Chrome'
 btn.dataset.action=online?'sync':tab===5?'copy':'connect'
 const hint=offline?'本机同步服务未启动，请检查端口 57328。':!online?'Chrome 扩展未连接，当前显示本地快照。':errors.length?errors.length+' 个来源同步异常，已保留上次成功的数据。':''
 $('#notice').innerHTML=hint?'<div class="banner row"><span>'+hint+'</span>'+(tab===5?'':'<button data-tab="5">查看设置 →</button>')+'</div>':''
}
function render(){
 latest=lookup(db.rows);dates=[...new Set(db.rows.map(r=>r.day))].reverse()
 $('h1').textContent=titles[tab]
 $('#date').textContent=db.day+'　·　'+(db.rows.length?'最新记录 '+db.rows.at(-1).stamp.slice(5,16):'等待首次同步')+'　·　'+(db.minutes?'每 '+db.minutes+' 分钟同步':'仅手动同步')
 document.querySelectorAll('aside [data-tab]').forEach(b=>b.classList.toggle('on',+b.dataset.tab===tab))
 $('article').innerHTML=[overview,works,revenue,feedback,report,settings][tab]()
 status()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.tab!=null){tab=+b.dataset.tab;render();window.scrollTo(0,0);return}
 let a=b.dataset.action
 if(a==='connect'){tab=5;render();window.scrollTo(0,0);return}
 if(a==='alias'){const k=$('#source').value;if(k){aliases[k]=$('#alias').value.trim();localStorage.aliases=JSON.stringify(aliases);render()}}
 else if(a==='seen'){
 for(const r of db.rows)if(r.key==='comments')for(const m of r.data.messages)seen.add('新手盒子'+m)
 for(const m of manual)seen.add(m.platform+m.text)
 localStorage.seen=JSON.stringify([...seen]);render()
 }else if(a){send(a);if(a==='copy'){b.textContent='已复制';setTimeout(()=>{lastNotice='';status();if(b.id!=='sync')b.textContent='复制目录'},1600)}}
})
document.addEventListener('change',async e=>{
 const {id,value,files}=e.target
 if(id==='interval')return send('interval:'+value)
 if(id==='ranking')ranking=value
 else if(id==='series')series=value
 else if(id==='period')period=+value
 else if(id==='datepick')selected=value
 else if(id==='import'&&files.length){
 try{
 const records=JSON.parse(await files[0].text())
 if(!Array.isArray(records)||!records.every(r=>typeof r.text==='string'&&typeof r.platform==='string'&&typeof r.day==='string'))throw Error()
 const merged=manual.concat(records.map(r=>({platform:r.platform,day:r.day,text:((r.rating>=1&&r.rating<=5)?r.rating+' 星 · ':'')+r.text})))
 localStorage.manual=JSON.stringify(merged);manual=merged
 }catch{$('#result').textContent='导入失败，请检查文件格式或大小';return}
 }else return
 render()
})
chrome.webview.addEventListener('message',e=>{if(e.data.kind==='data'){db=e.data;render()}else{state=e.data;status()}})
send('ready')
