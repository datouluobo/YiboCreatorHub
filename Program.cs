using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

static class Program {
 [STAThread] static void Main(string[] args){
  ApplicationConfiguration.Initialize();
  string suffix=args.Contains("--self-test")?"Test":"";
  using var mutex=new Mutex(true,"Local\\YiboCreatorHub"+suffix,out bool first);
  using var show=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\YiboCreatorShow"+suffix);
  if(!first){show.Set();return;}
  try{Application.Run(new Hub(show,args.Contains("--tray")));}
  catch(Exception e){MessageBox.Show(e.Message,"YiboCreatorHub");}
 }
}
class Hub:Form{
 static readonly bool testing=Environment.GetCommandLineArgs().Contains("--self-test");
 readonly string home=testing?Path.Combine(AppContext.BaseDirectory,"test-state"):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"YiboCreatorHub");
 readonly string root=AppContext.BaseDirectory;
 readonly SqliteConnection db;
 readonly HttpListener server=new();
 readonly NotifyIcon tray=new();
 readonly WebView2 web=new(){Dock=DockStyle.Fill};
 readonly System.Windows.Forms.Timer timer=new(){Interval=1000};
 readonly Dictionary<string,string> sites;
 readonly string pair;
 DateTime ping=DateTime.MinValue,started=DateTime.MinValue,queued=DateTime.MinValue;
 readonly HashSet<string> received=new();
 bool busy,ready,quit,requested;
 int minutes=60;
 string status="";
 string day=>DateTime.Now.ToString("yyyy-MM-dd");
 string ext=>Path.Combine(home,"Chrome");
 const string runKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
 const string app="YiboCreatorHub";
 SqliteCommand Cmd(string sql,params object[] values){
  var c=db.CreateCommand();c.CommandText=sql;
  for(int i=0;i<values.Length;i++)c.Parameters.AddWithValue("@p"+i,values[i]);
  return c;
 }
 void Exec(string sql,params object[] values){using var c=Cmd(sql,values);c.ExecuteNonQuery();}
 string Get(string k,string fallback=""){using var c=Cmd("select v from settings where k=@p0",k);return c.ExecuteScalar() as string??fallback;}
 void Set(string k,string v)=>Exec("insert or replace into settings values(@p0,@p1)",k,v);
 public Hub(EventWaitHandle show,bool silent){
  Directory.CreateDirectory(ext);
  db=new SqliteConnection(new SqliteConnectionStringBuilder{DataSource=Path.Combine(home,"hub.db")}.ToString());db.Open();
  Exec(@"create table if not exists settings(k text primary key,v text);
  create table if not exists samples(day text,k text,stamp text,payload text,primary key(day,k));
  create table if not exists errors(k text primary key,stamp text,msg text);");
  minutes=int.Parse(Get("minutes","60"));
  pair=Get("pair");
  if(pair==""){pair=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));Set("pair",pair);}
  foreach(var f in Directory.GetFiles(Path.Combine(root,"extension")))File.Copy(f,Path.Combine(ext,Path.GetFileName(f)),true);
  File.WriteAllText(Path.Combine(ext,"pair.js"),"const pair='"+pair+"'");
  sites=JsonSerializer.Deserialize<Dictionary<string,string>>(File.ReadAllText(Path.Combine(ext,"sites.json")))!;
  string initial=Path.Combine(home,"initial.json");
  if(File.Exists(initial)&&Get("import")=="" ){
   using var seed=JsonDocument.Parse(File.ReadAllText(initial));
   foreach(var row in seed.RootElement.GetProperty("values").EnumerateObject()){
    var stamp=seed.RootElement.GetProperty("date").GetString()!;
    Exec("insert or ignore into samples values(@p0,@p1,@p2,@p3)",stamp[..10],row.Name,stamp,row.Value.GetRawText());
   }
   Set("import","1");
  }
  Text="YiboCreatorHub  ·  创作者中心";StartPosition=FormStartPosition.CenterScreen;
  var area=Screen.PrimaryScreen!.WorkingArea;
  MinimumSize=new Size(Math.Min(1040,area.Width),Math.Min(660,area.Height));
  ClientSize=new Size(Math.Min(1420,area.Width-50),Math.Min(925,area.Height-65));
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)??SystemIcons.Application;
  tray.Icon=Icon;tray.Text=app;tray.Visible=true;
  tray.ContextMenuStrip=new ContextMenuStrip();
  tray.ContextMenuStrip.Items.Add("打开创作者中心",null,(_,_)=>Reveal());
  tray.ContextMenuStrip.Items.Add("立即同步",null,(_,_)=>Request());
  tray.ContextMenuStrip.Items.Add("退出",null,(_,_)=>{quit=true;Close();});
  tray.DoubleClick+=(_,_)=>Reveal();
  FormClosing+=(_,e)=>{if(!quit&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();}};
  FormClosed+=(_,_)=>{timer.Stop();server.Close();tray.Dispose();db.Dispose();};
  Controls.Add(web);
  Shown+=async (_,_)=>{
   if(silent)Hide();
   web.ZoomFactor=1.0;
   try{
    await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"Web")));
    var core=web.CoreWebView2;
    core.SetVirtualHostNameToFolderMapping("hub.invalid",Path.Combine(root,"ui"),CoreWebView2HostResourceAccessKind.Deny);
    core.NavigationStarting+=(_,e)=>e.Cancel=e.Uri!="https://hub.invalid/index.html";
    core.NewWindowRequested+=(_,e)=>e.Handled=true;
    core.WebMessageReceived+=(_,e)=>{if(e.Source=="https://hub.invalid/index.html")HandleMessage(e.TryGetWebMessageAsString());};
    core.Navigate("https://hub.invalid/index.html");
    server.Prefixes.Add(testing?"http://127.0.0.1:57329/":"http://127.0.0.1:57328/");server.Start();_=Listen();
    if(testing)await SmokeTest();
   }catch(Exception e){status=e.Message;MessageBox.Show(status,app);}
  };
  var lastDay=day;
  timer.Tick+=(_,_)=>{
   if(show.WaitOne(0))Reveal();
   if(busy&&(DateTime.Now-started).TotalMinutes>6){busy=false;status="同步中断，请检查扩展";}
   if(requested&&(DateTime.Now-queued).TotalSeconds>90){requested=false;status="扩展未响应，请检查同步设置";}
   if(lastDay!=day){lastDay=day;Render();}
   else if(Visible&&ready)SendState();
  };
  timer.Start();
 }
 async Task SmokeTest(){
  try{
   for(int i=0;i<100&&!ready;i++)await Task.Delay(100);
   if(!ready)throw new Exception("WebView 未启动");
   foreach(int width in new[]{1040,1960}){
    ClientSize=new Size(width,width==1040?700:1220);
    await Task.Delay(260);
    var ok=await web.CoreWebView2.ExecuteScriptAsync("document.documentElement.scrollWidth<=innerWidth && document.querySelectorAll('.metric').length===4 && document.querySelectorAll('.sources tbody tr').length===4 && document.querySelector('#sync').dataset.action==='connect'");
    if(ok!="true")throw new Exception("离线布局检查未通过 "+width);
    using var preview=File.Create(Path.Combine(home,"overview-"+width+".png"));
    await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,preview);
   }
   ClientSize=new Size(1420,925);
   using var client=new HttpClient(){BaseAddress=new Uri("http://127.0.0.1:57329/")};
   if((int)(await client.PostAsync("poll",new StringContent("{}"))).StatusCode!=403)throw new Exception("鉴权失败");
   client.DefaultRequestHeaders.Add("X-Yibo",pair);
   async Task Send(string path,object body){
    using var response=await client.PostAsync(path,new StringContent(JsonSerializer.Serialize(body)));
    response.EnsureSuccessStatusCode();
   }
   await Send("poll",new{force=true});
   await Send("save",new{key="comments",data=new{messages=new[]{"<b>示例反馈</b>"}}});
   await Send("save",new{key="comments",error="模拟断网"});
   await Send("done",new{});
   if(Get("last")==""||Cmd("select payload from samples where k='comments'").ExecuteScalar()==null)throw new Exception("记录未保留");
   Exec("insert or replace into samples values(@p0,'cf',@p1,'{\"total\":6399}')",DateTime.Today.AddDays(-1).ToString("yyyy-MM-dd"),DateTime.Today.AddDays(-1).ToString("yyyy-MM-dd HH:mm:ss"));
   Render();
   for(int i=0;i<6;i++){
    var result=await web.CoreWebView2.ExecuteScriptAsync($"document.querySelector('aside [data-tab=\"{i}\"]').click();document.querySelector('article').innerText.length>25 && document.documentElement.scrollWidth<=innerWidth");
    if(result!="true")throw new Exception("页面检查未通过 "+i);
    await Task.Delay(180);
    using var f=File.Create(Path.Combine(home,i+".png"));
    await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
   }
   var ranked=await web.CoreWebView2.ExecuteScriptAsync("document.querySelector('aside [data-tab=\"0\"]').click();const pick=document.querySelector('#ranking');pick.value='projects';pick.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#ranking').value==='projects' && document.querySelector('.sources').innerText.includes('需检查')");
   if(ranked!="true")throw new Exception("排行与错误状态检查失败");
   File.WriteAllText(Path.Combine(home,"result.txt"),"PASS");
  }catch(Exception e){File.WriteAllText(Path.Combine(home,"result.txt"),e.ToString());}
  quit=true;Close();
 }
 void Reveal(){Show();WindowState=FormWindowState.Normal;Activate();Render();}
 void Request(){
  if(busy||requested)return;
  requested=true;queued=DateTime.Now;status="等待 Chrome 响应";SendState();
 }
 void Open(string target)=>Process.Start(new ProcessStartInfo(target){UseShellExecute=true});
 void HandleMessage(string m){
  try{
   if(m=="ready"){ready=true;Render();}
   if(m=="sync")Request();
   if(m=="folder")Open(ext);
   if(m=="copy")Clipboard.SetText(ext);
   if(m=="data")Open(home);
   if(m.StartsWith("open:")&&sites.TryGetValue(m[5..],out var url))Open(url);
   if(m.StartsWith("interval:")&&int.TryParse(m[9..],out int n)&&n is 0 or 30 or 60 or 180 or 360){minutes=n;Set("minutes",n.ToString());Render();}
   if(m=="startup"){
    using var k=Registry.CurrentUser.CreateSubKey(runKey);
    if(k.GetValue(app)==null)k.SetValue(app,"\""+Application.ExecutablePath+"\" --tray");
    else k.DeleteValue(app,false);
    Render();
   }
  }catch(Exception e){MessageBox.Show(e.Message,app);}
 }
 void Post(object data){if(ready)web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(data));}
 void SendState()=>Post(new{kind="status",online=(DateTime.Now-ping).TotalSeconds<100,busy,status,requested,service=server.IsListening});
 void Render(){
  if(!ready)return;
  var rows=new List<object>();var errors=new Dictionary<string,string>();
  using(var c=Cmd("select day,k,stamp,payload from samples order by stamp, k"))
  using(var r=c.ExecuteReader())while(r.Read())rows.Add(new{day=r.GetString(0),key=r.GetString(1),stamp=r.GetString(2),data=JsonSerializer.Deserialize<JsonElement>(r.GetString(3))});
  using(var c=Cmd("select k,msg from errors"))
  using(var r=c.ExecuteReader())while(r.Read())errors[r.GetString(0)]=r.GetString(1);
  using var reg=Registry.CurrentUser.OpenSubKey(runKey);
  var synced=sites.Keys.ToDictionary(k=>k,k=>Get("sync."+k));
  Post(new{kind="data",rows,errors,synced,minutes,ext,day,startup=reg?.GetValue(app)!=null});SendState();
 }
 async Task Listen(){
  while(server.IsListening){
   try{var ctx=await server.GetContextAsync();_=Respond(ctx);}
   catch{break;}
  }
 }
 async Task Respond(HttpListenerContext context){
  var q=context.Request;using var res=context.Response;
  try{
   if(q.HttpMethod!="POST"||q.Headers["X-Yibo"]!=pair||q.ContentLength64 is <0 or >262144){res.StatusCode=403;return;}
   using var timeout=new CancellationTokenSource(8000);
   using var json=await JsonDocument.ParseAsync(q.InputStream,cancellationToken:timeout.Token);
   var value=json.RootElement;bool due=false;
   var now=DateTime.Now;var stamp=now.ToString("yyyy-MM-dd HH:mm:ss");
   ping=now;
   switch(q.Url!.AbsolutePath){
    case "/poll":
     DateTime.TryParse(Get("last"),out var last);
     due=!busy&&(requested||value.TryGetProperty("force",out var f)&&f.GetBoolean()||minutes>0&&(now-last).TotalMinutes>=minutes);
     if(due){requested=false;started=now;busy=true;received.Clear();status="同步中 0 / "+sites.Count;Set("last",stamp);}
     break;
    case "/save":
     var key=value.GetProperty("key").GetString()!;
     if(!busy||!sites.ContainsKey(key)){res.StatusCode=400;return;}
     if(value.TryGetProperty("error",out var error))Exec("insert or replace into errors values(@p0,@p1,@p2)",key,stamp,error.GetString()!);
     else{
      var data=value.GetProperty("data");
      if(data.ValueKind!=JsonValueKind.Object)throw new FormatException();
      Exec("insert or replace into samples values(@p0,@p1,@p2,@p3)",day,key,stamp,data.GetRawText());
      Set("sync."+key,stamp);
      Exec("delete from errors where k=@p0",key);
     }
     received.Add(key);status=$"同步中 {received.Count} / {sites.Count}";
     Render();break;
    case "/done":
     busy=false;status=received.Count==sites.Count?"上轮结束于 "+now.ToString("HH:mm"):"本轮未收齐所有来源";
     Render();break;
    default:res.StatusCode=404;return;
   }
   var bytes=JsonSerializer.SerializeToUtf8Bytes(new{due});res.ContentLength64=bytes.Length;await res.OutputStream.WriteAsync(bytes);
  }catch{try{res.StatusCode=400;}catch{}}
 }
}
