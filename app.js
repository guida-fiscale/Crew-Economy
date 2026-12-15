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

 // riquadri a scomparsa: apri/chiudi tutti, e apri quello che contiene il punto raggiunto da un link o dalla ricerca
 (function(){
  var all=document.getElementById('toggleAll');
  function det(){return document.querySelectorAll('details.more')}
  if(all)all.addEventListener('click',function(){var open=all.getAttribute('data-open')!=='1';det().forEach(function(d){d.open=open});all.setAttribute('data-open',open?'1':'0');all.textContent=open?'Chiudi tutti i riquadri':'Apri tutti i riquadri'});
  function reveal(){
   var id=decodeURIComponent(location.hash.slice(1));if(!id)return;
   var el=document.getElementById(id);if(!el)return;
   var d=el.closest('details');while(d){d.open=true;d=d.parentElement&&d.parentElement.closest('details')}
  }
  window.addEventListener('hashchange',reveal);reveal();
  window.addEventListener('beforeprint',function(){det().forEach(function(d){d.open=true})});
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
