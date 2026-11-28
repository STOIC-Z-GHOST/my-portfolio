/* Nigat quote builder + helper bot. Reads your existing pricing tiers from index.html,
   so change prices there. Add-on prices, rate, deposit and bot answers are in CFG below. */
(function(){
var CFG={
  rate:184,          /* birr per dollar, same as the note under your pricing */
  deposit:.5,        /* share paid to start */
  rush:.15,          /* extra for faster delivery */
  addons:[
    {id:'page',n:'Extra pages',d:'Beyond what your plan includes',p:40,max:12,u:'page'},
    {id:'lang',n:'Amharic + English switch',d:'Visitors pick their language',p:90},
    {id:'edit',n:'Edit it yourself',d:'A simple admin for text, photos and prices',p:120},
    {id:'book',n:'Booking or enquiry form',d:'Requests go straight to your Telegram',p:80},
    {id:'alert',n:'Order alerts',d:'Your team is pinged on every order',p:60},
    {id:'chapa',n:'Chapa online payments',d:'Customers pay on the site',p:150},
    {id:'prod',n:'Products added for you',d:'Per batch of 25',p:60,max:20,u:'batch'},
    {id:'copy',n:'Copywriting',d:'Per page, written for you',p:25,max:12,u:'page'},
    {id:'seo',n:'Local Google setup',d:'Google Business Profile and local basics',p:60},
    {id:'logo',n:'Logo and colours refresh',d:'A tidy mark and palette',p:70}
  ],
  time:'Small pages take about a week, bigger builds a few weeks. The exact date goes in your fixed quote.',
  pay:'You get a fixed quote first. A deposit starts the work and the rest is due when it goes live. Pay in birr or dollars.'
};
var $=function(s,r){return (r||document).querySelector(s)},esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var T=[],S={cur:'USD',t:0,a:{},rush:0,ch:'tg',step:1};

/* read tiers from the page */
document.querySelectorAll('.branch').forEach(function(b){
  var br=$('summary h3',b).textContent;
  b.querySelectorAll('.tier').forEach(function(el){
    var pr=$('.pr',el).cloneNode(true);pr.querySelectorAll('s,small').forEach(function(x){x.remove()});
    var tx=pr.textContent,m=tx.match(/\$([\d,]+)/);
    var o={br:br,lv:$('.lvl',el).textContent,n:$('h4',el).textContent,usd:m?+m[1].replace(/,/g,''):0,from:/\+|from/i.test(tx),i:T.length};
    T.push(o);
    var d=document.createElement('div');d.className='tier-act';
    d.innerHTML='<button type="button" class="qb-b main" data-go="'+o.i+':2">Choose</button>'+(o.usd?'<button type="button" class="qb-b" data-go="'+o.i+':1">Customise</button>':'');
    el.appendChild(d);
  });
});
var off=$('.offer');
if(off){var bb=document.createElement('p');bb.className='qb-or reveal';bb.innerHTML='Want to see the price move as you pick? <button type="button" class="qb-link" data-go="3:1">Build your own quote</button>';off.after(bb)}

function money(u){return S.cur==='USD'?'$'+Math.round(u).toLocaleString():(Math.round(u*CFG.rate/100)*100).toLocaleString()+' ETB'}
function calc(){
  var t=T[S.t],L=[],sub=t.usd;
  CFG.addons.forEach(function(a){var q=S.a[a.id]||0;if(q){var c=q*a.p;sub+=c;L.push([a.n+(a.u?' ×'+q:''),c])}});
  var r=S.rush?sub*CFG.rush:0,tot=sub+r;
  return{t:t,L:L,r:r,tot:tot,dep:tot*CFG.deposit};
}
function link(re){var a=[].filter.call(document.querySelectorAll('.contact-row a'),function(x){return re.test(x.href)})[0];return a&&a.href}
function summary(name){
  var c=calc(),s='Hi Nahom, I built an estimate on your site.\n'+(name?'Name: '+name+'\n':'')+'Plan: '+c.t.br+', '+c.t.lv+' '+c.t.n+(c.t.usd?' (from $'+c.t.usd+')':' (custom quote)')+'\n';
  c.L.forEach(function(l){s+='+ '+l[0]+': $'+l[1]+'\n'});
  if(c.r)s+='+ Faster delivery: $'+Math.round(c.r)+'\n';
  return s+(c.t.usd?'Estimated total: $'+Math.round(c.tot)+' (about '+Math.round(c.tot*CFG.rate).toLocaleString()+' ETB)\n':'')}

/* dialog */
var dlg=document.createElement('dialog');dlg.id='qb';dlg.setAttribute('aria-label','Build your quote');
dlg.innerHTML='<button class="qb-x" type="button" aria-label="Close">×</button><div class="qb-main"><ol class="qb-steps"><li data-s="1">1 Build</li><li data-s="2">2 Send</li></ol><div class="qb-body"></div></div><aside class="qb-rec" aria-live="polite"></aside>';
document.body.appendChild(dlg);
var body=$('.qb-body',dlg),rec=$('.qb-rec',dlg);

function render(){
  dlg.querySelectorAll('.qb-steps li').forEach(function(l){l.classList.toggle('on',+l.dataset.s===S.step)});
  var t=T[S.t],h='';
  if(S.step===1){
    h='<h3>Make it yours</h3><label class="qb-l">Starting plan<select id="qb-t">';
    var g='';T.forEach(function(x){if(x.br!==g){if(g)h+='</optgroup>';h+='<optgroup label="'+esc(x.br)+'">';g=x.br}h+='<option value="'+x.i+'"'+(x.i===S.t?' selected':'')+'>'+esc(x.lv+' · '+x.n)+(x.usd?' · '+(x.from?'from ':'')+'$'+x.usd:'')+'</option>'});
    h+='</optgroup></select></label>';
    if(!t.usd)h+='<p class="qb-note">This level is quoted per project. Choose it and we will talk through what you need.</p>';
    else{h+='<div class="qb-add">';CFG.addons.forEach(function(a){
      h+='<div class="qb-row" data-a="'+a.id+'"><div><b>'+a.n+'</b><small>'+a.d+'</small></div><span class="pp">+$'+a.p+(a.u?' / '+a.u:'')+'</span>'+
      (a.max?'<span class="st"><button type="button" data-d="-1" aria-label="Less">−</button><output>0</output><button type="button" data-d="1" aria-label="More">+</button></span>':'<button type="button" class="tg" aria-pressed="false">Add</button>')+'</div>'});
      h+='</div><label class="qb-chk"><input type="checkbox" id="qb-rush"> Faster delivery (+'+Math.round(CFG.rush*100)+'%)</label>'}
    h+='<div class="qb-nav"><span></span><button type="button" class="qb-b main" data-step="2">Next: send it</button></div>';
  }else{
    h='<h3>How should we talk?</h3><p class="qb-note">Your choices come with the message, so there is nothing to retype.</p><div class="qb-ch">';
    [['tg','Telegram','Chat with Nahom'],['wa','WhatsApp','Message on WhatsApp'],['em','Email','Send the details'],['call','Book a call','Pick a time that suits you']].forEach(function(c){
      h+='<button type="button" class="qb-card'+(S.ch===c[0]?' on':'')+'" data-ch="'+c[0]+'"><b>'+c[1]+'</b><small>'+c[2]+'</small></button>'});
    h+='</div><label class="qb-l">Your name<input id="qb-n" autocomplete="name"></label>'+
      '<label class="qb-l" id="qb-w"'+(S.ch==='call'?'':' hidden')+'>Best time for a call<input id="qb-tm" placeholder="e.g. weekdays after 5pm"></label>'+
      '<p class="qb-note" id="qb-m"></p><div class="qb-nav"><button type="button" class="qb-b" data-step="1">Back</button><button type="button" class="qb-b main" id="qb-send">Send my estimate</button></div>';
  }
  body.innerHTML=h;paint();
}
function paint(){
  var c=calc();
  CFG.addons.forEach(function(a){var r=$('[data-a="'+a.id+'"]',body);if(!r)return;var q=S.a[a.id]||0;
    var o=$('output',r);if(o)o.textContent=q;var b=$('.tg',r);if(b){b.setAttribute('aria-pressed',!!q);b.textContent=q?'Added':'Add'}r.classList.toggle('on',!!q)});
  var h='<div class="rc-h"><b>Your estimate</b><span class="cur"><button type="button" data-cur="USD" class="'+(S.cur==='USD'?'on':'')+'">USD</button><button type="button" data-cur="ETB" class="'+(S.cur==='ETB'?'on':'')+'">ETB</button></span></div>';
  h+='<div class="rc-l"><span>'+esc(c.t.lv+' '+c.t.n)+'</span><span>'+(c.t.usd?money(c.t.usd):'Custom')+'</span></div>';
  c.L.forEach(function(l){h+='<div class="rc-l"><span>'+esc(l[0])+'</span><span>'+money(l[1])+'</span></div>'});
  if(c.r)h+='<div class="rc-l"><span>Faster delivery</span><span>'+money(c.r)+'</span></div>';
  if(c.t.usd){h+='<div class="rc-t"><span>Total'+(c.t.from?' (from)':'')+'</span><b>'+money(c.tot)+'</b></div><div class="rc-l"><span>Deposit to start</span><span>'+money(c.dep)+'</span></div>'}
  else h+='<div class="rc-t"><span>Total</span><b>Quoted</b></div>';
  h+='<p class="rc-f">An estimate only. Your fixed quote follows a short chat.</p>';
  rec.innerHTML=h;
}
function open(i,s){S.t=+i;S.step=+s;S.a={};S.rush=0;if(!dlg.open)dlg.showModal();render()}
function send(){
  var name=($('#qb-n')||{}).value||'',tm=($('#qb-tm')||{}).value||'',m=summary(name);
  if(S.ch==='call')m+='I would like a call. Best time: '+(tm||'any time')+'\n';
  var u,note='';
  if(S.ch==='em'){u=link(/^mailto:/);if(u)u=u.split('?')[0]+'?subject='+encodeURIComponent('Website estimate')+'&body='+encodeURIComponent(m)}
  else if(S.ch==='wa'){u=link(/wa\.me/);if(u)u=u.split('?')[0]+'?text='+encodeURIComponent(m)}
  else{u=link(/t\.me/);try{navigator.clipboard.writeText(m);note='Estimate copied. Paste it into the chat.'}catch(e){}}
  if(u){$('#qb-m').textContent=note||'Opening…';window.open(u,'_blank','noopener')}
  else $('#qb-m').textContent='That contact link is not set up yet. Use the contact buttons at the bottom of the page.';
}
dlg.addEventListener('click',function(e){
  var x=e.target,b=x.closest('button');
  if(x===dlg||(b&&b.classList.contains('qb-x'))){dlg.close();return}
  if(!b)return;
  if(b.dataset.step){S.step=+b.dataset.step;render();return}
  if(b.dataset.cur){S.cur=b.dataset.cur;paint();return}
  if(b.dataset.ch){S.ch=b.dataset.ch;render();return}
  if(b.id==='qb-send'){send();return}
  var r=b.closest('.qb-row');
  if(r){var a=CFG.addons.filter(function(z){return z.id===r.dataset.a})[0],q=S.a[a.id]||0;
    if(b.dataset.d)q=Math.max(0,Math.min(a.max,q+ +b.dataset.d));else q=q?0:1;S.a[a.id]=q;paint()}
});
dlg.addEventListener('change',function(e){
  if(e.target.id==='qb-t'){S.t=+e.target.value;S.a={};render()}
  if(e.target.id==='qb-rush'){S.rush=e.target.checked?1:0;paint()}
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
function home(){ask([['Find my plan',kind],['How does pricing work?',function(){say('Every plan has a starting price. Customise lets you add pages, languages and payments and watch the total change. The final price is a fixed quote after a short chat.');home()}],['How long does it take?',function(){say(CFG.time);home()}],['How do I pay?',function(){say(CFG.pay);home()}],['Talk to Nahom',talk]])}
function talk(){say('The quickest way is Telegram or WhatsApp. Nahom replies himself.');var o=[];[['Telegram',/t\.me/],['WhatsApp',/wa\.me/],['Email',/^mailto:/]].forEach(function(c){var u=link(c[1]);if(u)o.push([c[0],function(){window.open(u,'_blank','noopener');home()}])});o.push(['Back',home]);ask(o)}
function kind(){say('What do you need?');var br=[],o=[];T.forEach(function(t){if(br.indexOf(t.br)<0)br.push(t.br)});br.forEach(function(b){o.push([b,function(){pick.b=b;budget()}])});ask(o)}
function budget(){say('Roughly what budget do you have?');ask([['Under $600',600],['$600 to $1,500',1500],['$1,500 to $3,000',3000],['More than $3,000',1e9]].map(function(x){return[x[0],function(){rec2(x[1])}]}))}
function rec2(max){
  var l=T.filter(function(t){return t.br===pick.b&&t.usd}),best=l.filter(function(t){return t.usd<=max}).pop()||l[0];
  say('Closest fit: '+best.lv+', '+best.n+(best.usd>max?' (a little above your budget, but it is the smallest one)':'')+', from $'+best.usd+'.');
  ask([['Choose it',function(){bot.hidden=true;open(best.i,2)}],['Customise it',function(){bot.hidden=true;open(best.i,1)}],['Start over',home]]);
}
fab.onclick=function(){bot.hidden=!bot.hidden;if(!bot.hidden&&!started){started=1;say('Hi, I am the Nigat helper. I can point you to a plan or answer quick questions. Anything else, Nahom answers himself.');home()}};
$('.bot-x',bot).onclick=function(){bot.hidden=true};
})();
