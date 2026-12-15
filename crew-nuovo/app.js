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
