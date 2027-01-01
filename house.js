/* A small, self-contained home for the player's gems and furniture. */
(() => {
  'use strict';
  const SIZE = 7;
  const ITEMS = {
    bed:{name:'포근한 침대',icon:'🛏️',price:30,color:'#df8994'},
    sofa:{name:'말랑 소파',icon:'🛋️',price:25,color:'#80a6bd'},
    shelf:{name:'책장',icon:'📚',price:22,color:'#b67e4f'},
    lamp:{name:'스탠드 조명',icon:'💡',price:15,color:'#f5d17d'},
    plant:{name:'초록 화분',icon:'🪴',price:12,color:'#78a66d'},
    block:{name:'나무 블록',icon:'🧱',price:5,color:'#bc825a'},
    pink:{name:'분홍 블록',icon:'🩷',price:5,color:'#e5a8af'},
    blue:{name:'하늘 블록',icon:'🩵',price:5,color:'#91bed0'}
  };
  const starter = () => ({version:1, inventory:{bed:1,plant:1,block:3}, placed:[], rewards:0});
  function normalize(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return starter();
    const inventory = {};
    for (const id of Object.keys(ITEMS)) {
      const count = value.inventory?.[id];
      if (Number.isSafeInteger(count) && count > 0) inventory[id] = Math.min(count, 999);
    }
    const occupied = new Set();
    const placed = [];
    if (Array.isArray(value.placed)) for (const piece of value.placed.slice(0, 200)) {
      if (!piece || !Object.hasOwn(ITEMS,piece.type) || !Number.isInteger(piece.x) || !Number.isInteger(piece.y) || piece.x < 0 || piece.y < 0 || piece.x >= SIZE || piece.y >= SIZE) continue;
      const key = piece.x + ',' + piece.y;
      if (occupied.has(key)) continue;
      occupied.add(key);
      placed.push({type:piece.type,x:piece.x,y:piece.y,rotation:Number.isInteger(piece.rotation) ? ((piece.rotation % 4) + 4) % 4 : 0});
    }
    const rewards = Number.isSafeInteger(value.rewards) && value.rewards >= 0 ? Math.min(value.rewards, 1000000000) : 0;
    return {version:1, inventory, placed, rewards};
  }
  let dialog, canvas, ctx, selected = null, active = null, mode = 'place', tab = 'inventory', message = '', hidden = null, treasure = null, avatar = {x:5,y:5}, avatarMove = false, animationFrame = 0;
  function mutate(fn) {
    changeWallet(current => {
      const house = normalize(current.house);
      message = fn(house, current) || '';
      current.house = house;
      render();
    });
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(text, action, cls) { const b = el('button',cls,text); b.type='button'; b.addEventListener('click',action); return b; }
  function initialize() {
    dialog = el('dialog','house-dialog');
    dialog.setAttribute('aria-label','나만의 집');
    dialog.innerHTML = '<div class="house-shell"><header class="house-header"><div><span class="house-eyebrow">내가 꾸미는 작은 공간</span><h2>나만의 집 <span>✦</span></h2></div><div class="house-header-right"><span class="house-gems"></span><button type="button" class="house-close" aria-label="집 닫기">✕</button></div></header><div class="house-layout"><section class="house-scene"><div class="house-scene-heading"><div><strong>우리 집</strong><small>칸을 눌러 가구를 놓아 보세요</small></div><span>🌿 편안한 하루</span></div><canvas class="house-canvas" width="840" height="660" aria-label="집 바닥 격자. 아래 칸 선택 버튼으로도 조작할 수 있어요."></canvas><div class="house-position"><label>가로 <select class="house-x" aria-label="가로 위치"></select></label><label>세로 <select class="house-y" aria-label="세로 위치"></select></label><button type="button" class="house-place-at">이 칸 선택</button></div><p class="house-status" aria-live="polite"></p><div class="house-actions"></div></section><aside class="house-panel"><div class="house-tabs"><button type="button" data-tab="inventory">내 보관함</button><button type="button" data-tab="shop">가구 상점</button></div><div class="house-panel-intro"></div><div class="house-items"></div></aside></div></div>';
    document.body.append(dialog);
    canvas = dialog.querySelector('canvas'); ctx = canvas.getContext('2d');
    dialog.querySelector('.house-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { cancelAnimationFrame(animationFrame); animationFrame=0; });
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {tab=b.dataset.tab; render();});
    for (const s of dialog.querySelectorAll('select')) for(let i=0;i<SIZE;i++) {const o=el('option','',String(i+1)); o.value=i; s.append(o);}
    dialog.querySelector('.house-place-at').onclick = () => chooseCell(Number(dialog.querySelector('.house-x').value),Number(dialog.querySelector('.house-y').value));
    canvas.addEventListener('click', e => {
      const rect=canvas.getBoundingClientRect(), px=(e.clientX-rect.left)*840/rect.width, py=(e.clientY-rect.top)*660/rect.height;
      let best=null, distance=Infinity;
      for(let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++) {const p=point(x+.5,y+.5); const d=Math.abs(px-p[0])/44+Math.abs(py-p[1])/22; if(d<distance){distance=d;best=[x,y];}}
      if(best && distance<1.1) chooseCell(...best);
    });
  }
  function chooseCell(x,y) {
    const house=normalize(wallet.house), piece=house.placed.find(p=>p.x===x && p.y===y);
    if (avatarMove) { if(piece){message='가구가 없는 칸을 골라 주세요!';render();return;} avatar={x,y};avatarMove=false;message='여기로 이동했어요!';render();return; }
    if (hidden) {
      if (!treasure) return;
      if (treasure.x!==x || treasure.y!==y) {message='반짝이는 바닥 칸을 찾아 눌러 보세요!';render();return;}
      treasure=null;
      mutate((h,current)=>{
        const allowance=1+(current.wins||0)+Math.floor((current.jumpBest||0)/50);
        if (h.rewards>=allowance) return '이번 보물은 이미 찾았어요. 새 승리나 점프 기록을 기다려 주세요.';
        if (Math.random()<.25) return '이번엔 보물이 없네요! 밖으로 나왔다가 다시 숨어 보세요.';
        h.rewards++;
        current.gems++;
        return '보물 발견! 보석 1개를 찾았어요 💎';
      });
      return;
    }
    if (mode==='move' && active) {
      if(piece && !(piece.x===active.x && piece.y===active.y)) {message='이미 가구가 있는 칸이에요.'; render(); return;}
      mutate(h=>{const p=h.placed.find(p=>p.x===active.x&&p.y===active.y); if(!p || h.placed.some(q=>q!==p&&q.x===x&&q.y===y)) return '옮길 칸을 다시 골라 주세요.'; p.x=x;p.y=y;active={x,y};mode='place'; return '가구를 옮겼어요!';}); return;
    }
    if(piece) { active={x,y}; mode='place'; message='선택한 가구 · '+ITEMS[piece.type].name; render(); return; }
    if (!selected) {active={x,y};message='보관함에서 놓을 물건을 골라 주세요.';render();return;}
    mutate(h=>{if(!(h.inventory[selected]>0)) return '보관함에 물건이 없어요.'; if(h.placed.some(p=>p.x===x&&p.y===y)) return '이미 가구가 있는 칸이에요.'; h.inventory[selected]--;h.placed.push({type:selected,x,y,rotation:0});active={x,y};return '가구를 놓았어요! · '+ITEMS[selected].name;});
  }
  function point(x,y,z=0){ return [420+(x-y)*44, 245+(x+y)*22-z*36]; }
  function polygon(points, color, stroke) {ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.4;ctx.stroke();}}
  function box(x,y,z,w,d,h,c) {
    const a=point(x,y,z+h),b=point(x+w,y,z+h),c1=point(x+w,y+d,z+h),d1=point(x,y+d,z+h), ab=point(x+w,y,z),cb=point(x+w,y+d,z),db=point(x,y+d,z);
    polygon([b,c1,cb,ab],c[1]);polygon([d1,c1,cb,db],c[2]);polygon([a,b,c1,d1],c[0]);
  }
  function drawPiece(p) {
    const x=p.x,y=p.y,r=p.rotation%2, C=(top,left,right)=>[top,left,right];
    if(p.type==='bed') {box(x+.08,y+.08,0,.84,.84,.18,C('#9d674b','#86513e','#754838'));box(x+.1,y+.1,.18,.8,.8,.22,C('#f7eee6','#d7bbb2','#cba99d'));if(!r){box(x+.12,y+(p.rotation===2?.4:.12),.4,.76,.48,.1,C('#e9939e','#ce7686','#bd6b7c'));box(x+.2,y+(p.rotation===2?.16:.66),.4,.6,.18,.13,C('#fffaf4','#e7dcd4','#e2d6d1'));}else{box(x+(p.rotation===3?.4:.12),y+.12,.4,.48,.76,.1,C('#e9939e','#ce7686','#bd6b7c'));box(x+(p.rotation===3?.16:.66),y+.2,.4,.18,.6,.13,C('#fffaf4','#e7dcd4','#e2d6d1'));}}
    else if(p.type==='sofa'){box(x+.08,y+.1,0,.84,.8,.22,C('#b4d1dc','#789ba9','#698a9c'));box(x+.12,y+.14,.22,.76,.68,.22,C('#a7cbd6','#779fae','#6c91a4'));box(x+(p.rotation===3?.68:.1),y+(p.rotation===2?.68:.1),.44,r?.22:.8,r?.8:.22,.38,C('#91b9c8','#729aaa','#638798'));}
    else if(p.type==='shelf'){box(x+.18,y+.18,0,.64,.64,1.05,C('#d3a16b','#a36c46','#8e593b'));for(let i=0;i<3;i++) box(x+.23,y+.23,.15+i*.27,.5,.5,.1,C(['#e88874','#88ad9b','#eac77c'][i],'#916649','#80563c'));}
    else if(p.type==='lamp'){box(x+.33,y+.33,0,.34,.34,.1,C('#b88b5c','#9a714d','#866040'));box(x+.46,y+.46,.1,.08,.08,.65,C('#b88b5c','#9a714d','#866040'));box(x+.25,y+.25,.72,.5,.5,.3,C('#fff0b7','#e6c87e','#dcb971'));}
    else if(p.type==='plant'){box(x+.3,y+.3,0,.4,.4,.3,C('#e7a67d','#be775a','#a96750'));box(x+.42,y+.42,.3,.16,.16,.33,C('#699c63','#507d4e','#436d43'));box(x+.18,y+.2,.55,.64,.6,.35,C('#8fc488','#64a569','#518a58'));box(x+.28,y+.3,.9,.4,.4,.2,C('#a4d499','#72b475','#5d9b65'));}
    else {let color=ITEMS[p.type].color;box(x+.08,y+.08,0,.84,.84,.65,C(color,p.type==='block'?'#a46e4b':p.type==='pink'?'#cc8996':'#72a5bb',p.type==='block'?'#8b593d':p.type==='pink'?'#bc7889':'#6094aa'));}
  }
  function drawAvatar(x,y,peek=false) {
    const icon=document.getElementById('avatarIcon');
    if (!icon) return;
    const pos=point(x+.5,y+.5,.08);
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(peek) { ctx.beginPath();ctx.rect(pos[0]-26,pos[1]-58,52,27);ctx.clip(); }
    ctx.drawImage(icon,pos[0]-25,pos[1]-58,50,40);ctx.restore();
  }
  function draw(h) {
    ctx.clearRect(0,0,840,660);ctx.fillStyle='#e8f1e9';ctx.fillRect(0,0,840,660);
    // Back walls and a bright window give the little room a home-like frame.
    polygon([point(0,0),point(7,0),point(7,0,3.1),point(0,0,3.1)],'#f6e7d2');
    polygon([point(0,0),point(0,7),point(0,7,3.1),point(0,0,3.1)],'#f3dfc7');
    box(.02,1.35,1.38,.07,2.1,1.25,['#fff6e8','#fff6e8','#d9f0f2']);
    box(.03,2.35,1.38,.08,.08,1.25,['#fffaf0','#fffaf0','#fffaf0']);
    for(let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++) {let tint=(x+y)%2?'#d5a578':'#dfb589';polygon([point(x,y),point(x+1,y),point(x+1,y+1),point(x,y+1)],tint,'#c6966e');}
    polygon([point(2.05,2.05,.012),point(4.95,2.05,.012),point(4.95,4.95,.012),point(2.05,4.95,.012)],'#f4d5b2');
    polygon([point(2.25,2.25,.015),point(4.75,2.25,.015),point(4.75,4.75,.015),point(2.25,4.75,.015)],'#eab7a5');
    if(active){let {x,y}=active;polygon([point(x,y,.03),point(x+1,y,.03),point(x+1,y+1,.03),point(x,y+1,.03)],'rgba(255,247,161,.65)','#fff9d1');}
    if(treasure){const {x,y}=treasure;const pulse=.45+.2*Math.sin(Date.now()/260);polygon([point(x,y,.04),point(x+1,y,.04),point(x+1,y+1,.04),point(x,y+1,.04)],`rgba(255,245,118,${pulse})`,'#fff8bf');const p=point(x+.5,y+.5,.08);ctx.font='bold 32px sans-serif';ctx.textAlign='center';ctx.fillText('✨',p[0],p[1]+9);}
    const pieces=h.placed.slice().sort((a,b)=>(a.x+a.y)-(b.x+b.y));
    let avatarDrawn=false;
    for(const p of pieces){if(!hidden&&!avatarDrawn&&avatar.x+avatar.y<=p.x+p.y){drawAvatar(avatar.x,avatar.y);avatarDrawn=true;}if(hidden&&hidden.x===p.x&&hidden.y===p.y) drawAvatar(p.x,p.y);drawPiece(p);if(hidden&&hidden.x===p.x&&hidden.y===p.y) drawAvatar(p.x,p.y,true);}
    if(!hidden&&!avatarDrawn) drawAvatar(avatar.x,avatar.y);
  }
  function render() {
    if(!dialog) return; const h=normalize(wallet.house);
    dialog.querySelector('.house-gems').textContent='💎 '+wallet.gems;
    dialog.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',on);});
    dialog.querySelector('.house-panel-intro').textContent=tab==='shop'?'마음에 드는 물건을 보석으로 사 보세요!':'물건을 고른 다음 놓을 바닥 칸을 눌러 주세요!';
    const list=dialog.querySelector('.house-items');list.replaceChildren();
    for(const [id,item] of Object.entries(ITEMS)) {
      if(tab==='inventory' && !h.inventory[id]) continue;
      const card=el('div','house-item'); const icon=el('div','house-item-icon',item.icon);const info=el('div','house-item-info');info.append(el('strong','',item.name),el('small','',tab==='shop'?'💎 '+item.price:'보유 '+h.inventory[id]+'개'));card.append(icon,info);
      const action=button(tab==='shop'?'구매':selected===id?'선택됨':'선택',()=>{if(tab==='inventory'){selected=id;mode='place';message=item.name+' · 놓을 칸을 골라 주세요.';render();}else mutate((house,current)=>{if(current.gems<item.price)return '보석이 부족해요.';if((house.inventory[id]||0)>=999)return '보관함이 가득 찼어요.';current.gems-=item.price;house.inventory[id]=(house.inventory[id]||0)+1;selected=id;return '보관함에 담았어요! · '+item.name;});},'house-item-button');card.append(action);list.append(card);
    }
    if(!list.children.length)list.append(el('p','house-empty','보관함이 비었어요. 상점에서 물건을 골라 보세요!'));
    let piece=active && h.placed.find(p=>p.x===active.x&&p.y===active.y);const actions=dialog.querySelector('.house-actions');actions.replaceChildren();
    if(hidden){actions.append(button('🚪 밖으로 나오기',()=>{hidden=null;treasure=null;const free=[];for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(!h.placed.some(p=>p.x===x&&p.y===y))free.push({x,y});if(free.length)avatar=free.sort((a,b)=>Math.abs(a.x-avatar.x)+Math.abs(a.y-avatar.y)-Math.abs(b.x-avatar.x)-Math.abs(b.y-avatar.y))[0];message='밖으로 나왔어요!';render();}));}
    else if(piece){actions.append(button('🙈 숨기',()=>{hidden={...active};avatar={...active};avatarMove=false;const allowance=1+(wallet.wins||0)+Math.floor((wallet.jumpBest||0)/50);if(h.rewards<allowance){const empty=[];for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(!h.placed.some(p=>p.x===x&&p.y===y))empty.push({x,y});treasure=empty.length?empty[Math.floor(Math.random()*empty.length)]:null;message=treasure?`꼭꼭 숨었어요! 가로 ${treasure.x+1}, 세로 ${treasure.y+1}에 있는 반짝이는 칸을 눌러 보세요!`:'빈 칸을 만들어 보물을 찾아보세요!';}else{treasure=null;message='꼭꼭 숨었어요! 새 승리 또는 점프 최고 기록 50점마다 보물이 다시 열려요.';}render();}),button('↗ 이동',()=>{mode='move';message='옮길 빈 칸을 골라 주세요.';render();}),button('↻ 회전',()=>mutate(house=>{const p=house.placed.find(p=>p.x===active.x&&p.y===active.y);if(!p)return '가구를 다시 선택해 주세요.';p.rotation=(p.rotation+1)%4;return '방향을 바꿨어요!';})),button('▣ 보관',()=>mutate(house=>{const i=house.placed.findIndex(p=>p.x===active.x&&p.y===active.y);if(i<0)return '가구를 다시 선택해 주세요.';const p=house.placed[i];if((house.inventory[p.type]||0)>=999)return '보관함이 가득 찼어요!';house.placed.splice(i,1);house.inventory[p.type]=(house.inventory[p.type]||0)+1;selected=p.type;active=null;mode='place';return '보관함에 넣었어요!';})));}
    if(!hidden && !piece) actions.append(button('🚶 캐릭터 이동',()=>{avatarMove=true;selected=null;message='캐릭터가 갈 빈 칸을 눌러 주세요!';render();}));
    dialog.querySelector('.house-status').textContent=message || '처음 받은 침대와 화분으로 집을 꾸며 보세요.';draw(h);
  }
  window.addEventListener('storage',()=>{if(dialog?.open){wallet=readWallet()??wallet;render();}});
  window.House={normalize,open(){if(!dialog)initialize();wallet=readWallet()??wallet;selected=null;active=null;hidden=null;treasure=null;avatar={x:5,y:5};avatarMove=false;mode='place';tab='inventory';message='';render();if(!dialog.open)dialog.showModal();if(!animationFrame){const tick=()=>{if(!dialog.open){animationFrame=0;return;}if(treasure)draw(normalize(wallet.house));animationFrame=requestAnimationFrame(tick);};animationFrame=requestAnimationFrame(tick);}}};
})();
