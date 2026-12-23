/* BookReader: leather covers + open-book frame + 3D page turn + live page-stack depth.
   BookReader({root, layout, base, page(n)->url, total, leftStart, front, back, backHref, backLabel, homeHref}) */
(function(){
function el(t,c,h){var e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e;}
window.BookReader=function(cfg){
  var root=cfg.root,lay=cfg.layout,base=cfg.base||'',page=cfg.page,total=cfg.total,
      leftStart=cfg.leftStart==null?2:cfg.leftStart,hasCov=!!cfg.front,hasBack=hasCov&&!!cfg.back,off=hasCov?1:0;
  var spreads=[];for(var p=leftStart;p<=total;p+=2)spreads.push([p>=1?p:0,(p+1<=total)?p+1:0]);
  var nViews=spreads.length+(hasCov?1:0)+(hasBack?1:0),cur=0,busy=false,single=false,half='l',api={};
  var flat=!!cfg.flat;
  root.classList.add('br');if(flat)root.classList.add('br-flat');root.innerHTML='';
  var bar=el('div','br-bar');
  bar.innerHTML=(cfg.homeHref?'<a href="'+cfg.homeHref+'">Home</a>':'')+
    (cfg.backHref?'<a href="'+cfg.backHref+'">&larr; '+(cfg.backLabel||'Back')+'</a>':'')+
    '<span class="br-sp"></span>'+
    (cfg.download?'<a class="br-btn" href="'+cfg.download+'" download>&#11015; '+(cfg.downloadLabel||'Free download')+'</a>':'')+
    (cfg.jump?'<select class="br-jump" aria-label="Jump to poem"><option value="">Jump to poem\u2026</option>'+cfg.jump.map(function(j){return '<option value="'+j[1]+'">'+String(j[0]).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</option>';}).join('')+'</select>':'')+
    (cfg.noArrows?(cfg.fastNav?'<button class="br-btn" data-a="first" aria-label="Front of the book" title="Front of the book">|&lsaquo;</button>'+
    '<button class="br-btn" data-a="back10" aria-label="Back 10 spreads" title="Back 10 spreads (20 pages)">&laquo;</button>'+
    '<button class="br-btn" data-a="fwd10" aria-label="Forward 10 spreads" title="Forward 10 spreads (20 pages)">&raquo;</button>'+
    '<button class="br-btn" data-a="last" aria-label="Back of the book" title="Back of the book">&rsaquo;|</button>':''):'<button class="br-btn" data-a="first" aria-label="Front of the book" title="Front of the book">|&lsaquo;</button>'+
    '<button class="br-btn" data-a="back10" aria-label="Back 10 spreads" title="Back 10 spreads (20 pages)">&laquo;</button>'+
    '<button class="br-btn" data-a="prev" aria-label="Previous page" title="Previous page">&lsaquo;</button>'+
    '<button class="br-btn" data-a="next" aria-label="Next page" title="Next page">&rsaquo;</button>'+
    '<button class="br-btn" data-a="fwd10" aria-label="Forward 10 spreads" title="Forward 10 spreads (20 pages)">&raquo;</button>'+
    '<button class="br-btn" data-a="last" aria-label="Back of the book" title="Back of the book">&rsaquo;|</button>');
  root.appendChild(bar);
  var stage=el('div','br-stage');root.appendChild(stage);
  var closed=null,imgF,imgB=null;
  if(hasCov){closed=el('div','br-closed');imgF=el('img');
    imgF.src=base+cfg.front;imgF.alt='Front cover';closed.appendChild(imgF);
    if(hasBack){imgB=el('img','br-off');imgB.src=base+cfg.back;imgB.alt='Back cover';closed.appendChild(imgB);}
    stage.appendChild(closed);}
  var view=el('div','br-view'),bk=el('div','br-bk');view.appendChild(bk);stage.appendChild(view);
  if(!flat){var fr=el('img','br-frame');fr.src=base+lay.frame;fr.alt='';bk.appendChild(fr);}
  /* page-stack depth: fore-edge + bottom edge of each block, thickness follows position in the book */
  function pct(o){return 'left:'+o.x*100+'%;top:'+o.y*100+'%;width:'+o.w*100+'%;height:'+o.h*100+'%';}
  function mkStack(side){
    var g=lay[side],sm=lay.sm*100,bm=lay.bm*100,e=el('div','br-stk br-stk-'+side),b=el('div','br-stk br-stk-b br-stk-'+side+'b');
    e.style.top=g.y*100+'%';e.style.height=(g.h+lay.bm)*100+'%';
    b.style.top=(g.y+g.h)*100+'%';b.style.left=g.x*100+'%';b.style.width=g.w*100+'%';
    if(side==='L'){e.style.right=(100-g.x*100)+'%';}else{e.style.left=(g.x+g.w)*100+'%';}
    bk.appendChild(e);bk.appendChild(b);return {e:e,b:b,max:sm,bmax:bm};}
  var STL=flat?null:mkStack('L'),STR=flat?null:mkStack('R');
  function slot(side){var s=el('div','br-slot'),f=el('div','br-face'),i=el('img');f.appendChild(i);s.appendChild(f);s.style.cssText=pct(lay[side]);bk.appendChild(s);return {s:s,i:i};}
  var SL=slot('L'),SR=slot('R');
  if(flat){ /* plain chapbook: pages as scanned; spine shadow + two staples unless cfg.spine===false (spiral-bound scans) */
    if(cfg.spine!==false){
    var sp=el('div','br-spine');bk.appendChild(sp);
    [26,72].forEach(function(t){var st=el('div','br-staple');st.style.top=t+'%';bk.appendChild(st);});
    }
  }else{var sh=el('img','br-shade');sh.src=base+lay.shade;sh.alt='';bk.appendChild(sh);}
  var bPrev=bar.querySelector('[data-a=prev]')||{},bNext=bar.querySelector('[data-a=next]')||{},jumpSel=bar.querySelector('.br-jump'),
      bFirst=bar.querySelector('[data-a=first]')||{},bBack10=bar.querySelector('[data-a=back10]')||{},bFwd10=bar.querySelector('[data-a=fwd10]')||{},bLast=bar.querySelector('[data-a=last]')||{};

  /* pages come either as one file per page (cfg.page) or as spread sheets holding two facing pages (cfg.sheet) */
  /* optional page-turn sounds (cfg.sounds = list of files under base) */
  var snd=(cfg.sounds||[]).map(function(u){var a=new Audio(base+u+'?v=2');a.preload='auto';a.volume=0.42;return a;});
  function swish(){if(!snd.length)return;try{snd.forEach(function(x){try{x.pause();}catch(e){}});var a=snd[Math.floor(Math.random()*snd.length)];a.currentTime=0;var p=a.play();if(p&&p.catch)p.catch(function(){});}catch(e){}}
  function url(n){if(!n)return '';return cfg.sheet?cfg.sheet(Math.floor((n-leftStart)/2)):page(n);}
  function halfOf(n){return ((n-leftStart)%2===0)?'br-half-l':'br-half-r';}
  function putImg(img,n){if(n){img.src=url(n);img.className=cfg.sheet?halfOf(n):'';}else{img.removeAttribute('src');img.className='';}}
  function setImg(s,n){putImg(s.i,n);}
  function pre(n){if(n){var i=new Image();i.src=url(n);}}
  function spreadOf(v){return spreads[v-off];}
  function isClosed(v){return hasCov&&(v===0||(hasBack&&v===nViews-1));}
  function setStacks(v){
    if(flat)return;
    var span=Math.max(1,total-leftStart),tl,tr;
    if(v<=0&&hasCov){tl=0;tr=1;}else if(hasBack&&v>=nViews-1){tl=1;tr=0;}
    else{var s=spreadOf(v),l=s[0]||leftStart,r=s[1]||total;
      tl=Math.max(0,Math.min(1,(l-leftStart)/span));tr=Math.max(0,Math.min(1,(total-r)/span));}
    // never fully flat: front/back boards + a few leaves are always present
    tl=0.08+0.92*tl;tr=0.08+0.92*tr;
    STL.e.style.width=(STL.max*tl)+'%';STR.e.style.width=(STR.max*tr)+'%';
    STL.b.style.height=(STL.bmax*tl)+'%';STR.b.style.height=(STR.bmax*tr)+'%';
  }
  function layoutMode(){
    var s=window.innerWidth<760&&window.innerHeight>window.innerWidth*0.8;
    view.style.setProperty('--asp',s?lay.aspect/2:lay.aspect);
    view.classList.toggle('br-clip',s);root.classList.toggle('br-single',s);single=s;
  }
  function applyHalf(s){
    if(!single){root.classList.remove('br-half-r');return;}
    if(!s[0])half='r';else if(!s[1])half='l';
    root.classList.toggle('br-half-r',half==='r');}
  function renderSpread(v){var s=spreadOf(v);setImg(SL,s[0]);setImg(SR,s[1]);applyHalf(s);
    [spreads[v-off+1],spreads[v-off-1]].forEach(function(x){if(x){pre(x[0]);pre(x[1]);}});}
  function state(v){
    root.classList.toggle('br-st-closed',isClosed(v));root.classList.toggle('br-st-open',!isClosed(v));
    if(hasBack){imgF.classList.toggle('br-off',v===nViews-1);imgB.classList.toggle('br-off',v!==nViews-1);}
    bPrev.disabled=v<=0;bNext.disabled=v>=nViews-1;bFirst.disabled=bBack10.disabled=v<=0;bFwd10.disabled=bLast.disabled=v>=nViews-1;setStacks(v);
    try{history.replaceState(null,'','#'+v);}catch(e){}}
  function flip(v0,v1){
    var s0=spreadOf(v0),s1=spreadOf(v1),fwd=v1>v0;busy=true;
    var g=fwd?lay.R:lay.L,leaf=el('div','br-leaf '+(fwd?'br-fwd':'br-bwd'));
    leaf.style.cssText=pct(g)+';transform-origin:'+(fwd?'left':'right')+' center;';
    var f1=el('div','br-face'),i1=el('img'),f2=el('div','br-face br-back'),i2=el('img');
    f1.appendChild(i1);f2.appendChild(i2);leaf.appendChild(f1);leaf.appendChild(f2);
    if(fwd){putImg(i1,s0[1]);putImg(i2,s1[0]);setImg(SR,s1[1]);}
    else{putImg(i1,s0[0]);putImg(i2,s1[1]);setImg(SL,s1[0]);}
    bk.appendChild(leaf);void leaf.offsetWidth;
    leaf.style.transform='rotateY('+(fwd?-180:180)+'deg)';
    var done=false;function fin(){if(done)return;done=true;
      if(fwd)setImg(SL,s1[0]);else setImg(SR,s1[1]);
      if(leaf.parentNode)leaf.parentNode.removeChild(leaf);busy=false;renderSpread(v1);}
    leaf.addEventListener('transitionend',fin);setTimeout(fin,1000);
  }
  function show(v,instant){
    if(busy)return;v=Math.max(0,Math.min(nViews-1,v));
    if(v!==cur)swish();
    if(isClosed(v)){cur=v;state(v);return;}
    if(!isClosed(cur)&&!instant&&Math.abs(v-cur)===1&&!single){var v0=cur;cur=v;state(v);flip(v0,v);return;}
    cur=v;renderSpread(v);state(v);
  }
  api.next=function(){
    if(busy)return;
    if(single&&!isClosed(cur)){var s=spreadOf(cur);if(half==='l'&&s[1]){half='r';applyHalf(s);swish();return;}half='l';}
    else if(single)half='l';
    show(cur+1);};
  api.prev=function(){
    if(busy)return;
    if(single&&!isClosed(cur)){var s=spreadOf(cur);if(half==='r'&&s[0]){half='l';applyHalf(s);swish();return;}half='r';}
    else if(single)half='r';
    show(cur-1);};
  bPrev.onclick=api.prev;bNext.onclick=api.next;
  /* fast navigation: jump 10 spreads at a time, or straight to the front / back of the book */
  function jumpTo(v){busy=false;half='l';show(v,true);}
  bFirst.onclick=function(){jumpTo(0);};bLast.onclick=function(){jumpTo(nViews-1);};
  bBack10.onclick=function(){jumpTo(Math.max(0,cur-10));};bFwd10.onclick=function(){jumpTo(Math.min(nViews-1,cur+10));};
  if(jumpSel)jumpSel.onchange=function(){var v=parseInt(this.value,10),h=/r$/.test(this.value)?'r':'l';this.value='';if(!isNaN(v)){busy=false;half=h;show(v,true);}};
  if(closed)closed.onclick=function(){show(cur===0?1:cur-1);};
  /* click a page to turn it: right page = forward, left page = back (phones: left third = back, rest = forward) */
  SL.s.onclick=function(e){if(single){var r=SL.s.getBoundingClientRect();e.clientX-r.left<r.width*0.3?api.prev():api.next();}else api.prev();};
  SR.s.onclick=function(e){if(single){var r=SR.s.getBoundingClientRect();e.clientX-r.left<r.width*0.3?api.prev():api.next();}else api.next();};
  /* scroll to enlarge (cfg.zoom): wheel up over a page opens it large, the mouse moves around it,
     wheel back down / click / Esc returns to the book. Touch screens use the normal two-finger pinch. */
  var zoomOpen=false;
  if(cfg.zoom){
    var z=el('div','br-zoom'),zi=el('img'),hint=el('div','br-zhint','Scroll to resize \u00b7 move to look around \u00b7 click to close'),
        zn=1,lv=0,pw=0,mx=0.5,my=0.5,first=Math.max(1,leftStart),zurl=cfg.zoomPage||url,last=0,stepAt=0,lastD=0;
    z.appendChild(zi);z.appendChild(hint);root.appendChild(z);
    /* the same directions under the open book; there a click turns the page */
    stage.appendChild(el('div','br-zhint br-phint','Scroll to resize \u00b7 move to look around \u00b7 click a page to turn'));
    root.classList.add('br-hinted');
    var pan=function(){var w=z.clientWidth,h=z.clientHeight,iw=parseFloat(zi.style.width),ih=iw/lay.pageAspect;
          function at(size,box,f){return size<=box?(box-size)/2:-(size-box)*Math.max(0,Math.min(1,(f-0.1)/0.8));}
          zi.style.left=at(iw,w,mx)+'px';zi.style.top=at(ih,h,my)+'px';},
        /* three gentle steps from the page as it sits in the book (pw) to a little past full window */
        size=function(){var fit=Math.min(z.clientWidth,z.clientHeight*lay.pageAspect),
              w=[pw,pw+(fit-pw)*0.4,pw+(fit-pw)*0.75,Math.max(fit*1.15,pw*1.6)][lv];
          zi.style.width=w+'px';pan();},
        put=function(n){zn=Math.max(first,Math.min(total,n));zi.src=zurl(zn);zi.alt='Page '+zn;},
        shut=function(){if(!zoomOpen)return;zoomOpen=false;lv=0;z.classList.remove('br-on');
          half=(zn-leftStart)%2?'r':'l';busy=false;show(off+Math.floor((zn-leftStart)/2),true);},
        point=function(e){mx=e.clientX/window.innerWidth;my=e.clientY/window.innerHeight;},
        /* one step per scroll: a trackpad swipe and its glide count once */
        step=function(e){var now=Date.now(),d=Math.abs(e.deltaY),
          fresh=now-last>160||(now-stepAt>350&&d>lastD*1.5&&d>8);
          last=now;lastD=d;if(!fresh||!e.deltaY)return 0;stepAt=now;return e.deltaY<0?1:-1;},
        onWheel=function(e){
          e.preventDefault();var k=step(e);if(!k)return;point(e);
          if(zoomOpen){if(lv+k<1){shut();return;}lv=Math.min(3,lv+k);size();return;}
          if(k<0||isClosed(cur)||busy)return;
          var s=spreadOf(cur),box=view.getBoundingClientRect(),right=single?half==='r':e.clientX>box.left+box.width/2;
          put(right?(s[1]||s[0]):(s[0]||s[1]));
          pw=box.width*(single?2:1)*lay.L.w;lv=1;zoomOpen=true;z.classList.add('br-on');size();};
    stage.addEventListener('wheel',onWheel,{passive:false});
    z.addEventListener('wheel',onWheel,{passive:false});
    z.addEventListener('mousemove',function(e){point(e);pan();});
    z.addEventListener('click',shut);
    window.addEventListener('resize',function(){if(zoomOpen)size();});
    document.addEventListener('keydown',function(e){if(!zoomOpen)return;
      if(e.key==='Escape')shut();else if(e.key==='ArrowRight')put(zn+1);else if(e.key==='ArrowLeft')put(zn-1);});
  }
  document.addEventListener('keydown',function(e){
    if(zoomOpen)return;
    if(e.key==='ArrowRight'||e.key==='PageDown')api.next();else if(e.key==='ArrowLeft'||e.key==='PageUp')api.prev();
    else if(e.key==='Home')jumpTo(0);else if(e.key==='End')jumpTo(nViews-1);});
  var tx=null;stage.addEventListener('touchstart',function(e){var pinched=window.visualViewport&&window.visualViewport.scale>1.05;
    tx=(e.touches.length>1||pinched)?null:e.touches[0].clientX;},{passive:true});
  stage.addEventListener('touchend',function(e){if(tx==null)return;var dx=e.changedTouches[0].clientX-tx;tx=null;
    if(Math.abs(dx)>50){dx<0?api.next():api.prev();}},{passive:true});
  window.addEventListener('resize',function(){var was=single;layoutMode();if(was!==single&&!isClosed(cur)){half='l';renderSpread(cur);}});
  layoutMode();
  var h=parseInt((location.hash||'').replace('#',''),10);
  cur=isNaN(h)?0:Math.max(0,Math.min(nViews-1,h));
  if(!isClosed(cur))renderSpread(cur);state(cur);
  /* cfg.barLow: the toolbar sits just above the book instead of at the top of the window */
  if(cfg.barLow){
    root.classList.add('br-low');stage.appendChild(bar);
    /* when the book is open, each group of links sits centred over its own page */
    var gl=el('div','br-gl'),gr=el('div','br-gr'),right=false;
    [].slice.call(bar.children).forEach(function(c){if(c.className==='br-sp'){right=true;bar.removeChild(c);}else (right?gr:gl).appendChild(c);});
    bar.appendChild(gl);bar.appendChild(gr);
    ['L','R'].forEach(function(s){bar.style.setProperty('--'+s+'x',lay[s].x*100+'%');bar.style.setProperty('--'+s+'w',lay[s].w*100+'%');});
    var seat=function(){bar.style.width=view.offsetWidth+'px';bar.style.left=view.offsetLeft+'px';
      var top=Math.max(0,view.offsetTop-bar.offsetHeight-2);bar.style.top=top+'px';
      if(closed)closed.style.top=Math.max(0,top+bar.offsetHeight-0.07*(stage.clientHeight-top))+'px';};
    if(window.ResizeObserver){var ro=new ResizeObserver(seat);ro.observe(view);ro.observe(stage);ro.observe(bar);}
    window.addEventListener('resize',seat);seat();
  }
  api.show=show;api.view=function(){return cur;};
  return api;
};
})();
