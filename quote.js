/* Nigat quote builder + helper bot. Reads your pricing tiers from pricing.html (change prices there).
   Add-on prices, deposit, rush fee, hidden platforms and bot answers live in CFG below. */
(function(){
var CFG={
  margin:0,               /* percent added to the market rate for bank and exchange-office charges. 0 = show the market rate as it is */
  marketUrls:['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json','https://latest.currency-api.pages.dev/v1/currencies/usd.json'],
  deposit:.5, rush:.15,   /* discounts come from the plan cards in index.html (the crossed-out price vs the price shown) */
  rateUrl:'/api/rate',
  hide:['wa'],            /* platforms to hide for now. Remove 'wa' when you have a WhatsApp number */
  addons:[
    {g:'Pages',id:'page',n:'Extra pages',d:'Beyond what your plan includes. You send the text and photos',p:40,max:12,u:'page',f:'landing business store'},
    {id:'photo',n:'Photo and image editing',d:'Tidy and crop what you send',p:50,f:'landing business store'},
    {id:'logo',n:'Logo and colours refresh',d:'A tidy mark and palette',p:70,f:'landing business store telegram custom'},
    {id:'lang',n:'Amharic + English switch',d:'Visitors pick their language',p:90,f:'landing business store custom'},
    {id:'botlang',n:'Bot replies in Amharic and English',d:'Customers choose their language in the chat',p:90,f:'telegram'},
    {id:'write',n:'Writing help',d:'From $30 a page. I translate text you send between English and Amharic, not write it from scratch',p:30,max:12,u:'page',f:'landing business store'},
    {id:'profile',n:'Company profile design',d:'From $150. Up to 8 pages, you send the text and photos',p:150,f:'business'},
    {id:'blog',n:'Blog or news',d:'Share updates, help people find you',p:80,f:'business'},
    {g:'Features',id:'edit',n:'Edit it yourself',d:'A simple admin for text, photos and prices',p:120,f:'landing business',not:'business1'},
    {id:'book',n:'Booking or enquiry form',d:'Requests go straight to your Telegram',p:80,f:'landing business'},
    {id:'tgchat',n:'Telegram chat button',d:'Visitors message you in one tap',p:20,f:'landing business store'},
    {id:'maps',n:'Map and directions',d:'Help local customers find you',p:20,f:'landing business'},
    {id:'gall',n:'Gallery or portfolio',d:'Show off your best work',p:60,f:'landing business store'},
    {id:'rev',n:'Reviews section',d:'Show what customers say',p:40,f:'landing business store'},
    {id:'news',n:'Newsletter sign-up',d:'Grow a list of customers',p:60,f:'landing business store'},
    {id:'stats',n:'Visitor analytics',d:'See where visitors come from',p:40,f:'landing business store custom'},
    {id:'acc',n:'Customer accounts',d:'Logins and members-only areas',p:200,f:'business store'},
    {g:'Shop and payments',id:'chapa',n:'Chapa online payments',d:'Customers pay online (Telebirr, CBE Birr and cards)',p:150,f:'business store custom'},
    {id:'prod',n:'Product entry service',d:'I add your products for you, per batch of 25 (names, prices, photos). Every store also comes with a product admin where you can add your own',p:60,max:20,u:'batch',f:'store',self:'I will add products myself in the admin (included)',selfNote:'Products: you add them yourself in the admin (included). How many depends on your hosting plan'},
    {id:'srch',n:'Product search and filters',d:'Help shoppers find things fast',p:90,f:'store'},
    {id:'disc',n:'Discount codes and gift cards',d:'Run offers and sales',p:70,f:'store'},
    {id:'ship',n:'Delivery rules by area',d:'Rates by zone or order value',p:90,f:'store'},
    {id:'disp',n:'Delivery team panel',d:'Dispatchers get their own login. You add or remove them in the admin',p:150,f:'store'},
    {id:'wish',n:'Wishlist and order emails',d:'Saved items and automatic order emails',p:60,f:'store'},
    {id:'alert',n:'Order alerts',d:'Your team is pinged on every order',p:60,f:'store'},
    {g:'Telegram bot',id:'flow',n:'Extra bot flows',d:'One more menu, command or reply path',p:40,max:12,u:'flow',f:'telegram'},
    {id:'bcast',n:'Broadcast to your customers',d:'Send an announcement to everyone who uses your bot',p:60,f:'telegram'},
    {g:'Setup and care',id:'seo',n:'Local Google setup',d:'Google Business Profile and local basics',p:60,f:'landing business store'},
    {id:'dom',n:'Domain, hosting and email setup',d:'Set up in your name',p:50,f:'landing business store telegram custom'},
    {id:'care',n:'Monthly care',d:'Updates, backups and small changes',p:25,m:1,f:'landing business store telegram custom'}
  ],
  inc:{ /* what each level already includes, so nothing is charged twice. Levels build on the one below (not custom apps). Edit when you change a card */
    landing:{1:'tgchat',2:'tgchat rev book',3:'tgchat rev book lang stats'},
    business:{1:'book maps',2:'book maps edit tgchat blog',3:'book maps edit tgchat blog lang seo',4:'book maps edit tgchat blog lang seo'},
    store:{1:'chapa',2:'chapa ship disc acc alert wish',3:'chapa ship disc acc alert wish',4:'chapa ship disc acc alert wish'},
    telegram:{4:'bcast'},
    custom:{2:'chapa',3:'chapa',4:'chapa'}
  },
  tz:[[-720,'Baker Island'],[-660,'Samoa'],[-600,'Hawaii'],[-540,'Alaska'],[-480,'US Pacific'],[-420,'US Mountain'],[-360,'US Central, Mexico City'],[-300,'US Eastern, Bogota'],[-240,'Atlantic, Caracas'],[-210,'Newfoundland'],[-180,'Brazil, Argentina'],[-120,'Mid-Atlantic'],[-60,'Azores'],[0,'London, Accra, Dakar'],[60,'Central Europe, Lagos'],[120,'Cairo, Johannesburg, Athens'],[180,'Addis Ababa, Nairobi, Riyadh, Moscow'],[210,'Tehran'],[240,'Dubai, Baku'],[270,'Kabul'],[300,'Pakistan, Tashkent'],[330,'India, Sri Lanka'],[345,'Nepal'],[360,'Bangladesh, Almaty'],[390,'Myanmar'],[420,'Bangkok, Jakarta'],[480,'Beijing, Singapore, Perth'],[540,'Tokyo, Seoul'],[570,'Adelaide'],[600,'Sydney, Brisbane'],[660,'Solomon Islands'],[720,'Auckland, Fiji'],[780,'Tonga'],[840,'Kiribati']],
  home:180,               /* your own offset (UTC+3), used to show the call time in Addis time */
  time:'Some projects take a few weeks, others can take months. The exact date goes in your fixed quote.',
  pay:'You get a fixed quote first. Payment is in three steps: 30% to start, 40% after you approve the design and live preview, 30% when it goes live. Pay in birr or dollars.'
};
var $=function(s,r){return (r||document).querySelector(s)},esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var T=[],MN=['January','February','March','April','May','June','July','August','September','October','November','December'],now=new Date();
var TG=null;   /* set when this page runs inside Telegram as a Mini App */
var S={sheet:0,cur:'USD',t:0,a:{},self:{},rush:0,other:'',step:1,name:'',note:'',email:'',tg:'',ph:'',sent:null,sending:0,mode:'est',date:'',tm:[0,0,0],tset:0,tz:'',cy:now.getFullYear(),cm:now.getMonth()};
var bo=-now.getTimezoneOffset();CFG.tz.forEach(function(z){if(z[0]===bo)S.tz=String(bo)});

function tzl(m){var a=Math.abs(m);return 'UTC'+(m<0?'−':'+')+Math.floor(a/60)+(a%60?':'+('0'+a%60).slice(-2):'')}
function p2(n){return ('0'+n).slice(-2)}

function kd(br){return /Landing/.test(br)?'landing':/Business/.test(br)?'business':/Telegram/.test(br)?'telegram':/Store/.test(br)?'store':'custom'}
var FROMS=[];
function scan(root){root.querySelectorAll('.branch').forEach(function(b){
  var br=$('summary h3',b).textContent;var fe=$('.from',b);
  b.querySelectorAll('.tier').forEach(function(el){
    var full=$('.pr',el).textContent,pr=$('.pr',el).cloneNode(true);pr.querySelectorAll('s,small').forEach(function(x){x.remove()});
    var tx=pr.textContent,m=tx.match(/\$([\d,]+)/);
    var sp=$('.pr s',el),ls=sp&&sp.textContent.match(/\$([\d,]+)/),lp=ls?+ls[1].replace(/,/g,''):(m?+m[1].replace(/,/g,''):0),nw=m?+m[1].replace(/,/g,''):0;
    var o={br:br,lv:$('.lvl',el).textContent,n:$('h4',el).textContent,usd:lp,now:nw,off:ls&&lp?Math.round((1-nw/lp)*100)/100:0,sm:$('.pr small',el),pr:$('.pr',el),plus:/\+/.test(full),fromw:/from/i.test(tx),from:/\+|from/i.test(tx),i:T.length,k:kd(br),l:+$('.lvl',el).textContent.replace(/\D/g,'')};
    T.push(o);
    var d=document.createElement('div');d.className='tier-act';
    d.innerHTML='<button type="button" class="qb-b main" data-go="'+o.i+':2">Choose</button>'+(o.usd?'<button type="button" class="qb-b" data-go="'+o.i+':1">Customise</button>':'');
    el.appendChild(d);
  });
  /* the group's "from" price is the cheapest launch price among its levels, so it can never go stale when prices change */
  var lo=T.filter(function(t){return t.br===br&&t.now>0}).map(function(t){return t.now});
  if(fe&&lo.length)FROMS.push([fe,Math.min.apply(null,lo)]);
})}
scan(document);
/* the full price list lives on pricing.html. On any other page, load the levels from there the first time the builder or helper needs them */
var loading=null;
function needT(ok,fail){
  if(T.length){ok();return}
  if(!loading)loading=fetch('pricing.html').then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(t){scan(new DOMParser().parseFromString(t,'text/html'))});
  loading.then(function(){T.length?ok():fail()},function(){loading=null;fail()});
}
var off=$('.offer');
if(off){var bb=document.createElement('p');bb.className='qb-or reveal';bb.innerHTML='Want to see the price move as you pick? <button type="button" class="qb-link" data-go="3:1">Build your own quote</button>';off.after(bb)}
if(CFG.hide.indexOf('wa')>-1)document.querySelectorAll('.contact-row a[href*="wa.me"]').forEach(function(a){a.hidden=true});

var FX={rate:0,live:0,at:'',via:'',kind:'',days:0,stale:0,label:''};   /* no fixed rate: with no live, estimated or remembered rate the site shows dollars only */
function etbR(u){var e=u*FX.rate,s=e>=50000?500:100;return (Math.round(e/s)*s).toLocaleString()}
function haveRate(){return FX.rate>0}
function money(u){return S.cur==='USD'?'$'+Math.round(u).toLocaleString():etbR(u)+' ETB'}
/* ---- page currency: birr for visitors in Ethiopia, dollars for everyone else. A visitor's own choice is remembered ---- */
var saved='',tzET=false,CUR='USD',WHY='';
try{saved=localStorage.getItem('nigat-cur')||''}catch(e){}
try{tzET=Intl.DateTimeFormat().resolvedOptions().timeZone==='Africa/Addis_Ababa'}catch(e){}
if(saved==='ETB'||saved==='USD'){CUR=saved;WHY='saved'}else if(tzET){CUR='ETB';WHY='tz'}
var PREF=CUR;CUR=PREF==='ETB'&&haveRate()?'ETB':'USD';S.cur=CUR;   /* PREF is what the visitor wants; CUR is what can be shown right now */
function mm(u,plus){return CUR==='ETB'&&haveRate()?etbR(u)+' ETB'+(plus?'+':''):'$'+Math.round(u).toLocaleString()+(plus?'+':'')}
function prHTML(t){var pl=t.plus?'+':'',fw=t.fromw?'from ':'',n=Math.round(t.now).toLocaleString();var bd=t.off?' <span class="off">'+Math.round(t.off*100)+'% off</span>':'';
  if(CUR==='ETB')return (t.off?'<s>'+etbR(t.usd)+pl+' ETB</s> ':'')+fw+etbR(t.now)+' ETB'+pl+bd+'<small>about $'+n+pl+'</small>';
  return (t.off?'<s>$'+Math.round(t.usd).toLocaleString()+pl+'</s> ':'')+fw+'$'+n+pl+bd+(haveRate()?'<small>'+etbR(t.now)+' ETB'+pl+'</small>':'')+''}
document.querySelectorAll('.spot').forEach(function(s){s.dataset.o=s.innerHTML});
function skin(){
  T.forEach(function(t){if(t.pr&&t.usd)t.pr.innerHTML=prHTML(t)});
  FROMS.forEach(function(f){f[0].innerHTML='<small>from</small>'+mm(f[1])});
  document.querySelectorAll('.spot').forEach(function(s){s.innerHTML=s.dataset.o.replace(/\$([\d,]+)/g,function(_,n){return mm(+n.replace(/,/g,''))})});
  document.querySelectorAll('.m').forEach(function(x){x.textContent=mm(+x.dataset.usd)});
  document.querySelectorAll('[data-pc]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.pc===CUR);if(b.dataset.pc==='ETB')b.hidden=!haveRate()});
  var w=$('#cur-why');if(w)w.textContent=!haveRate()?'Birr amounts are not available right now, so prices are shown in US dollars.':WHY==='geo'?'Showing birr because you appear to be in Ethiopia.':WHY==='tz'?'Showing birr based on your time zone.':WHY==='saved'?'Your choice is saved on this device.':CUR==='USD'?'Showing US dollars.':'';
}
function setCur(c,save){PREF=c;CUR=c==='ETB'&&haveRate()?'ETB':'USD';S.cur=CUR;if(save){WHY='saved';try{localStorage.setItem('nigat-cur',c)}catch(e){}}skin();if(dlg&&dlg.open)paint()}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-pc]');if(b)setCur(b.dataset.pc,true)});
skin();
if(!saved)fetch('/api/geo').then(function(r){return r.json()}).then(function(d){if(!d||!d.country||saved)return;try{if(localStorage.getItem('nigat-cur'))return}catch(e){}var c=d.country==='ET'?'ETB':'USD';WHY=c==='ETB'?'geo':'';setCur(c,false)}).catch(function(){});
function fxAt(){if(/T12:00:00Z$/.test(FX.at))return fxDay();   /* a date with no time of day, so show the date only */
  try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(FX.at))+' Addis time'}catch(e){return FX.at}}
function fxDay(){try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',day:'numeric',month:'short',year:'numeric'}).format(new Date(FX.at))}catch(e){return FX.at}}
function fxText(){
  if(FX.live&&!FX.stale&&FX.kind==='market')return '1 USD = '+FX.rate.toLocaleString(undefined,{maximumFractionDigits:2})+' ETB (market rate'+(FX.days>1?', estimated from the last '+FX.days+' days':'')+(CFG.margin?' plus '+CFG.margin+'% for bank charges':'')+', '+fxDay()+'). Banks and exchange offices can use a different rate.';
  if(FX.live&&FX.stale)return '1 USD = '+FX.rate.toLocaleString(undefined,{maximumFractionDigits:2})+' ETB, the last rate this device saw ('+fxDay()+'). The live rate could not be read just now.';
  if(FX.live)return '1 USD = '+FX.rate.toLocaleString(undefined,{maximumFractionDigits:2})+' ETB, '+(FX.label||'the Commercial Bank of Ethiopia selling rate')+', checked '+fxAt()+'.';
  return 'not available right now.';
}
function applyFx(){
  CUR=PREF==='ETB'&&haveRate()?'ETB':'USD';S.cur=CUR;
  skin();
  document.querySelectorAll('.rc-top [data-cur="ETB"]').forEach(function(b){b.hidden=!haveRate()});
  if(haveRate())document.querySelectorAll('[data-etb]').forEach(function(e){e.textContent=etbR(+e.dataset.etb)});
  var f=$('#fx');if(f)f.textContent=FX.live?'Birr amounts use '+fxText():haveRate()?'':'Birr amounts are '+fxText()+' Prices are shown in US dollars.';
  var AT={allratestoday:['https://allratestoday.com/',' Rates via AllRatesToday.'],'er-api':['https://www.exchangerate-api.com',' Rates by Exchange Rate API.']}[FX.via];   /* sources that ask for a credit link */
  if(f&&FX.live&&!FX.stale&&AT){var al=document.createElement('a');al.href=AT[0];al.target='_blank';al.rel='noopener noreferrer';al.textContent=AT[1];f.appendChild(al)}
  if(f&&FX.live&&FX.via==='exchange.et'){var ex=document.createElement('a');ex.href='https://exchange.et';ex.target='_blank';ex.rel='noopener noreferrer';ex.textContent='exchange.et';f.appendChild(document.createTextNode(' Source: '));f.appendChild(ex);f.appendChild(document.createTextNode('. Birr prices are rounded.'))}
  if(dlg&&dlg.open)paint();
}
function inc(a,t){return (' '+((CFG.inc[t.k]||{})[t.l]||'')+' ').indexOf(' '+a.id+' ')>-1}
function calc(){
  var t=T[S.t],L=[],M=[],sub=t.usd;
  CFG.addons.forEach(function(a){if(a.f.indexOf(t.k)<0||a.not===t.k+t.l||inc(a,t))return;var q=S.a[a.id]||0;
    if(S.self[a.id]){L.push([a.selfNote||a.n+': you add them yourself',null,a.id]);return}
    if(!q)return;var c=q*a.p;
    if(a.m){M.push([a.n,c,a.id]);return}
    sub+=c;L.push([a.n+(a.u?' ×'+q:''),c,a.id])});
  if(S.other.trim())L.push(['Other: '+S.other.trim(),null,'other']);
  var dc=t.usd?sub*t.off:0,net=sub-dc,r=S.rush?net*CFG.rush:0,tot=net+r;
  return{t:t,L:L,M:M,dc:dc,r:r,tot:tot,dep:tot*CFG.deposit};
}
function utc(){var d=S.date.split('-');return Date.UTC(+d[0],d[1]-1,+d[2],S.tm[0],S.tm[1],S.tm[2])-(+S.tz)*60000}
function fmtAt(ms,off){var d=new Date(ms+off*60000);return d.getUTCDate()+' '+MN[d.getUTCMonth()]+' '+d.getUTCFullYear()+', '+p2(d.getUTCHours())+':'+p2(d.getUTCMinutes())+':'+p2(d.getUTCSeconds())}
function missing(){
  var m=[];if(!S.name.trim())m.push('your name');
  if(S.mode==='call'){if(!S.date)m.push('a date');if(!S.tset)m.push('a time');if(S.tz==='')m.push('your time zone');
    if(S.date&&S.tset&&S.tz!==''&&utc()<=Date.now())m.push('a time that is still ahead')}
  return m;
}
function link(re){var a=[].filter.call(document.querySelectorAll('.contact-row a'),function(x){return !x.hidden&&!/YOUR_/.test(x.getAttribute('href')||'')&&re.test(x.href)})[0];return a&&a.href}
/* contact buttons that still hold a YOUR_ placeholder stay hidden, so nobody lands on a broken link */
document.querySelectorAll('.contact-row a').forEach(function(a){if(/YOUR_/.test(a.getAttribute('href')||''))a.hidden=true});
/* open a link the reliable way: mail apps in this tab, everything else in a new tab through a real link click */
function go(u){if(/^mailto:/i.test(u)){location.href=u;return}var a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';document.body.appendChild(a);a.click();a.remove()}
function copyNow(t){var ok=false;try{var x=document.createElement('textarea');x.value=t;x.setAttribute('readonly','');x.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.appendChild(x);x.select();x.setSelectionRange(0,t.length);ok=document.execCommand('copy');x.remove()}catch(e){}
  if(!ok&&navigator.clipboard&&navigator.clipboard.writeText){try{navigator.clipboard.writeText(t).catch(function(){});ok=true}catch(e){}}
  return ok}
function summary(){
  var fxl=FX.live?'Rate used: '+fxText()+'\n':'';
  var c=calc(),s='Hi Muse, I built an estimate on your site.\nName: '+S.name.trim()+'\nPlan: '+c.t.br+', '+c.t.lv+' '+c.t.n+(c.t.usd?' (list price $'+c.t.usd+')':' (custom quote)')+'\n';
  c.L.forEach(function(l){s+='+ '+l[0]+(l[1]!==null?': $'+l[1]:' (to be quoted)')+'\n'});
  if(c.dc)s+='Launch offer: -$'+Math.round(c.dc)+' ('+Math.round(c.t.off*100)+'% off)\n';
  if(c.r)s+='+ Faster delivery: $'+Math.round(c.r)+'\n';
  if(c.t.usd)s+='Estimated total: $'+Math.round(c.tot)+(haveRate()?' (about '+etbR(c.tot)+' ETB)':'')+'\n';
  c.M.forEach(function(l){s+='Monthly: '+l[0]+' $'+l[1]+'/month\n'});
  if(S.mode==='call'){var u=utc();s+='I would like a call: '+fmtAt(u,+S.tz)+' ('+tzl(+S.tz)+'), which is '+fmtAt(u,CFG.home)+' in Addis Ababa.\n'}
  if(S.note.trim())s+='Note: '+S.note.trim()+'\n';
  return s+(c.t.usd?fxl:'');
}

var dlg=document.createElement('dialog');dlg.id='qb';dlg.setAttribute('aria-label','Build your quote');
dlg.innerHTML='<button class="qb-x" type="button" aria-label="Close">×</button><div class="qb-main"><ol class="qb-steps"><li data-s="1">1 Build</li><li data-s="2">2 Your details</li><li data-s="3">3 Send</li></ol><div class="qb-body"></div></div><div class="qb-scrim"></div><aside class="qb-rec" aria-live="polite"><div class="rc-sheet" id="rc-sheet"></div><div class="rc-bar"><button type="button" class="rc-tog" aria-expanded="false" aria-controls="rc-sheet"><span class="rc-lab">Estimate</span><b class="rc-bt"></b><small class="rc-bd"></small><i aria-hidden="true">⌃</i></button><button type="button" class="qb-b rc-back" hidden>Back</button><button type="button" class="qb-b main rc-go" hidden>Next</button></div></aside>';
document.body.appendChild(dlg);
var body=$('.qb-body',dlg),rec=$('.rc-sheet',dlg);
function setSheet(v){S.sheet=v;dlg.classList.toggle('sheet-open',!!v);var t=$('.rc-tog',dlg);if(t)t.setAttribute('aria-expanded',!!v)}
function syncBar(){var go=$('.rc-go',dlg),bk=$('.rc-back',dlg),nx=$('.qb-nav .main',body),pv=$('.qb-nav [data-step]:not(.main)',body);if(!go)return;go.hidden=!nx;if(nx){go.textContent=nx.dataset.short||'Next';go.disabled=nx.disabled}bk.hidden=!pv;if(pv)bk.dataset.step=pv.dataset.step}

function calHTML(){
  var y=S.cy,m=S.cm,lead=(new Date(y,m,1).getDay()+6)%7,dim=new Date(y,m+1,0).getDate(),td=new Date(now.getFullYear(),now.getMonth(),now.getDate()),atMin=y===td.getFullYear()&&m===td.getMonth();
  var h='<div class="cal-h"><button type="button" data-cm="-1" aria-label="Previous month"'+(atMin?' disabled':'')+'>‹</button><b>'+MN[m]+' '+y+'</b><button type="button" data-cm="1" aria-label="Next month">›</button></div><div class="cal-g">';
  ['Mo','Tu','We','Th','Fr','Sa','Su'].forEach(function(d){h+='<i>'+d+'</i>'});
  for(var i=0;i<lead;i++)h+='<span></span>';
  for(var d=1;d<=dim;d++){var k=y+'-'+p2(m+1)+'-'+p2(d);h+='<button type="button" data-day="'+k+'"'+(new Date(y,m,d)<td?' disabled':'')+(S.date===k?' class="on" aria-pressed="true"':'')+'>'+d+'</button>'}
  return h+'</div>';
}
function timeHTML(){
  var h='<div class="tm'+(S.tset?' set':'')+'" role="group" aria-label="Time, hours minutes seconds">';
  ['Hours','Minutes','Seconds'].forEach(function(n,i){
    h+=(i?'<b>:</b>':'')+'<div><button type="button" data-tu="'+i+':1" aria-label="'+n+' up">▲</button><output>'+p2(S.tm[i])+'</output><button type="button" data-tu="'+i+':-1" aria-label="'+n+' down">▼</button><small>'+n+'</small></div>'});
  return h+'</div>';
}
function tzHTML(){
  var h='<select id="qb-tz"><option value="">Choose your time zone</option>';
  CFG.tz.forEach(function(z){h+='<option value="'+z[0]+'"'+(String(z[0])===S.tz?' selected':'')+'>'+tzl(z[0])+' · '+z[1]+'</option>'});
  return h+'</select>';
}
function render(){
  dlg.querySelectorAll('.qb-steps li').forEach(function(l){l.classList.toggle('on',+l.dataset.s===S.step)});
  var t=T[S.t],h='';
  if(S.step===1){
    h='<h3>Make it yours</h3><label class="qb-l">Starting plan<select id="qb-t">';
    var g='';T.forEach(function(x){if(x.br!==g){if(g)h+='</optgroup>';h+='<optgroup label="'+esc(x.br)+'">';g=x.br}h+='<option value="'+x.i+'"'+(x.i===S.t?' selected':'')+'>'+esc(x.lv+' · '+x.n)+(x.usd?' · '+(x.from?'from ':'')+'$'+x.now:'')+'</option>'});
    h+='</optgroup></select></label>';
    if(!t.usd)h+='<p class="qb-note">This level is quoted per project. Choose it and we will talk through what you need.</p>';
    else{
      var vis=[],grp='',lg='';
      CFG.addons.forEach(function(a){if(a.g)grp=a.g;if(a.f.indexOf(t.k)>-1&&a.not!==t.k+t.l)vis.push([a,grp])});
      vis.forEach(function(v){var a=v[0];
        if(v[1]!==lg){h+=(lg?'</div>':'')+'<h4 class="qb-g">'+v[1]+'</h4><div class="qb-add">';lg=v[1]}
        if(inc(a,t)){h+='<div class="qb-row inc" data-a="'+a.id+'"><div><b>'+a.n+'</b><small>Already in your plan</small></div><span class="ck">✓ Included</span></div>';return}
        h+='<div class="qb-row" data-a="'+a.id+'"><div><b>'+a.n+'</b><small>'+a.d+'</small></div><span class="pp">+$'+a.p+(a.u?' / '+a.u:a.m?' / month':'')+'</span>'+
        (a.max?'<span class="st"><button type="button" data-d="-1" aria-label="Less">−</button><output>0</output><button type="button" data-d="1" aria-label="More">+</button></span>':'<button type="button" class="tg" aria-pressed="false">Add</button>')+
        (a.self?'<button type="button" class="self" data-self="1" aria-pressed="false">'+a.self+'</button>':'')+'</div>'});
      h+='</div><label class="qb-l qb-o">Something not listed? Tell me<input id="qb-other" maxlength="120" value="'+esc(S.other)+'" placeholder="e.g. an online menu with photos"></label>'+
        '<label class="qb-chk"><input type="checkbox" id="qb-rush"'+(S.rush?' checked':'')+'> Faster delivery (+'+Math.round(CFG.rush*100)+'%)</label>'}
    h+='<div class="qb-nav"><span></span><button type="button" class="qb-b main" data-step="2" data-short="Next">Next: your details</button></div>';
  }else if(S.step===2){
    h='<h3>Your details</h3><label class="qb-l">Your name <i>(required)</i><input id="qb-n" autocomplete="name" value="'+esc(S.name)+'"></label>'+
      '<div class="qb-ch"><button type="button" class="qb-card'+(S.mode==='est'?' on':'')+'" data-mode="est"><b>Just send my estimate</b><small>Muse replies in chat</small></button><button type="button" class="qb-card'+(S.mode==='call'?' on':'')+'" data-mode="call"><b>Book a call</b><small>Pick a date and time</small></button></div>';
    if(S.mode==='call')h+='<div class="qb-call"><label class="qb-l">Your time zone <i>(required)</i>'+tzHTML()+'</label><div class="cal" id="qb-cal">'+calHTML()+'</div><div class="qb-l">Time <i>(required, 24-hour clock)</i><div id="qb-tm">'+timeHTML()+'</div></div></div>';
    h+='<label class="qb-l">Anything else? <i>(optional)</i><textarea id="qb-note" rows="2" maxlength="300">'+esc(S.note)+'</textarea></label><p class="qb-note" id="qb-hint"></p>'+
      '<div class="qb-nav"><button type="button" class="qb-b" data-step="1">Back</button><button type="button" class="qb-b main" id="qb-go" data-step="3" data-short="Send">Send my estimate</button></div>';
  }else{
    var pl=[['tg','Telegram','Fastest reply. Paste your copied estimate into the chat.',/t\.me/],['ms','Messenger','Paste your copied estimate into a message.',/m\.me/],['em','Email','Opens your email app with the details ready to send.',/^mailto:/,'If you use this option, please check your spam folder for our reply and mark it as "Not spam".'],['wa','WhatsApp','Opens WhatsApp with the details already typed.',/wa\.me/]];
    if(S.sent){
      h='<div class="qb-done"><h3>Sent</h3><p>Thanks for contacting us! We will be in touch soon with your price and all the details.</p>'+(S.sent.email?'<p class="qb-note">We emailed you a confirmation. If you do not see it, check your spam folder and mark it as "Not spam".</p>':'')+(TG?'<p class="qb-note">Muse will reply to you here in Telegram.</p>':'')+'</div><div class="qb-nav"><button type="button" class="qb-b" data-step="1">Change my estimate</button><span></span></div>';
    }else{
      h='<h3>Send it to Muse</h3><p class="qb-note">'+(TG?'Muse will reply to you here in Telegram. An email is optional.':'Leave at least one way to reach you. Muse replies there.')+'</p>'+
        '<label class="qb-l">Email <i>(optional)</i><input id="qb-em" type="email" autocomplete="email" maxlength="120" value="'+esc(S.email)+'"></label>'+
        (TG?'':'<label class="qb-l">Telegram username <i>(optional)</i><input id="qb-tgu" autocomplete="off" maxlength="33" placeholder="@username" value="'+esc(S.tg)+'"></label><label class="qb-l">Phone or WhatsApp <i>(optional)</i><input id="qb-ph" type="tel" autocomplete="tel" maxlength="30" value="'+esc(S.ph)+'"></label>')+
        '<p class="qb-note">If you add an email, we send a confirmation there. Please check your spam folder and mark it as "Not spam".</p>'+
        '<input id="qb-hp" class="qb-hp" tabindex="-1" autocomplete="off" aria-hidden="true">'+
        '<p class="qb-note qb-pay">Payment in three steps: 30% to start, 40% after you approve the design and live preview, 30% when it goes live.</p><p class="qb-note" id="qb-hint3"></p><p class="qb-note" id="qb-m"></p><div class="qb-nav"><button type="button" class="qb-b" data-step="2">Back</button><button type="button" class="qb-b main" id="qb-now" data-short="Send">Send now</button></div>';
      if(!TG){
        var cards='';
        pl.forEach(function(p){if(CFG.hide.indexOf(p[0])>-1||!link(p[3]))return;cards+='<button type="button" class="qb-card" data-pl="'+p[0]+'"><b>'+p[1]+'</b><small>'+p[2]+'</small>'+(p[4]?'<small class="qb-spam">'+p[4]+'</small>':'')+'</button>'});
        if(cards)h+='<h4 class="qb-or">Or send it yourself</h4><div class="qb-ch">'+cards+'</div>';
      }
    }
  }
  body.innerHTML=h;paint();ok();
}
var EM=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
function contactMissing(){
  var e=S.email.trim(),t=S.tg.trim(),p=S.ph.trim();
  if(e&&!EM.test(e))return 'Check your email address.';
  if(TG)return '';                       /* inside Telegram the visitor is already known */
  if(t&&!/^@?[A-Za-z0-9_]{5,32}$/.test(t))return 'Check your Telegram username.';
  if(p&&!/^[+\d][\d\s()-]{6,19}$/.test(p))return 'Check your phone number.';
  if(!e&&!t&&!p)return 'Add an email, a Telegram username or a phone number so Muse can reply.';
  return '';
}
function ok(){var b=$('#qb-go'),m=missing(),hn=$('#qb-hint');if(b){b.disabled=!!m.length;if(hn)hn.textContent=m.length?'Still needed: '+m.join(', ')+'.':''}
  var nb=$('#qb-now');if(nb){var cm=contactMissing();nb.disabled=!!cm||!!S.sending;var h3=$('#qb-hint3');if(h3)h3.textContent=cm}
  syncBar()}
/* sends the estimate through the site: it reaches Muse on Telegram (and by email), and the visitor gets an automatic reply by email */
function sendNow(){
  var cm=contactMissing();if(cm||S.sending)return;
  var btn=$('#qb-now'),sm=$('#qb-m'),hp=$('#qb-hp');
  S.sending=1;btn.disabled=true;btn.textContent='Sending…';if(sm)sm.textContent='';
  function fail(msg,st){
    S.sending=0;var b=$('#qb-now');if(b){b.disabled=false;b.textContent='Send now'}
    var m=$('#qb-m');if(m)m.textContent=(st===503||!msg?'Sending from the site is not available right now.':msg)+(TG?'':' You can still send it yourself with the options below.');
  }
  fetch('/api/quote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:S.name.trim(),email:S.email.trim(),telegram:S.tg.trim(),phone:S.ph.trim(),notes:S.note.trim(),text:summary(),mode:S.mode,hp:hp?hp.value:'',initData:TG?TG.initData:''})})
    .then(function(r){return r.json().catch(function(){return {ok:false}}).then(function(j){return {r:r,j:j}})})
    .then(function(x){if(x.j&&x.j.ok){S.sending=0;S.sent={email:x.j.email==='sent'};render()}else fail(x.j&&x.j.error,x.r.status)})
    .catch(function(){fail()});
}
function paint(){
  var c=calc();
  CFG.addons.forEach(function(a){var r=$('[data-a="'+a.id+'"]',body);if(!r||r.classList.contains('inc'))return;var q=S.a[a.id]||0,sf=S.self[a.id];
    var o=$('output',r);if(o)o.textContent=q;var b=$('.tg',r);if(b){b.setAttribute('aria-pressed',!!q);b.textContent=q?'Added':'Add'}
    var sb=$('.self',r);if(sb)sb.setAttribute('aria-pressed',!!sf);
    r.querySelectorAll('.st button').forEach(function(x){x.disabled=!!sf});r.classList.toggle('on',!!(q||sf))});
  var x=function(id,n){return id?'<button type="button" class="rc-x" data-rm="'+id+'" aria-label="Remove '+esc(n)+'">×</button>':''};
  var h='<div class="rc-top"><b>Your estimate</b><span class="cur"><button type="button" data-cur="USD" class="'+(S.cur==='USD'?'on':'')+'">USD</button>'+(haveRate()?'<button type="button" data-cur="ETB" class="'+(S.cur==='ETB'?'on':'')+'">ETB</button>':'')+'</span><button type="button" class="rc-min" aria-label="Close your estimate">⌄</button></div>';
  h+='<div class="rc-l rc-base"><span>'+esc(c.t.lv+' '+c.t.n)+'</span><span class="rc-a">'+(c.t.usd?money(c.t.usd):'Custom')+'</span></div>';
  c.L.forEach(function(l){h+='<div class="rc-l"><span>'+esc(l[0])+'</span><span class="rc-a">'+(l[1]===null?'':money(l[1]))+'</span>'+x(l[2],l[0])+'</div>'});
  if(c.dc)h+='<div class="rc-l rc-d"><span>Launch offer, '+Math.round(c.t.off*100)+'% off</span><span class="rc-a">−'+money(c.dc)+'</span></div>';
  if(c.r)h+='<div class="rc-l"><span>Faster delivery</span><span class="rc-a">'+money(c.r)+'</span>'+x('rush','Faster delivery')+'</div>';
  if(c.t.usd){h+='<div class="rc-t"><span>Total'+(c.t.from?' (from)':'')+'</span><b>'+money(c.tot)+'</b></div><div class="rc-l"><span>Deposit to start</span><span class="rc-a">'+money(c.dep)+'</span></div>';
    c.M.forEach(function(l){h+='<div class="rc-l"><span>'+esc(l[0])+'</span><span class="rc-a">'+money(l[1])+' / month</span>'+x(l[2],l[0])+'</div>'})}
  else h+='<div class="rc-t"><span>Total</span><b>Quoted</b></div>';
  if(S.mode==='call'&&S.step>1&&S.date&&S.tset&&S.tz!=='')h+='<div class="rc-l rc-c"><span>Call</span><span class="rc-a">'+fmtAt(utc(),CFG.home).slice(0,-3)+' Addis time</span></div>';
  rec.innerHTML=h+'<p class="rc-f">This is an estimate. We agree the fixed price after a short chat.'+(S.cur==='ETB'?' Birr at '+esc(fxText()):'')+'</p>';
  var bt=$('.rc-bt',dlg),bd=$('.rc-bd',dlg);if(bt)bt.textContent=c.t.usd?money(c.tot):'Quoted';if(bd)bd.textContent=c.t.usd?'Deposit '+money(c.dep):'Custom quote';
  syncBar();
}
function open(i,s,pre,note){needT(function(){setSheet(0);S.t=+i;S.step=+s;S.a={};if(pre)Object.keys(pre).forEach(function(k){S.a[k]=pre[k]});S.self={};S.rush=0;S.other='';if(note)S.note=note;if(!dlg.open)dlg.showModal();render()},function(){location.href='pricing.html#quote='+i+':'+s+(pre&&Object.keys(pre).length?':'+Object.keys(pre).join('+'):'')})}
function send(p){
  var m=summary(),u,sm=$('#qb-m'),nm={tg:'Telegram',ms:'Messenger',em:'your email app',wa:'WhatsApp'}[p],copied=false;
  if(p==='em'){u=link(/^mailto:/);if(u)u=u.split('?')[0]+'?subject='+encodeURIComponent('Website estimate from '+S.name.trim())+'&body='+encodeURIComponent(m)}
  else if(p==='wa'){u=link(/wa\.me/);if(u)u=u.split('?')[0]+'?text='+encodeURIComponent(m)}
  else{u=link(p==='ms'?/m\.me/:/t\.me/);if(u)copied=copyNow(m)}
  if(!u){sm.textContent='That contact link is not set up yet.';return}
  go(u);
  var again='<a href="'+esc(u)+'"'+(p==='em'?'':' target="_blank" rel="noopener noreferrer"')+'>Open '+nm+' again</a>';
  if(p==='tg'||p==='ms')sm.innerHTML=(copied?'Estimate copied. Paste it into the chat. ':'Could not copy it automatically, so copy the text below and paste it into the chat. ')+again+(copied?'':'<textarea class="qb-copy" readonly></textarea>');
  else sm.innerHTML='If '+nm+' did not open, '+again.charAt(0).toLowerCase()+again.slice(1)+', or copy the text below and send it yourself.'+(p==='em'?' Please check your spam folder for our reply and mark it as "Not spam".':'')+'<textarea class="qb-copy" readonly></textarea>';
  var ta=$('.qb-copy',sm);if(ta){ta.value=m;ta.onfocus=function(){ta.select()}}
}
dlg.addEventListener('click',function(e){
  var x=e.target,b=x.closest('button');
  if(x===dlg||(b&&b.classList.contains('qb-x'))){dlg.close();return}
  if(x.classList.contains('qb-scrim')){setSheet(0);return}
  if(!b||b.disabled)return;
  if(b.id==='qb-now'){sendNow();return}
  var d=b.dataset;
  if(b.classList.contains('rc-tog')){setSheet(S.sheet?0:1);return}
  if(b.classList.contains('rc-min')){setSheet(0);return}
  if(b.classList.contains('rc-go')){var n=$('.qb-nav .main',body);if(n&&!n.disabled)n.click();return}
  if(d.rm){var id=d.rm;if(id==='other'){S.other='';var oi=$('#qb-other');if(oi)oi.value=''}else if(id==='rush'){S.rush=0;var rc=$('#qb-rush');if(rc)rc.checked=false}else{S.a[id]=0;S.self[id]=0}paint();return}
  if(d.step){if(d.step==='3'&&missing().length)return;S.step=+d.step;render();return}
  if(d.cur){setCur(d.cur,true);return}
  if(d.mode){S.mode=d.mode;render();return}
  if(d.pl){send(d.pl);return}
  if(d.cm){S.cm+=+d.cm;if(S.cm>11){S.cm=0;S.cy++}if(S.cm<0){S.cm=11;S.cy--}$('#qb-cal').innerHTML=calHTML();return}
  if(d.day){S.date=d.day;$('#qb-cal').innerHTML=calHTML();ok();paint();return}
  if(d.tu){var p=d.tu.split(':'),i=+p[0],mod=i?60:24;S.tm[i]=(S.tm[i]+ +p[1]+mod)%mod;S.tset=1;$('#qb-tm').innerHTML=timeHTML();ok();paint();return}
  var r=b.closest('.qb-row');
  if(r){var a=CFG.addons.filter(function(z){return z.id===r.dataset.a})[0],q=S.a[a.id]||0;
    if(d.self){S.self[a.id]=S.self[a.id]?0:1;if(S.self[a.id])S.a[a.id]=0}
    else{if(d.d)q=Math.max(0,Math.min(a.max,q+ +d.d));else q=q?0:1;S.a[a.id]=q;if(q)S.self[a.id]=0}
    paint()}
});
dlg.addEventListener('cancel',function(e){if(S.sheet){e.preventDefault();setSheet(0)}});
dlg.addEventListener('close',function(){setSheet(0)});
dlg.addEventListener('change',function(e){var i=e.target.id;
  if(i==='qb-t'){S.t=+e.target.value;S.a={};S.self={};render()}
  if(i==='qb-rush'){S.rush=e.target.checked?1:0;paint()}
  if(i==='qb-tz'){S.tz=e.target.value;ok();paint()}
});
dlg.addEventListener('input',function(e){var i=e.target.id;
  if(i==='qb-n'){S.name=e.target.value;ok()}
  if(i==='qb-note')S.note=e.target.value;
  if(i==='qb-em'){S.email=e.target.value;ok()}
  if(i==='qb-tgu'){S.tg=e.target.value;ok()}
  if(i==='qb-ph'){S.ph=e.target.value;ok()}
  if(i==='qb-other'){S.other=e.target.value;paint()}
});
document.addEventListener('click',function(e){var b=e.target.closest('[data-go]');if(b){var p=b.dataset.go.split(':');open(p[0],p[1])}});

/* helper bot */
var fab=document.createElement('button');fab.className='bot-fab';fab.type='button';fab.setAttribute('aria-label','Open the Nigat helper');
/* resting: just the logo. On hover or keyboard focus it grows into the orange "NEED HELP?" shape (see quote.css). The logo is drawn inline so it can turn one dark colour on the orange. */
fab.innerHTML='<span class="fab-in"><svg class="fab-logo" viewBox="0 0 66 64" width="36" height="35" aria-hidden="true" focusable="false"><path class="fl-sun" d="M14 46a14 14 0 0 1 28 0z"/><g class="fl-rays" fill="none" stroke-width="3.6" stroke-linecap="round"><line x1="44.5" y1="36.5" x2="50.5" y2="33"/><line x1="37.5" y1="29.5" x2="41" y2="23.5"/><line x1="28" y1="27" x2="28" y2="20"/><line x1="18.5" y1="29.5" x2="15" y2="23.5"/><line x1="11.5" y1="36.5" x2="5.5" y2="33"/></g><rect class="fl-ink" x="4" y="50" width="56" height="4" rx="2"/><path class="fl-ink" d="M42 21C46 12 51 13 53 19C55 13 60 12 63 20C59 18 56 19 53 23C50 19 46 18 42 21Z"/></svg><span class="fab-lbl">Need help?</span></span>';
/* desktop: keep the helper just right of the logo, whatever the header height is */
function placeHelp(){var l=document.querySelector('.nav-logo');if(!l)return;var r=l.getBoundingClientRect(),s=document.documentElement.style;s.setProperty('--help-x',Math.round(r.right+28)+'px');s.setProperty('--help-y',Math.round(r.top+r.height/2-((document.querySelector('.bot-fab')||{}).offsetHeight||38)/2)+'px')}
placeHelp();['load','resize','scroll'].forEach(function(e){addEventListener(e,placeHelp,{passive:true})});
var nv=document.getElementById('nav');if(nv)nv.addEventListener('transitionend',placeHelp);if(document.fonts)document.fonts.ready.then(placeHelp);
var bot=document.createElement('div');bot.className='bot';bot.hidden=true;bot.setAttribute('role','dialog');bot.setAttribute('aria-label','Nigat helper');
bot.innerHTML='<div class="bot-h"><b>Nigat helper</b><span class="bot-btns"><button type="button" class="bot-big" aria-label="Make the chat bigger" aria-pressed="false"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9 7M2 14l5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" class="bot-min" aria-label="Minimise the chat, keep the conversation" title="Minimise (keeps the conversation)"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12h10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><button type="button" class="bot-x" aria-label="Close the chat and clear it" title="Close and clear the chat">×</button></span></div><div class="bot-log" aria-live="polite"></div><div class="bot-o"></div><form class="bot-f"><input id="bot-q" type="text" maxlength="400" placeholder="Ask me anything" autocomplete="off" aria-label="Your question"><button type="submit" class="qb-b main bot-send" aria-label="Send"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 14V4M4.5 8.5L9 4l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form><p class="bot-n">Automated assistant. Please do not share passwords, ID numbers or payment details.</p>';
document.body.appendChild(fab);document.body.appendChild(bot);
var log=$('.bot-log',bot),ops=$('.bot-o',bot),started=0,pick={};
var adv={on:0,known:{},msgs:[],asked:0,busy:0,last:null};   /* smart plan advisor state, see advStart below */
function say(t,me){var p=document.createElement('p');p.className=me?'me':'bt';p.textContent=t;log.appendChild(p);log.scrollTop=log.scrollHeight}
function ask(list){ops.innerHTML='';ops.classList.remove('qopen');list.forEach(function(o){var b=document.createElement('button');b.type='button';b.textContent=o[0];b.onclick=function(){say(o[0],1);o[1]()};ops.appendChild(b)})}
/* the quick questions fold into one bar so they take one line of room; the advisor's answer choices use ask() and stay visible */
function askQ(list){
  ops.innerHTML='';ops.classList.remove('qopen');
  var h=document.createElement('button');h.type='button';h.className='bot-qh';h.setAttribute('aria-expanded','false');
  h.innerHTML='<span>Quick questions</span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var l=document.createElement('div');l.className='bot-ql';l.hidden=true;
  list.forEach(function(o){var b=document.createElement('button');b.type='button';b.textContent=o[0];b.onclick=function(){say(o[0],1);o[1]()};l.appendChild(b)});
  h.onclick=function(){var op=l.hidden;l.hidden=!op;h.setAttribute('aria-expanded',op?'true':'false');ops.classList.toggle('qopen',op);log.scrollTop=log.scrollHeight};
  ops.appendChild(h);ops.appendChild(l);
}
function home(){if(adv.on&&adv.last){ask([['Carry on choosing my plan',advResume],['Start over',function(){advStart()}],['Talk to Muse',talk]]);return}askQ([['Find my plan',function(){advStart()}],['How does pricing work?',function(){say('Every plan has a starting price, and the prices shown already include the launch discount. Customise lets you add pages, languages and payments and watch the total change. The final price is a fixed quote after a short chat.');home()}],['How long does it take?',function(){say(CFG.time);home()}],['How do I pay?',function(){say(CFG.pay);home()}],['Talk to Muse',talk]])}
function talk(){say('The quickest way is Telegram. Muse replies personally.');var o=[];[['Telegram','tg',/t\.me/],['Messenger','ms',/m\.me/],['Email','em',/^mailto:/],['WhatsApp','wa',/wa\.me/]].forEach(function(c){var u=link(c[2]);if(u&&CFG.hide.indexOf(c[1])<0)o.push([c[0],function(){go(u);home()}])});o.push(['Back',home]);ask(o)}
function kind(){needT(function(){say('What do you need?');var br=[],o=[];T.forEach(function(t){if(br.indexOf(t.br)<0)br.push(t.br)});br.forEach(function(b){o.push([b,function(){pick.b=b;budget()}])});ask(o)},function(){say('Opening the full price list for you.');setTimeout(function(){location.href='pricing.html'},700)})}
function budget(){say('Roughly what budget do you have?');ask([['Under $600',600],['$600 to $1,500',1500],['$1,500 to $3,000',3000],['More than $3,000',1e9]].map(function(x){return[x[0],function(){rec2(x[1])}]}))}
function rec2(max){
  var l=T.filter(function(t){return t.br===pick.b&&t.usd}),best=l.filter(function(t){return t.now<=max}).pop()||l[0];
  say('Closest fit: '+best.lv+', '+best.n+(best.now>max?' (a little above your budget, but it is the smallest one)':'')+', from $'+best.now.toLocaleString()+'.');
  ask([['Choose it',function(){bot.hidden=true;open(best.i,2)}],['Customise it',function(){bot.hidden=true;open(best.i,1)}],['Start over',home]]);
}
function useRate(rate,kind,at,via,days,restored,label){FX.rate=kind==='market'?rate*(1+(CFG.margin||0)/100):rate;FX.live=1;FX.stale=restored?1:0;FX.kind=kind||'bank';FX.via=via||'';FX.label=label||'';FX.days=days||0;FX.at=at||new Date().toISOString();
  if(!restored)try{localStorage.setItem('nigat-rate',JSON.stringify({r:rate,k:kind||'bank',at:FX.at,v:FX.via,d:FX.days,l:FX.label,t:Date.now()}))}catch(e){}}
/* a rate this device saw in the last 14 days is the last resort before showing dollars only */
function restoreRate(){try{var o=JSON.parse(localStorage.getItem('nigat-rate')||'null');if(o&&o.r>50&&o.r<500&&Date.now()-o.t<14*864e5){useRate(o.r,o.k,o.at,o.v,o.d,1,o.l);return true}}catch(e){}return false}
function addisDay(n){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Addis_Ababa'}).format(new Date(Date.now()-n*864e5))}
/* same maths as api/rate.js: read the last 7 daily copies, drop odd readings, fit a line and read it at today (average if under 4 days) */
function estimate(pts){
  var by={},a,med,n,last,avg,rate,method='latest';
  pts.forEach(function(p){if(p&&/^\d{4}-\d{2}-\d{2}$/.test(p.d)&&p.e>50&&p.e<500)by[p.d]=p.e});
  a=Object.keys(by).sort().map(function(d){return{d:d,t:Date.parse(d+'T00:00:00Z')/864e5,e:by[d]}});
  if(!a.length)return null;
  var nd=a[a.length-1].d;
  med=a.map(function(x){return x.e}).sort(function(x,y){return x-y})[a.length>>1];
  a=a.filter(function(x){return Math.abs(x.e-med)/med<0.04});
  n=a.length;last=a[n-1];avg=a.reduce(function(t,x){return t+x.e},0)/n;rate=last.e;
  if(n>=2){rate=avg;method='average'}
  if(n>=4){var mt=a.reduce(function(t,x){return t+x.t},0)/n,sxx=0,sxy=0;a.forEach(function(x){sxx+=(x.t-mt)*(x.t-mt);sxy+=(x.t-mt)*(x.e-avg)});
    var sl=sxx?sxy/sxx:0,today=Date.parse(addisDay(0)+'T00:00:00Z')/864e5;rate=Math.min(avg*1.015,Math.max(avg*0.985,avg+sl*(today-mt)));method='trend'}
  return{rate:Math.round(rate*100)/100,days:n,method:method,latestDate:last.d,newest:by[nd],newestDate:nd}}
function marketUrls(){
  var u=['https://latest.currency-api.pages.dev/v1/currencies/usd.json','https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json'];
  for(var n=0;n<7;n++){var d=addisDay(n),p=d.split('-');u.push('https://'+d+'.currency-api.pages.dev/v1/currencies/usd.json','https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@'+(+p[0])+'.'+(+p[1])+'.'+(+p[2])+'/v1/currencies/usd.json')}
  return u}
/* the browser's own fallback: the free daily data first, then two more free sources that allow browser requests */
function addisOf(ms){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Addis_Ababa'}).format(new Date(ms))}catch(e){return ''}}
function moreMarket(){
  var from=function(u,f){return fetch(u).then(function(r){return r.json()}).then(f).catch(function(){return null})};
  return Promise.all([
    from('https://open.er-api.com/v6/latest/USD',function(j){var e=j&&j.rates&&+j.rates.ETB;return e>50&&e<500&&j.time_last_update_unix?{e:e,d:addisOf(j.time_last_update_unix*1000),via:'er-api'}:null}),
    from('https://api.frankfurter.dev/v2/rate/USD/ETB',function(j){var e=j&&+j.rate;return e>50&&e<500&&j.date?{e:e,d:j.date,via:'frankfurter'}:null})
  ]).then(function(a){return a.filter(function(x){return x&&x.d>=addisDay(1)})[0]||null});
}
function tryMarket(){
  return Promise.all(marketUrls().map(function(u){return fetch(u).then(function(r){return r.json()}).then(function(d){var e=d&&d.usd&&+d.usd.etb;return e>50&&e<500&&d.date?{e:e,d:d.date}:null}).catch(function(){return null})})).then(function(a){
    var r=estimate(a.filter(Boolean));
    if(r&&r.newestDate>=addisDay(1)){useRate(r.newest,'market',r.newestDate+'T12:00:00Z','',1);return}   /* newest copy, dated today or yesterday */
    return moreMarket().then(function(m){
      if(m){useRate(m.e,'market',m.d+'T12:00:00Z',m.via,1);return}
      if(!r)throw 0;
      useRate(r.rate,'market',r.days>1?new Date().toISOString():r.latestDate+'T12:00:00Z','',r.days)});   /* second fallback: estimate from the last 7 days */
  });
}
/* 1) the site's own /api/rate: exchange.et first, then the bank, then the free market feeds (the order is in api/rate.js). 2) if the server cannot answer: the bank's own public API, asked from this browser. 3) the market feeds, asked from this browser. 4) the last rate this device saw. 5) nothing: dollars only */
function cbeDirect(){
  var days=[addisDay(0),addisDay(1),addisDay(2)];            /* weekends and holidays have no board, so look back a couple of days */
  function one(i){
    var c=window.AbortController?new AbortController():null,t=c&&setTimeout(function(){c.abort()},4000);
    return fetch('https://combanketh.et/cbeapi/daily-exchange-rates/?_limit=1&Date='+days[i],c?{signal:c.signal}:{}).then(function(r){return r.json()}).then(function(j){
      clearTimeout(t);
      var rows=(j&&(j.exchangeRate||j.ExchangeRate))||(j&&j[0]&&(j[0].ExchangeRate||j[0].exchangeRate))||[],u=null;
      rows.forEach(function(x){if(x&&x.currency&&/^USD$/i.test(x.currency.CurrencyCode||''))u=x});
      var r2=u&&(+u.transactionalSelling||+u.cashSelling);
      if(r2>50&&r2<500)return{r:r2,d:days[i]};
      return i<2?one(i+1):Promise.reject(0)});
  }
  return one(0);
}
restoreRate();CUR=PREF==='ETB'&&haveRate()?'ETB':'USD';S.cur=CUR;skin();
fetch(CFG.rateUrl).then(function(r){return r.json()}).then(function(d){
  if(d&&d.rate>50&&d.rate<500)useRate(+d.rate,d.kind==='market'?'market':'bank',d.kind==='market'&&d.asOf?d.asOf+'T12:00:00Z':d.checkedAt,d.via,d.days,0,d.label);else throw 0})
  .catch(function(){return cbeDirect().then(function(a){useRate(a.r,'bank',a.d+'T12:00:00Z','',0)})})   /* the server could not answer: ask the bank from this browser */
  .catch(function(){return tryMarket()})
  .then(applyFx,applyFx);
var gen=0;   /* goes up when the chat is cleared, so a reply that arrives late is dropped */
function openChat(){bot.hidden=false;if(!started){started=1;say('Hi, I am the Nigat helper. Ask me anything about plans, prices or how it works, or pick an option below. I am automated, so for anything important Muse answers personally.');home()}log.scrollTop=log.scrollHeight}
function hideChat(){bot.hidden=true;try{fitKb()}catch(e){}fab.focus()}
function clearChat(){gen++;log.innerHTML='';ops.innerHTML='';ops.classList.remove('qopen');hist=[];busy=0;lastAt=0;pick={};started=0;adv={on:0,known:{},msgs:[],asked:0,busy:0,last:null};bot.classList.remove('big');var bg=$('.bot-big',bot);bg.setAttribute('aria-pressed','false');bg.setAttribute('aria-label','Make the chat bigger');$('#bot-q').value=''}
fab.onclick=openChat;
/* the "Can't tell which level?" box opens the helper and starts the plan finder; the result can then be sent to Muse (Telegram and email), and if the AI is down the normal contact route takes over */
document.addEventListener('click',function(e){var l=e.target.closest&&e.target.closest('[data-ask-helper]');if(!l)return;e.preventDefault();openChat();if(!adv.on||!adv.last)advStart()});
$('.bot-min',bot).onclick=hideChat;   /* back to just the logo, the conversation stays */
$('.bot-x',bot).onclick=function(){clearChat();hideChat()};   /* back to just the logo, the conversation is cleared */

/* "Need help?" toggle, docked panel on wide screens, and a New chat button */
(function(){
var b=document.querySelector('.bot'),f=document.querySelector('.bot-fab');if(!b||!f)return;
var desk=matchMedia('(min-width:801px)'),log=b.querySelector('.bot-log');
var n=document.createElement('button');n.type='button';n.className='bot-new';n.textContent='New chat';
b.querySelector('.bot-btns').prepend(n);
n.onclick=function(){b.querySelector('.bot-x').click();openChat()};
var open1=f.onclick;f.onclick=function(e){if(desk.matches&&!b.hidden){hideChat();return}open1.call(this,e)};
function qlabel(){var s=b.querySelector('.bot-qh span');if(!s)return;var o=b.querySelector('.bot-o'),op=o&&o.classList.contains('qopen');s.textContent=b.classList.contains('fresh')?(op?"Can't find yours? Just type it below":'More questions'):'Quick questions'}
b.addEventListener('click',function(e){if(e.target.closest('.bot-qh'))setTimeout(qlabel,0)});
/* phone: the page behind the chat stays still while the chat scrolls */
var lockY=0,locked=false;
function lock(on){var small=matchMedia('(max-width:800px)').matches;if(on&&small&&!locked){lockY=window.scrollY;document.documentElement.style.scrollBehavior='auto';document.body.style.top=-lockY+'px';document.body.classList.add('chat-lock');locked=true}else if((!on||!small)&&locked){document.body.classList.remove('chat-lock');document.body.style.top='';window.scrollTo(0,lockY);document.documentElement.style.scrollBehavior='';locked=false}}
function sync(){var on=!b.hidden;lock(on);f.setAttribute('aria-expanded',on?'true':'false');document.body.classList.toggle('docked',on&&matchMedia('(min-width:1100px)').matches);
b.classList.toggle('fresh',!log.querySelector('.me'));qlabel();setTimeout(placeHelp,30)}
new MutationObserver(sync).observe(b,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(sync).observe(log,{childList:true});
addEventListener('resize',sync);sync();
})();
/* keep the chat above the on-screen keyboard (iPhone, Telegram Mini App): follow the visual viewport so the text box is never half hidden */
var vv=window.visualViewport;
function fitKb(){
  var kb=vv&&window.innerWidth<=800?Math.round(window.innerHeight-vv.height-vv.offsetTop):0;   /* phones only */
  if(bot.hidden||kb<80){bot.style.removeProperty('--kb');bot.style.removeProperty('--vvh');bot.classList.remove('kb');return}
  bot.style.setProperty('--kb',kb+'px');bot.style.setProperty('--vvh',Math.round(vv.height)+'px');bot.classList.add('kb');log.scrollTop=log.scrollHeight;
}
if(vv){vv.addEventListener('resize',fitKb);vv.addEventListener('scroll',fitKb)}
function foldQ(){var l=$('.bot-ql',ops),h=$('.bot-qh',ops);if(l&&!l.hidden){l.hidden=true;h.setAttribute('aria-expanded','false');ops.classList.remove('qopen')}}
$('#bot-q').addEventListener('focus',function(){foldQ();setTimeout(fitKb,250);setTimeout(fitKb,700)});
$('#bot-q').addEventListener('blur',function(){setTimeout(fitKb,250)});
$('.bot-big',bot).onclick=function(){var b=bot.classList.toggle('big');this.setAttribute('aria-pressed',b);this.setAttribute('aria-label',b?'Make the chat smaller':'Make the chat bigger');log.scrollTop=log.scrollHeight};
var hist=[],busy=0,lastAt=0;
function localAnswer(t){t=t.toLowerCase();if(/long|week|month|when|how soon/.test(t))return CFG.time;if(/pay|deposit|birr|bank|telebirr|chapa|invoice/.test(t))return CFG.pay;if(/price|cost|how much|discount|offer|cheap/.test(t))return 'Every plan shows its starting price, and the prices shown already include the launch discount. Customise lets you add things and watch the total change. The final price is a fixed quote after a short chat.';return ''}
function chat(t,q){
  var n=Date.now();if(busy||n-lastAt<1200)return;lastAt=n;var g=gen;
  if(!q)say(t,1);ops.innerHTML='';hist.push({role:'user',text:t});hist=hist.slice(-8);busy=1;
  var dots=document.createElement('p');dots.className='bt dots';dots.textContent='Thinking…';log.appendChild(dots);log.scrollTop=log.scrollHeight;
  var fail=function(){if(g!==gen)return;dots.remove();busy=0;var l=localAnswer(t);say(l||'I cannot answer that one right now.');if(l)home();else talk()};
  fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages:hist})}).then(function(r){return r.json()}).then(function(d){
    if(g!==gen)return;if(d&&d.reply){dots.remove();busy=0;say(d.reply);hist.push({role:'bot',text:d.reply});hist=hist.slice(-8);home()}else fail()}).catch(fail);
}
/* Smart plan advisor: Gemini picks each next question from what the visitor has already said (api/advise.js) and never asks for something it was told.
   It does not set prices: the total below comes from your price list. If it is unavailable, the fixed quick questions (kind, budget) take over. */
var BUILD=/web ?site|\bsite\b|\bstore\b|\bshop\b|\bapp\b|\bbot\b|landing|booking|platform|portal|e-?commerce|\bhotel\b|\bsystem\b|ድር ?ጣቢያ|ዌብሳይት|ሱቅ|ቦት|መተግበሪያ/i,
    WANT=/\b(i|we)\b.{0,24}\b(want|need|would like|wish|plan|looking)\b|\b(build|make|create|design|develop)\s+(me|us|a|an|my|our)\b|እፈልጋለሁ|እፈልጋለን|ላሰራ|ማሰራት/i,
    QWORD=/^\s*(how|what|why|when|where|who|do|does|can|could|is|are|will|should)\b/i;
function wantsBuild(t){return !QWORD.test(t)&&BUILD.test(t)&&WANT.test(t)}
function advSay(t){say(t);adv.msgs.push({role:'bot',text:t});adv.msgs=adv.msgs.slice(-12)}
function advOpts(){var l=(adv.last.options||[]).map(function(o){return[o,function(){advTurn(o)}]});if(adv.asked>=1)l.push(['Just recommend a plan',function(){advTurn('Please recommend the best plan now with what you know.')}]);ask(l)}
function advResume(){if(!adv.last){advStart();return}say('Back to your plan. '+adv.last.say);advOpts()}
function advStart(first){
  adv={on:1,known:{},msgs:[],asked:0,busy:0,last:null};ops.innerHTML='';
  if(first){advTurn(first);return}
  say('Tell me what you would like to build, in your own words. I will only ask what I still need.');
  ask([['A website for my business',function(){advTurn('I want a website for my business')}],['An online store',function(){advTurn('I want an online store')}],['A Telegram bot',function(){advTurn('I want a Telegram bot')}],['Something else',function(){say('Type it in the box below and I will take it from there.');ops.innerHTML=''}]]);
}
function advTurn(text){
  if(adv.busy)return;adv.busy=1;ops.innerHTML='';var g=gen;
  adv.msgs.push({role:'user',text:text});adv.msgs=adv.msgs.slice(-12);
  var dots=document.createElement('p');dots.className='bt dots';dots.textContent='Thinking…';log.appendChild(dots);log.scrollTop=log.scrollHeight;
  var done=0,ctl=window.AbortController?new AbortController():null,tm=setTimeout(function(){if(ctl)ctl.abort()},12000);
  var fb=function(){clearTimeout(tm);dots.remove();adv.busy=0;adv.on=0;adv.last=null;say('My smart questions are resting, so here are the quick ones instead.');kind()};
  var bad=function(){if(done||g!==gen)return;done=1;fb()};
  fetch('/api/advise',{method:'POST',headers:{'content-type':'application/json'},signal:ctl?ctl.signal:undefined,body:JSON.stringify({messages:adv.msgs,known:adv.known,asked:adv.asked})}).then(function(r){return r.json()}).then(function(d){
    if(done||g!==gen)return;if(!d||!d.ok)return bad();
    done=1;clearTimeout(tm);dots.remove();adv.busy=0;adv.known=d.known||adv.known;
    if(d.off){adv.msgs.pop();chat(text,1);return}
    if(d.plan!=null){needT(function(){try{advShow(d)}catch(e){fb()}},fb);return}
    adv.asked++;adv.last={say:d.say,options:d.options};advSay(d.say);advOpts();
  }).catch(bad);
}
function advShow(d){
  var t=T[d.plan];if(!t||!t.usd)throw new Error('plan');
  var pre={};(d.addons||[]).forEach(function(id){var a=CFG.addons.filter(function(z){return z.id===id})[0];if(a&&a.f.indexOf(t.k)>-1&&a.not!==t.k+t.l&&!inc(a,t))pre[id]=1});
  var sv=[S.t,S.a,S.self,S.other,S.rush],c;S.t=t.i;S.a=pre;S.self={};S.other='';S.rush=0;
  try{c=calc()}finally{S.t=sv[0];S.a=sv[1];S.self=sv[2];S.other=sv[3];S.rush=sv[4]}
  var rows=c.L.map(function(x){return '<li><span>'+esc(x[0])+'</span>'+(x[1]!=null?'<b>+'+esc(mm(x[1]))+'</b>':'')+'</li>'}).join('')+c.M.map(function(x){return '<li><span>'+esc(x[0])+'</span><b>'+esc(mm(x[1]))+' a month</b></li>'}).join('');
  if(d.say)say(d.say);if(d.why)say(d.why);
  var el=document.createElement('div');el.className='bot-card';
  el.innerHTML='<small>'+esc(t.br)+', Level '+t.l+'</small><strong>'+esc(t.n)+'</strong><span class="bc-p">'+(t.fromw?'from ':'')+esc(mm(t.now,t.plus))+(t.off?' <s>'+esc(mm(t.usd,t.plus))+'</s>':'')+'</span>'+(rows?'<em>Suggested add-ons</em><ul>'+rows+'</ul>':'')+'<div class="bc-t"><span>Estimated total</span><b>'+esc(mm(c.tot,t.plus))+'</b></div><p>'+(t.off?'Launch discount included. ':'')+'The final price is always your fixed quote.'+(d.custom?' This is bigger than our standard plans, so Muse will quote it after a short chat.':'')+'</p>';
  log.appendChild(el);log.scrollTop=log.scrollHeight;adv.on=0;adv.last=null;
  var kv=[],kn=d.known||{};['business','goal','location','size','languages','payments','budget','timeline','notes'].forEach(function(k){if(kn[k])kv.push(k+': '+kn[k])});
  var note=kv.length?('From the helper chat. '+kv.join('; ')).slice(0,300):'';
  ask([['Customise with these',function(){bot.hidden=true;open(t.i,1,pre,note)}],['Send this to Muse',function(){bot.hidden=true;open(t.i,2,pre,note)}],['Talk to Muse',talk],['Start over',function(){advStart()}]]);
  setTimeout(function(){log.scrollTop=log.scrollHeight},60);   /* the buttons take room, so scroll to the bottom again */
}
/* Telegram Mini App: Telegram opens the page with #tgWebAppData=... (or the bot's link has ?tg=1). Then Telegram's own script is loaded and the visitor's profile is used. */
if(/tgWebAppData|[?&]tg=1/.test(location.hash+location.search)){
  var tgs=document.createElement('script');tgs.src='https://telegram.org/js/telegram-web-app.js';
  tgs.onload=function(){var w=window.Telegram&&window.Telegram.WebApp;if(!w||!w.initData)return;TG=w;try{w.ready();w.expand()}catch(e){}
    var u=w.initDataUnsafe&&w.initDataUnsafe.user;if(u&&!S.name)S.name=[u.first_name,u.last_name].filter(Boolean).join(' ');if(dlg.open)render()};
  document.head.appendChild(tgs);
}
var qh=location.hash.match(/^#quote=(\d+):(\d)(?::([a-z0-9+,]+))?$/);
if(qh){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}var pq=null;if(qh[3]){pq={};qh[3].split(/[+,]/).forEach(function(k){pq[k]=1})}open(qh[1],qh[2],pq)}
var qq=!qh&&location.search.match(/[?&]q=(\d+):(\d)(?::([a-z0-9+,]+))?/);   /* the Telegram bot's Customise button: ?q=plan:step:addon+addon&n=note */
if(qq){var pq2=null,nn=location.search.match(/[?&]n=([^&]*)/),nt='';if(qq[3]){pq2={};qq[3].split(/[+,]/).forEach(function(k){pq2[k]=1})}try{nt=nn?decodeURIComponent(nn[1].replace(/\+/g,' ')).slice(0,300):''}catch(e){}try{history.replaceState(null,'',location.pathname+(/[?&]tg=1/.test(location.search)?'?tg=1':''))}catch(e){}open(qq[1],qq[2],pq2,nt)}
$('.bot-f',bot).addEventListener('submit',function(e){e.preventDefault();var i=$('#bot-q');var t=i.value.trim();if(!t)return;i.value='';
  if(adv.on&&!adv.busy&&!busy){say(t,1);advTurn(t);return}
  if(!adv.busy&&!busy&&wantsBuild(t)){say(t,1);advStart(t);return}
  chat(t)});
})();

/* phone: the helper can be dragged up or down, swiped into the right edge, and steps aside while scrolling down */
(function(){
var f=document.querySelector('.bot-fab');if(!f)return;
var mq=matchMedia('(max-width:800px)'),sx,sy,sb,down=false,moved=false,last=scrollY,t;
function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
function put(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function place(b){f.style.bottom=Math.max(12,Math.min(b,innerHeight-150))+'px'}
function apply(){if(!mq.matches){f.style.bottom='';f.classList.remove('tuck','away');return}
if(get('fab-tuck')==='1')f.classList.add('tuck');var b=+get('fab-y');if(b)place(b)}
apply();mq.addEventListener&&mq.addEventListener('change',apply);
f.addEventListener('pointerdown',function(e){if(!mq.matches)return;e.preventDefault();down=true;moved=false;sx=e.clientX;sy=e.clientY;sb=parseFloat(getComputedStyle(f).bottom)||16;f.setPointerCapture&&f.setPointerCapture(e.pointerId)});
f.addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)>12||Math.abs(dy)>12)moved=true;if(moved&&Math.abs(dy)>Math.abs(dx))place(sb-dy)});
f.addEventListener('pointerup',function(e){if(!down)return;down=false;var dx=e.clientX-sx,dy=e.clientY-sy;
if(Math.abs(dx)>24&&Math.abs(dx)>Math.abs(dy)){f.classList.toggle('tuck',dx>0);f.classList.remove('away');put('fab-tuck',dx>0?'1':'0')}
else if(moved)put('fab-y',parseFloat(f.style.bottom)||'')});
f.addEventListener('pointercancel',function(){down=false});
/* a drag is not a tap, and the first tap on a tucked button only brings it out */
f.addEventListener('click',function(e){if(!mq.matches)return;var hidden=f.classList.contains('tuck')||f.classList.contains('away');
if(moved||hidden){e.stopImmediatePropagation();e.preventDefault();if(!moved){f.classList.remove('tuck','away');put('fab-tuck','0')}moved=false}},true);
addEventListener('scroll',function(){if(!mq.matches)return;var y=scrollY;if(y>last+6)f.classList.add('away');else if(y<last-6)f.classList.remove('away');last=y;clearTimeout(t);t=setTimeout(function(){f.classList.remove('away')},900)},{passive:true});
})();
document.addEventListener('dragstart',function(e){if(e.target.closest&&e.target.closest('.bot-fab'))e.preventDefault()});


/* phone menu: a tap on the blurred page closes it */
document.addEventListener('click',function(e){var n=document.querySelector('nav.open');if(n&&!n.contains(e.target)){e.preventDefault();e.stopPropagation();var m=n.querySelector('.menu-btn');if(m)m.click()}},true);

/* phones: arrows and a counter for the project and price cards */
(function(){
function swipe(t,what,bar){
if(!t)return;t.classList.add('wk-track');
var n=t.children.length,w=document.createElement('div'),d=document.createElement('div');w.className='wk-wrap'+(bar?' wk-bar':'');d.className='wk-ctl';
d.innerHTML='<button type="button" aria-label="Previous '+what+'">«</button><span></span><button type="button" aria-label="Next '+what+'">»</button>';
t.before(w);if(bar){w.appendChild(d);w.appendChild(t)}else{w.appendChild(t);w.appendChild(d)}
var b=d.querySelectorAll('button'),s=d.querySelector('span');
function step(){return (t.children[0].offsetWidth||0)+12}
function now(){return t.scrollLeft+t.clientWidth>=t.scrollWidth-4?n-1:Math.round(t.scrollLeft/step())}
function sync(){var i=Math.max(0,now());s.textContent=(i+1)+' / '+n;b[0].disabled=i===0;b[1].disabled=i===n-1}
b[0].onclick=function(){t.scrollTo({left:(now()-1)*step(),behavior:'smooth'})};b[1].onclick=function(){t.scrollTo({left:(now()+1)*step(),behavior:'smooth'})};
t.addEventListener('scroll',sync,{passive:true});addEventListener('resize',sync);var dt=t.closest('details');if(dt)dt.addEventListener('toggle',function(){setTimeout(sync,50)});sync();
}
document.querySelectorAll('.branch > .tiers').forEach(function(t){swipe(t,'level',1)});
var c=document.querySelector('#work .card');if(c){swipe(c.parentNode,'project',1);c.parentNode.parentNode.classList.add('wk-proj');var pt=document.querySelector('#pricing .tiers');if(pt&&pt.querySelector(':scope > .tier'))swipe(pt,'price',1)}
/* phones show the first sentence, with the rest one tap away */
document.querySelectorAll('#work .card-body p:not(.lvl-badge)').forEach(function(p){
var m=p.textContent.match(/^(.+?\.)\s+(.+)$/);if(!m)return;
p.textContent=m[1]+' ';var r=document.createElement('span'),k=document.createElement('button');r.className='more-t';r.textContent=m[2]+' ';
k.type='button';k.className='more-b';k.textContent='More';k.setAttribute('aria-expanded','false');
k.onclick=function(){var o=p.classList.toggle('open');k.textContent=o?'Less':'More';k.setAttribute('aria-expanded',o)};
p.append(r,k)});
})();
