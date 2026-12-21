(function(){
 var root=document.documentElement;
 try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')root.setAttribute('data-theme',t)}catch(e){}
 var tb=document.getElementById('themeBtn');
 function cur(){var t=root.getAttribute('data-theme');if(t==='auto'){return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}return t}
 function lab(){if(tb)tb.textContent=cur()==='dark'?'Notte':'Giorno'}
 lab();
 if(tb)tb.addEventListener('click',function(){var n=cur()==='dark'?'light':'dark';root.setAttribute('data-theme',n);try{localStorage.setItem('theme',n)}catch(e){}lab()});
 var toc=document.getElementById('toc'),mb=document.getElementById('menuBtn');
 if(mb&&toc)mb.addEventListener('click',function(){toc.classList.toggle('open')});

 // schede (Approfondimento / Esempio / Da sapere): una alla volta, clic sulla scheda attiva per chiudere
 (function(){
  function sel(btn,on){
   var g=btn.closest('.mtabs');if(!g)return;
   g.querySelectorAll('.mtab').forEach(function(b){var p=document.getElementById(b.getAttribute('aria-controls'));var act=(b===btn&&on);b.setAttribute('aria-selected',act?'true':'false');b.tabIndex=0;if(p)p.hidden=!act});
  }
  document.querySelectorAll('.mtab').forEach(function(b){
   b.addEventListener('click',function(){sel(b,b.getAttribute('aria-selected')!=='true')});
   b.addEventListener('keydown',function(e){
    var tabs=[].slice.call(b.parentNode.querySelectorAll('.mtab')),i=tabs.indexOf(b),n=null;
    if(e.key==='ArrowRight')n=tabs[(i+1)%tabs.length];else if(e.key==='ArrowLeft')n=tabs[(i-1+tabs.length)%tabs.length];
    if(n){e.preventDefault();n.focus();sel(n,true)}
   });
  });
  function reveal(){
   var id=decodeURIComponent(location.hash.slice(1));if(!id)return;
   var el=document.getElementById(id);if(!el)return;
   var p=el.closest('.mpanel');if(p){var b=document.getElementById(p.getAttribute('aria-labelledby'));if(b)sel(b,true);el.scrollIntoView()}
  }
  window.addEventListener('hashchange',reveal);reveal();
 })();
 var q=document.getElementById('q'),res=document.getElementById('results');
 if(!q||!window.SEARCH)return;
 function norm(s){return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
 function esc(s){return s.replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
 var idx=window.SEARCH.map(function(r){return{u:r.u,t:r.t,s:r.s,n:norm(r.t)}});
 var tm=null;
 q.addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(run,120)});
 q.addEventListener('keydown',function(e){if(e.key==='Escape')res.style.display='none'});
 document.addEventListener('click',function(e){if(!e.target.closest('.search'))res.style.display='none'});
 function run(){
  var v=norm(q.value.trim());
  if(v.length<2){res.style.display='none';return}
  var out=[],seen={};
  for(var i=0;i<idx.length&&out.length<25;i++){
   var r=idx[i],ix=r.n.indexOf(v);if(ix<0)continue;
   var k=r.u+'|'+r.n;if(seen[k])continue;seen[k]=1;
   var st=Math.max(0,ix-50),en=Math.min(r.t.length,ix+v.length+90);
   var sn=(st>0?'…':'')+esc(r.t.slice(st,ix))+'<mark>'+esc(r.t.slice(ix,ix+v.length))+'</mark>'+esc(r.t.slice(ix+v.length,en))+(en<r.t.length?'…':'');
   out.push('<a href="'+r.u+'">'+sn+'<small>'+esc(r.s)+'</small></a>');
  }
  res.innerHTML=out.length?out.join(''):'<div class="none">Nessun risultato.</div>';
  res.style.display='block';
 }
})();
(function(){
 var r=document.getElementById('reg50-r'); if(!r)return;
 var v=document.getElementById('reg50-v'),t=document.getElementById('reg50-t');
 var C=window.CrewCalc,I=window.DATI.inps,MX=I.massimale,TR=I.trattenuta_lavoratore/100,TOT=I.aliquota_totale/100,AZ=I.pensione_azienda/100,irpef=C.irpef,detr=C.detrLav;
 function col(L,q){var ip=L*q,cp=Math.min(ip,MX/12),inps=cp*TR,imp=ip-inps,lor=irpef(imp*12)/12,d=Math.min(lor,detr(imp*12)/12),irp=lor-d,net=L-inps-irp,tot=TOT*cp;
  return{lordo:L,esente:L-ip,prev:cp,inps:inps,imp:imp,lorda:lor,detr:d,irpef:irp,netto:net,az:AZ*cp,tot:tot,saldo:net+tot}}
 function f(x,sg){var s=Math.abs(x).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.');return(sg?(x>0.005?'+':x<-0.005?'−':''):'')+s+' €'}
 function upd(){
  var p=+r.value,L=p<=60?2000+100*p:8000+200*(p-60),a=col(L,1),b=col(L,.5),m=document.getElementById('reg50-m');if(m){if(L*1>MX/12){m.hidden=false;m.textContent='Con questo lordo l’imponibile previdenziale al 100% supera il massimale: sulla parte eccedente non si versano contributi, né dal lavoratore né dall’azienda. Per questo la riga «Imponibile previdenziale» è limitata a '+f(MX/12)+' al mese.'}else m.hidden=true}
  v.textContent=String(L).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+'\u00a0\u20ac';
  var ks=Object.keys(a);
  ks.forEach(function(k){
   var ca=document.querySelector('[data-c=a][data-r='+k+']'),cb=document.querySelector('[data-c=b][data-r='+k+']'),cd=document.querySelector('[data-c=d][data-r='+k+']');
   if(ca)ca.textContent=f(a[k]);if(cb)cb.textContent=f(b[k]);
   if(cd){var E={inps:a.inps-b.inps,irpef:a.irpef-b.irpef,tot:b.tot-a.tot,saldo:b.saldo-a.saldo};cd.textContent=(k in E)?f(E[k],true):'\u2014'}
  });
  var d=b.netto-a.netto,mc=a.tot-b.tot,az=a.az-b.az,s=b.saldo-a.saldo;
  var verdetto=s>=1?'un vantaggio positivo':s<=-1?'uno svantaggio: la tassazione agevolata risulta peggiore di quella al 100%':'sostanzialmente nullo';
  t.innerHTML='Con il regime al 50% il lavoratore incassa subito <b>'+f(d)+' netti in più</b>. Ma alla pensione mancano <b>'+f(mc)+'</b> di contributi, di cui '+f(az)+' sono la quota dell’azienda. Sommando netto e contributi, il saldo è di <b>'+f(s,true)+'</b>: '+verdetto+'.';
  r.setAttribute('aria-valuetext',v.textContent);
 }
 r.addEventListener('input',upd);
})();
(function(){
 var tip=null,cur=null;
 function show(el){
  if(!tip){tip=document.createElement('div');tip.className='sig-tip';tip.setAttribute('role','tooltip');tip.id='sig-tip';document.body.appendChild(tip)}
  if(cur&&cur!==el&&cur.classList.contains('qtip'))cur.setAttribute('aria-expanded','false');
  cur=el;tip.textContent=el.getAttribute('data-tip');el.setAttribute('aria-describedby','sig-tip');if(el.classList.contains('qtip'))el.setAttribute('aria-expanded','true');
  var r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,x=r.left+r.width/2-w/2,y=r.top-h-8;
  x=Math.max(8,Math.min(x,window.innerWidth-w-8));if(y<8)y=r.bottom+8;
  tip.style.left=x+'px';tip.style.top=y+'px';tip.classList.add('on');
 }
 function hide(){if(tip)tip.classList.remove('on');if(cur){cur.removeAttribute('aria-describedby');if(cur.classList.contains('qtip'))cur.setAttribute('aria-expanded','false')}cur=null}
 var SEL='abbr.sig,.qtip';
 // punto interrogativo: si apre anche con un tocco o un clic, e si richiude con un secondo tocco o toccando altrove
 document.addEventListener('click',function(e){var q=e.target.closest&&e.target.closest('.qtip,abbr.sig');if(q){e.preventDefault();if(q.dataset.pin){delete q.dataset.pin;hide()}else{document.querySelectorAll('.qtip[data-pin]').forEach(function(o){delete o.dataset.pin});q.dataset.pin=1;show(q)}return}if(cur&&cur.classList.contains('qtip')){delete cur.dataset.pin;hide()}});
 document.addEventListener('mouseover',function(e){var a=e.target.closest&&e.target.closest(SEL);if(a)show(a)});
 document.addEventListener('mouseout',function(e){var a=e.target.closest&&e.target.closest(SEL);if(a&&a===cur&&document.activeElement!==a&&!a.dataset.pin)hide()});
 document.addEventListener('focusin',function(e){if(e.target.matches&&e.target.matches(SEL))show(e.target)});
 document.addEventListener('focusout',function(e){if(e.target===cur)hide()});
 document.addEventListener('keydown',function(e){if(e.key==='Escape')hide()});
 window.addEventListener('scroll',hide,{passive:true});
})();

/* ---- uso offline: registrazione del service worker, avviso di aggiornamento, istruzioni per iPhone ---- */
(function () {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  function barra(id, testo, bottone, azione) {
    if (document.getElementById(id)) return;
    var b = document.createElement('div'); b.className = 'pwa-bar'; b.id = id; b.setAttribute('role', 'status');
    var t = document.createElement('span'); t.textContent = testo; b.appendChild(t);
    if (bottone) { var k = document.createElement('button'); k.type = 'button'; k.className = 'pwa-ok'; k.textContent = bottone; k.onclick = azione; b.appendChild(k); }
    var x = document.createElement('button'); x.type = 'button'; x.className = 'pwa-x'; x.setAttribute('aria-label', 'Chiudi'); x.textContent = '×';
    x.onclick = function () { b.remove(); if (id === 'pwa-ios') { try { localStorage.setItem('pwa-ios-visto', '1'); } catch (e) {} } };
    b.appendChild(x); document.body.appendChild(b);
  }
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function nuova(w) {
        barra('pwa-agg', 'È disponibile una versione aggiornata della guida.', 'Aggiorna', function () { w.postMessage('aggiorna'); });
      }
      if (reg.waiting && navigator.serviceWorker.controller) nuova(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) nuova(w); });
      });
    }).catch(function () {});
    var ricaricata = false, cera = !!navigator.serviceWorker.controller; // alla prima visita non si ricarica
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (cera && !ricaricata) { ricaricata = true; location.reload(); } cera = true; });
    // iPhone e iPad non propongono l'installazione: lo spiega una volta
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var installata = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    var visto = false; try { visto = localStorage.getItem('pwa-ios-visto') === '1'; } catch (e) {}
    if (ios && !installata && !visto) barra('pwa-ios', 'Per usare la guida anche offline: tocca Condividi e poi «Aggiungi alla schermata Home».');
  });
})();

/* ---- passaggio nascosto fra sito ufficiale e versione di prova: 7 clic sul titolo in alto a sinistra, poi 1 su «Condividi» ----
   Un clic singolo sul titolo porta alla home come sempre (con un breve ritardo); più clic di fila non portano da nessuna parte. */
(function () {
  var br = document.querySelector('a.brand'), sb = document.getElementById('shareBtn'); if (!br || !sb) return;
  var n = 0, t0 = 0, tm = null;
  br.addEventListener('click', function (e) {
    e.preventDefault(); var t = Date.now(); if (t - t0 > 8000) n = 0; t0 = t; n++;
    clearTimeout(tm); var href = br.href;
    tm = setTimeout(function () { if (n === 1) { n = 0; location.href = href; } }, 400);
  });
  sb.addEventListener('click', function (e) {
    var ok = n === 7 && Date.now() - t0 < 8000; n = 0; if (!ok) return;
    e.stopImmediatePropagation();
    var p = location.pathname, m = p.match(/^(.*\/)test\/(.*)$/);
    var dest = m ? m[1] + m[2] : p.replace(/\/([^\/]*)$/, '/test/$1');
    location.href = dest + location.hash;
  });
})();

/* ---- pulsante «Condividi»: condivide il link della guida (sempre quella ufficiale, anche dalla versione di prova) ---- */
(function () {
  var b = document.getElementById('shareBtn'); if (!b) return;
  function avviso(t) {
    var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
    document.body.appendChild(d); setTimeout(function () { d.classList.add('on'); }, 10);
    setTimeout(function () { d.classList.remove('on'); setTimeout(function () { d.remove(); }, 300); }, 2500);
  }
  b.addEventListener('click', function () {
    var base = location.pathname.replace(/test\/[^\/]*$/, '').replace(/[^\/]*$/, '');
    var url = location.origin + base;
    var dati = { title: 'Leggere la busta paga del personale navigante', text: 'Una guida indipendente su busta paga, fisco e pensione del personale di volo:', url: url };
    if (navigator.share) { navigator.share(dati).catch(function () {}); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { avviso('Link della guida copiato'); }, function () { window.prompt('Copia il link della guida:', url); });
    } else window.prompt('Copia il link della guida:', url);
  });
})();
