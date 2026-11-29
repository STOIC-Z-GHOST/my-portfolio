/* Nigat quote builder + helper bot. Reads your pricing tiers from index.html (change prices there).
   Add-on prices, deposit, rush fee, hidden platforms and bot answers live in CFG below. */
(function(){
var CFG={
  rate:164,               /* fallback birr per dollar, used only when the live CBE rate cannot be read */
  margin:0,               /* percent added to the market rate for bank and exchange-office charges. 0 = show the market rate as it is */
  rateDate:'28 Nov 2026', /* when you last checked the fallback rate above. Change it whenever you change the rate */
  marketUrls:['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json','https://latest.currency-api.pages.dev/v1/currencies/usd.json'],
  deposit:.5, rush:.15,   /* discounts come from the plan cards in index.html (the crossed-out price vs the price shown) */
  rateUrl:'/api/rate',
  hide:['wa'],            /* platforms to hide for now. Remove 'wa' when you have a WhatsApp number */
  addons:[
    {g:'Pages',id:'page',n:'Extra pages',d:'Beyond what your plan includes. You send the text and photos',p:40,max:12,u:'page'},
    {id:'photo',n:'Photo and image editing',d:'Tidy and crop what you send',p:50},
    {id:'logo',n:'Logo and colours refresh',d:'A tidy mark and palette',p:70},
    {id:'lang',n:'Amharic + English switch',d:'Visitors pick their language',p:90},
    {id:'blog',n:'Blog or news',d:'Share updates, help people find you',p:80},
    {g:'Features',id:'edit',n:'Edit it yourself',d:'A simple admin for text, photos and prices',p:120},
    {id:'book',n:'Booking or enquiry form',d:'Requests go straight to your Telegram',p:80},
    {id:'tgchat',n:'Telegram chat button',d:'Visitors message you in one tap',p:20},
    {id:'maps',n:'Map and directions',d:'Help local customers find you',p:20},
    {id:'gall',n:'Gallery or portfolio',d:'Show off your best work',p:60},
    {id:'rev',n:'Reviews section',d:'Show what customers say',p:40},
    {id:'news',n:'Newsletter sign-up',d:'Grow a list of customers',p:60},
    {id:'stats',n:'Visitor analytics',d:'See where visitors come from',p:40},
    {id:'acc',n:'Customer accounts',d:'Logins and members-only areas',p:200},
    {g:'Shop',shop:1,id:'chapa',n:'Chapa online payments',d:'Customers pay on the site',p:150},
    {shop:1,id:'prod',n:'Products added for you',d:'Per batch of 25. Or add your own in the admin, as many as you like',p:60,max:20,u:'batch',self:'I will add products myself in the admin',selfNote:'Products: you add them yourself in the admin, as many as you like'},
    {shop:1,id:'srch',n:'Product search and filters',d:'Help shoppers find things fast',p:90},
    {shop:1,id:'disc',n:'Discount codes and gift cards',d:'Run offers and sales',p:70},
    {shop:1,id:'ship',n:'Delivery rules by area',d:'Rates by zone or order value',p:90},
    {shop:1,id:'disp',n:'Delivery team panel',d:'Dispatchers get their own login. You add or remove as many as you need in the admin',p:150},
    {shop:1,id:'wish',n:'Wishlist and order emails',d:'Saved items and automatic order emails',p:60},
    {shop:1,id:'alert',n:'Order alerts',d:'Your team is pinged on every order',p:60},
    {g:'Setup and care',id:'seo',n:'Local Google setup',d:'Google Business Profile and local basics',p:60},
    {id:'dom',n:'Domain, hosting and email setup',d:'Set up in your name',p:50},
    {id:'care',n:'Monthly care',d:'Updates, backups and small changes',p:25,m:1}
  ],
  tz:[[-720,'Baker Island'],[-660,'Samoa'],[-600,'Hawaii'],[-540,'Alaska'],[-480,'US Pacific'],[-420,'US Mountain'],[-360,'US Central, Mexico City'],[-300,'US Eastern, Bogota'],[-240,'Atlantic, Caracas'],[-210,'Newfoundland'],[-180,'Brazil, Argentina'],[-120,'Mid-Atlantic'],[-60,'Azores'],[0,'London, Accra, Dakar'],[60,'Central Europe, Lagos'],[120,'Cairo, Johannesburg, Athens'],[180,'Addis Ababa, Nairobi, Riyadh, Moscow'],[210,'Tehran'],[240,'Dubai, Baku'],[270,'Kabul'],[300,'Pakistan, Tashkent'],[330,'India, Sri Lanka'],[345,'Nepal'],[360,'Bangladesh, Almaty'],[390,'Myanmar'],[420,'Bangkok, Jakarta'],[480,'Beijing, Singapore, Perth'],[540,'Tokyo, Seoul'],[570,'Adelaide'],[600,'Sydney, Brisbane'],[660,'Solomon Islands'],[720,'Auckland, Fiji'],[780,'Tonga'],[840,'Kiribati']],
  home:180,               /* your own offset (UTC+3), used to show the call time in Addis time */
  time:'Some projects take a few weeks, others can take months. The exact date goes in your fixed quote.',
  pay:'You get a fixed quote first. A deposit starts the work and the rest is due when it goes live. Pay in birr or dollars.'
};
var $=function(s,r){return (r||document).querySelector(s)},esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var T=[],MN=['January','February','March','April','May','June','July','August','September','October','November','December'],now=new Date();
var S={cur:'USD',t:0,a:{},self:{},rush:0,other:'',step:1,name:'',note:'',mode:'est',date:'',tm:[0,0,0],tset:0,tz:'',cy:now.getFullYear(),cm:now.getMonth()};
var bo=-now.getTimezoneOffset();CFG.tz.forEach(function(z){if(z[0]===bo)S.tz=String(bo)});

function tzl(m){var a=Math.abs(m);return 'UTC'+(m<0?'−':'+')+Math.floor(a/60)+(a%60?':'+('0'+a%60).slice(-2):'')}
function p2(n){return ('0'+n).slice(-2)}

document.querySelectorAll('.branch').forEach(function(b){
  var br=$('summary h3',b).textContent;
  b.querySelectorAll('.tier').forEach(function(el){
    var pr=$('.pr',el).cloneNode(true);pr.querySelectorAll('s,small').forEach(function(x){x.remove()});
    var tx=pr.textContent,m=tx.match(/\$([\d,]+)/);
    var sp=$('.pr s',el),ls=sp&&sp.textContent.match(/\$([\d,]+)/),lp=ls?+ls[1].replace(/,/g,''):(m?+m[1].replace(/,/g,''):0),nw=m?+m[1].replace(/,/g,''):0;
    var o={br:br,lv:$('.lvl',el).textContent,n:$('h4',el).textContent,usd:lp,now:nw,off:ls&&lp?Math.round((1-nw/lp)*100)/100:0,sm:$('.pr small',el),from:/\+|from/i.test(tx),i:T.length};
    T.push(o);
    var d=document.createElement('div');d.className='tier-act';
    d.innerHTML='<button type="button" class="qb-b main" data-go="'+o.i+':2">Choose</button>'+(o.usd?'<button type="button" class="qb-b" data-go="'+o.i+':1">Customise</button>':'');
    el.appendChild(d);
  });
});
var off=$('.offer');
if(off){var bb=document.createElement('p');bb.className='qb-or reveal';bb.innerHTML='Want to see the price move as you pick? <button type="button" class="qb-link" data-go="3:1">Build your own quote</button>';off.after(bb)}
if(CFG.hide.indexOf('wa')>-1)document.querySelectorAll('.contact-row a[href*="wa.me"]').forEach(function(a){a.hidden=true});

var FX={rate:CFG.rate,live:0,at:'',via:'',kind:''};
function etbR(u){var e=u*FX.rate,s=e>=50000?500:100;return (Math.round(e/s)*s).toLocaleString()}
function money(u){return S.cur==='USD'?'$'+Math.round(u).toLocaleString():etbR(u)+' ETB'}
function fxAt(){try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(FX.at))+' Addis time'}catch(e){return FX.at}}
function fxDay(){try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',day:'numeric',month:'short',year:'numeric'}).format(new Date(FX.at))}catch(e){return FX.at}}
function fxText(){
  if(FX.live&&FX.kind==='market')return '1 USD = '+FX.rate.toLocaleString(undefined,{maximumFractionDigits:2})+' ETB, the market rate'+(CFG.margin?' plus '+CFG.margin+'% for bank charges':'')+' on '+fxDay()+'. Banks and exchange offices may charge a little more.';
  if(FX.live)return '1 USD = '+FX.rate.toLocaleString(undefined,{maximumFractionDigits:2})+' ETB, the Commercial Bank of Ethiopia selling rate, checked '+fxAt()+'.';
  return 'about '+Math.round(FX.rate)+' birr per dollar (approximate, set by Nahom on '+CFG.rateDate+').';
}
function applyFx(){
  T.forEach(function(t){if(t.sm&&t.usd)t.sm.textContent=etbR(t.now)+' ETB'+(t.from?'+':'')});
  document.querySelectorAll('[data-etb]').forEach(function(e){e.textContent=etbR(+e.dataset.etb)});
  var f=$('#fx');if(f)f.textContent=FX.live?'Birr prices use '+fxText():'ETB prices are '+fxText();
  if(f&&FX.live&&FX.via==='allratestoday'){var al=document.createElement('a');al.href='https://allratestoday.com/';al.target='_blank';al.rel='noopener noreferrer';al.textContent=' Rates via AllRatesToday.';f.appendChild(al)}
  if(dlg&&dlg.open)paint();
}
function calc(){
  var t=T[S.t],L=[],M=[],sub=t.usd;
  CFG.addons.forEach(function(a){var q=S.a[a.id]||0;
    if(S.self[a.id]){L.push([a.selfNote||a.n+': you add them yourself',null]);return}
    if(!q)return;var c=q*a.p;
    if(a.m){M.push([a.n,c]);return}
    sub+=c;L.push([a.n+(a.u?' ×'+q:''),c])});
  if(S.other.trim())L.push(['Other: '+S.other.trim(),null]);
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
function link(re){var a=[].filter.call(document.querySelectorAll('.contact-row a'),function(x){return re.test(x.href)})[0];return a&&a.href}
function summary(){
  var fxl=FX.live?'Rate used: '+fxText()+'\n':'';
  var c=calc(),s='Hi Nahom, I built an estimate on your site.\nName: '+S.name.trim()+'\nPlan: '+c.t.br+', '+c.t.lv+' '+c.t.n+(c.t.usd?' (list price $'+c.t.usd+')':' (custom quote)')+'\n';
  c.L.forEach(function(l){s+='+ '+l[0]+(l[1]!==null?': $'+l[1]:' (to be quoted)')+'\n'});
  if(c.dc)s+='Launch offer: -$'+Math.round(c.dc)+' ('+Math.round(c.t.off*100)+'% off)\n';
  if(c.r)s+='+ Faster delivery: $'+Math.round(c.r)+'\n';
  if(c.t.usd)s+='Estimated total: $'+Math.round(c.tot)+' (about '+etbR(c.tot)+' ETB)\n';
  c.M.forEach(function(l){s+='Monthly: '+l[0]+' $'+l[1]+'/month\n'});
  if(S.mode==='call'){var u=utc();s+='I would like a call: '+fmtAt(u,+S.tz)+' ('+tzl(+S.tz)+'), which is '+fmtAt(u,CFG.home)+' in Addis Ababa.\n'}
  if(S.note.trim())s+='Note: '+S.note.trim()+'\n';
  return s+(c.t.usd?fxl:'');
}

var dlg=document.createElement('dialog');dlg.id='qb';dlg.setAttribute('aria-label','Build your quote');
dlg.innerHTML='<button class="qb-x" type="button" aria-label="Close">×</button><div class="qb-main"><ol class="qb-steps"><li data-s="1">1 Build</li><li data-s="2">2 Your details</li><li data-s="3">3 Send</li></ol><div class="qb-body"></div></div><aside class="qb-rec" aria-live="polite"></aside>';
document.body.appendChild(dlg);
var body=$('.qb-body',dlg),rec=$('.qb-rec',dlg);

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
      var shopOk=!/Landing|Business/.test(t.br);
      CFG.addons.forEach(function(a){
        if(a.shop&&!shopOk)return;
        if(a.g)h+=(h.indexOf('qb-row')>-1?'</div>':'')+'<h4 class="qb-g">'+a.g+'</h4><div class="qb-add">';
        h+='<div class="qb-row" data-a="'+a.id+'"><div><b>'+a.n+'</b><small>'+a.d+'</small></div><span class="pp">+$'+a.p+(a.u?' / '+a.u:a.m?' / month':'')+'</span>'+
        (a.max?'<span class="st"><button type="button" data-d="-1" aria-label="Less">−</button><output>0</output><button type="button" data-d="1" aria-label="More">+</button></span>':'<button type="button" class="tg" aria-pressed="false">Add</button>')+
        (a.self?'<button type="button" class="self" data-self="1" aria-pressed="false">'+a.self+'</button>':'')+'</div>'});
      h+='</div><label class="qb-l qb-o">Something not listed? Tell me<input id="qb-other" maxlength="120" value="'+esc(S.other)+'" placeholder="e.g. an online menu with photos"></label>'+
        '<label class="qb-chk"><input type="checkbox" id="qb-rush"'+(S.rush?' checked':'')+'> Faster delivery (+'+Math.round(CFG.rush*100)+'%)</label>'}
    h+='<div class="qb-nav"><span></span><button type="button" class="qb-b main" data-step="2">Next: your details</button></div>';
  }else if(S.step===2){
    h='<h3>Your details</h3><label class="qb-l">Your name <i>(required)</i><input id="qb-n" autocomplete="name" value="'+esc(S.name)+'"></label>'+
      '<div class="qb-ch"><button type="button" class="qb-card'+(S.mode==='est'?' on':'')+'" data-mode="est"><b>Just send my estimate</b><small>Nahom replies in chat</small></button><button type="button" class="qb-card'+(S.mode==='call'?' on':'')+'" data-mode="call"><b>Book a call</b><small>Pick a date and time</small></button></div>';
    if(S.mode==='call')h+='<div class="qb-call"><label class="qb-l">Your time zone <i>(required)</i>'+tzHTML()+'</label><div class="cal" id="qb-cal">'+calHTML()+'</div><div class="qb-l">Time <i>(required, 24-hour clock)</i><div id="qb-tm">'+timeHTML()+'</div></div></div>';
    h+='<label class="qb-l">Anything else? <i>(optional)</i><textarea id="qb-note" rows="2" maxlength="300">'+esc(S.note)+'</textarea></label><p class="qb-note" id="qb-hint"></p>'+
      '<div class="qb-nav"><button type="button" class="qb-b" data-step="1">Back</button><button type="button" class="qb-b main" id="qb-go" data-step="3">Send my estimate</button></div>';
  }else{
    var pl=[['tg','Telegram','Fastest. Your estimate is copied, just paste it',/t\.me/],['ms','Messenger','Your estimate is copied, just paste it',/m\.me/],['em','Email','Opens your email app with it filled in',/^mailto:/],['wa','WhatsApp','Opens WhatsApp with it filled in',/wa\.me/]];
    h='<h3>Where should we send it?</h3><p class="qb-note">Pick the one you use most. Nahom replies there.</p><div class="qb-ch">';
    pl.forEach(function(p){if(CFG.hide.indexOf(p[0])>-1||!link(p[3]))return;h+='<button type="button" class="qb-card" data-pl="'+p[0]+'"><b>'+p[1]+'</b><small>'+p[2]+'</small></button>'});
    h+='</div><p class="qb-note" id="qb-m"></p><div class="qb-nav"><button type="button" class="qb-b" data-step="2">Back</button><span></span></div>';
  }
  body.innerHTML=h;paint();ok();
}
function ok(){var b=$('#qb-go'),m=missing(),hn=$('#qb-hint');if(!b)return;b.disabled=!!m.length;if(hn)hn.textContent=m.length?'Still needed: '+m.join(', ')+'.':''}
function paint(){
  var c=calc();
  CFG.addons.forEach(function(a){var r=$('[data-a="'+a.id+'"]',body);if(!r)return;var q=S.a[a.id]||0,sf=S.self[a.id];
    var o=$('output',r);if(o)o.textContent=q;var b=$('.tg',r);if(b){b.setAttribute('aria-pressed',!!q);b.textContent=q?'Added':'Add'}
    var sb=$('.self',r);if(sb)sb.setAttribute('aria-pressed',!!sf);
    r.querySelectorAll('.st button').forEach(function(x){x.disabled=!!sf});r.classList.toggle('on',!!(q||sf))});
  var h='<div class="rc-h"><b>Your estimate</b><span class="cur"><button type="button" data-cur="USD" class="'+(S.cur==='USD'?'on':'')+'">USD</button><button type="button" data-cur="ETB" class="'+(S.cur==='ETB'?'on':'')+'">ETB</button></span></div>';
  h+='<div class="rc-l"><span>'+esc(c.t.lv+' '+c.t.n)+'</span><span>'+(c.t.usd?money(c.t.usd):'Custom')+'</span></div>';
  c.L.forEach(function(l){h+='<div class="rc-l"><span>'+esc(l[0])+'</span><span>'+(l[1]===null?'':money(l[1]))+'</span></div>'});
  if(c.dc)h+='<div class="rc-l rc-d"><span>Launch offer, '+Math.round(c.t.off*100)+'% off</span><span>−'+money(c.dc)+'</span></div>';
  if(c.r)h+='<div class="rc-l"><span>Faster delivery</span><span>'+money(c.r)+'</span></div>';
  if(c.t.usd){h+='<div class="rc-t"><span>Total'+(c.t.from?' (from)':'')+'</span><b>'+money(c.tot)+'</b></div><div class="rc-l"><span>Deposit to start</span><span>'+money(c.dep)+'</span></div>';
    c.M.forEach(function(l){h+='<div class="rc-l"><span>'+esc(l[0])+'</span><span>'+money(l[1])+' / month</span></div>'})}
  else h+='<div class="rc-t"><span>Total</span><b>Quoted</b></div>';
  if(S.mode==='call'&&S.step>1&&S.date&&S.tset&&S.tz!=='')h+='<div class="rc-l rc-c"><span>Call</span><span>'+fmtAt(utc(),CFG.home).slice(0,-3)+' Addis time</span></div>';
  rec.innerHTML=h+'<p class="rc-f">An estimate only. Your fixed quote follows a short chat.'+(S.cur==='ETB'?' Birr shown at '+esc(fxText()):'')+'</p>';
}
function open(i,s){S.t=+i;S.step=+s;S.a={};S.self={};S.rush=0;S.other='';if(!dlg.open)dlg.showModal();render()}
function send(p){
  var m=summary(),u,note='',sm=$('#qb-m');
  if(p==='em'){u=link(/^mailto:/);if(u)u=u.split('?')[0]+'?subject='+encodeURIComponent('Website estimate from '+S.name.trim())+'&body='+encodeURIComponent(m)}
  else if(p==='wa'){u=link(/wa\.me/);if(u)u=u.split('?')[0]+'?text='+encodeURIComponent(m)}
  else{u=link(p==='ms'?/m\.me/:/t\.me/);try{navigator.clipboard.writeText(m);note='Estimate copied. Paste it into the chat.'}catch(e){}}
  if(u){sm.textContent=note||'Opening…';window.open(u,'_blank','noopener')}else sm.textContent='That contact link is not set up yet.';
}
dlg.addEventListener('click',function(e){
  var x=e.target,b=x.closest('button');
  if(x===dlg||(b&&b.classList.contains('qb-x'))){dlg.close();return}
  if(!b||b.disabled)return;
  var d=b.dataset;
  if(d.step){if(d.step==='3'&&missing().length)return;S.step=+d.step;render();return}
  if(d.cur){S.cur=d.cur;paint();return}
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
dlg.addEventListener('change',function(e){var i=e.target.id;
  if(i==='qb-t'){S.t=+e.target.value;S.a={};S.self={};render()}
  if(i==='qb-rush'){S.rush=e.target.checked?1:0;paint()}
  if(i==='qb-tz'){S.tz=e.target.value;ok();paint()}
});
dlg.addEventListener('input',function(e){var i=e.target.id;
  if(i==='qb-n'){S.name=e.target.value;ok()}
  if(i==='qb-note')S.note=e.target.value;
  if(i==='qb-other'){S.other=e.target.value;paint()}
});
document.addEventListener('click',function(e){var b=e.target.closest('[data-go]');if(b){var p=b.dataset.go.split(':');open(p[0],p[1])}});

/* helper bot */
var fab=document.createElement('button');fab.className='bot-fab';fab.type='button';fab.setAttribute('aria-label','Open the Nigat helper');fab.innerHTML='<img src="work/assets/nigat-mark.svg" alt="" width="26" height="25"><span>Need help?</span>';
var bot=document.createElement('div');bot.className='bot';bot.hidden=true;bot.setAttribute('role','dialog');bot.setAttribute('aria-label','Nigat helper');
bot.innerHTML='<div class="bot-h"><b>Nigat helper</b><button type="button" class="bot-x" aria-label="Close">×</button></div><div class="bot-log" aria-live="polite"></div><div class="bot-o"></div>';
document.body.appendChild(fab);document.body.appendChild(bot);
var log=$('.bot-log',bot),ops=$('.bot-o',bot),started=0,pick={};
function say(t,me){var p=document.createElement('p');p.className=me?'me':'bt';p.textContent=t;log.appendChild(p);log.scrollTop=log.scrollHeight}
function ask(list){ops.innerHTML='';list.forEach(function(o){var b=document.createElement('button');b.type='button';b.textContent=o[0];b.onclick=function(){say(o[0],1);o[1]()};ops.appendChild(b)})}
function home(){ask([['Find my plan',kind],['How does pricing work?',function(){say('Every plan has a starting price, and the prices shown already include the launch discount. Customise lets you add pages, languages and payments and watch the total change. The final price is a fixed quote after a short chat.');home()}],['How long does it take?',function(){say(CFG.time);home()}],['How do I pay?',function(){say(CFG.pay);home()}],['Talk to Nahom',talk]])}
function talk(){say('The quickest way is Telegram. Nahom replies himself.');var o=[];[['Telegram','tg',/t\.me/],['Messenger','ms',/m\.me/],['Email','em',/^mailto:/],['WhatsApp','wa',/wa\.me/]].forEach(function(c){var u=link(c[2]);if(u&&CFG.hide.indexOf(c[1])<0)o.push([c[0],function(){window.open(u,'_blank','noopener');home()}])});o.push(['Back',home]);ask(o)}
function kind(){say('What do you need?');var br=[],o=[];T.forEach(function(t){if(br.indexOf(t.br)<0)br.push(t.br)});br.forEach(function(b){o.push([b,function(){pick.b=b;budget()}])});ask(o)}
function budget(){say('Roughly what budget do you have?');ask([['Under $600',600],['$600 to $1,500',1500],['$1,500 to $3,000',3000],['More than $3,000',1e9]].map(function(x){return[x[0],function(){rec2(x[1])}]}))}
function rec2(max){
  var l=T.filter(function(t){return t.br===pick.b&&t.usd}),best=l.filter(function(t){return t.now<=max}).pop()||l[0];
  say('Closest fit: '+best.lv+', '+best.n+(best.now>max?' (a little above your budget, but it is the smallest one)':'')+', from $'+best.now.toLocaleString()+'.');
  ask([['Choose it',function(){bot.hidden=true;open(best.i,2)}],['Customise it',function(){bot.hidden=true;open(best.i,1)}],['Start over',home]]);
}
function useRate(rate,kind,at,via){FX.rate=kind==='market'?rate*(1+(CFG.margin||0)/100):rate;FX.live=1;FX.kind=kind||'bank';FX.via=via||'';FX.at=at||new Date().toISOString()}
function tryMarket(i){
  if(i>=CFG.marketUrls.length)return Promise.reject();
  return fetch(CFG.marketUrls[i]).then(function(r){return r.json()}).then(function(d){var e=d&&d.usd&&+d.usd.etb;if(e>50&&e<500){useRate(e,'market',d.date?d.date+'T12:00:00Z':'','')}else throw 0}).catch(function(){return tryMarket(i+1)});
}
/* 1) the site's own /api/rate (bank rate, or market rate). 2) the free market data straight from the browser. 3) the fixed fallback in CFG.rate */
fetch(CFG.rateUrl).then(function(r){return r.json()}).then(function(d){if(d&&d.rate>50&&d.rate<500)useRate(+d.rate,d.kind==='market'?'market':'bank',d.checkedAt,d.via);else throw 0}).catch(function(){return tryMarket(0)}).then(applyFx,applyFx);
fab.onclick=function(){bot.hidden=!bot.hidden;if(!bot.hidden&&!started){started=1;say('Hi, I am the Nigat helper. I can point you to a plan or answer quick questions. Anything else, Nahom answers himself.');home()}};
$('.bot-x',bot).onclick=function(){bot.hidden=true};
})();
