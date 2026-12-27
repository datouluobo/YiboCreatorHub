function parse(key,body,rows=[]){
 const t=body.replace(/\u200b/g,'').replace(/\s+/g,' ').trim()
 const num=s=>s==null?null:Number(s.replaceAll(',',''))
 const n=re=>num(t.match(re)?.[1])
 const out={}
 if(key==='cf'){
   out.total=n(/Total Project Downloads ([\d,]+)/)
   out.day=n(/Yesterday vs\. Same Day Last Week ([\d,]+)/)
   out.week=n(/Last 7 days ([\d,]+)/)
   out.month=n(/Last 30 days ([\d,]+)/)
   if(Object.values(out).some(v=>v==null))return
 }else if(key==='projects'){
   out.items=rows.filter(r=>r.length>=8&&/^[\d,.]+[KMB]?$/i.test(r[7])).map(r=>[r[0].split(' - ')[0],r[7]])
   if(!out.items.length)return
 }else if(key==='revenue'){
   out.last=n(/Estimated last month revenue (?:US)?\$\s*([\d,.]+)/)
   out.year=n(/Estimated Year to Date Revenue (?:US)?\$\s*([\d,.]+)/)
   if(out.year==null)return
 }else if(key==='wa'){
   out.total=n(/Total Downloads ([\d,]+)/)
   out.week=n(/Weekly Downloads ([\d,]+)/)
   out.day=n(/Daily Downloads ([\d,]+)/)
   out.items=[...body.matchAll(/([^\r\n]+)\s+Project ID:\s*\S+\s+([\d,]+)/g)].map(m=>[m[1].trim().split(' - ')[0],m[2]])
   if(out.total==null||!out.items.length||out.day==null)return
 }else if(key==='nb'){
   if(!/数据概览 7\s*天/.test(t))return
   out.total=n(/总下载量 ([\d,]+)/)
   out.count=n(/内容创作总量 ([\d,]+)/)
   out.fav=n(/总收藏量 ([\d,]+)/)
   out.items=rows.filter(r=>r.length>=6&&/^[\d,]+$/.test(r[4])).map(r=>[r[0].split(' - ')[0],r[4]])
   if(out.total==null||!out.items.length)return
 }else if(key==='bill'){
   if(!/账单数据 7\s*天/.test(t))return
   out.amount=n(/总收益\s*\/\s*总订单 [¥￥]\s*([\d,.]+)/)
   out.yesterday=n(/昨日新增 [¥￥]\s*([\d,.]+)/)
   if(out.amount==null||out.yesterday==null)return
 }else if(key==='comments'){
   if(!t.includes('内容评论'))return
   out.messages=rows.filter(r=>r.length&&r.join('').length>2&&!r.join('').includes('评论内容')&&!r.join('').includes('暂无评论')).map(r=>r.join(' · ').slice(0,750)).slice(0,50)
   if(t.includes('暂无评论'))out.messages=[]
   else if(!out.messages.length)return
 }else if(key==='ms'){
   if(!/过去 1 个月/.test(t))return
   out.total=t.match(/安装 查看图表 总计 ([\d,.]+[KM]?)/)?.[1]
   out.views=t.match(/页面视图 查看图表 总计 ([\d,.]+[KM]?)/)?.[1]
   out.rate=n(/转化 .*?查看图表 总计 ([\d.]+)\s*%/)
   if(!out.total||!out.views||out.rate==null)return
 }else return
 const balance=t.match(/My Balance ([\d,]+) \$(\d+(?:\.\d+)?)/)
 if(balance&&['cf','projects','revenue'].includes(key)){
   out.points=num(balance[1]);out.usd=num(balance[2])
 }
 return out
}
if(typeof module==='object')module.exports=parse
