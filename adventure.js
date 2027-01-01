(() => {
  "use strict";
  const panel = document.createElement("dialog");
  panel.id = "adventure";
  panel.className = "shop-dialog";
  panel.setAttribute("aria-labelledby","advTitle");
  panel.innerHTML = `
    <div class="shop-heading"><h2 id="advTitle"></h2><button class="flat" id="advClose">닫기</button></div>
    <div id="advProgress"></div>
    <div id="advStage">
      <canvas id="advPreview" tabindex="0" aria-label="손가락으로 돌려 보기"></canvas>
      <button id="advRotate" class="flat">↻ 돌리기</button>
    </div>
    <nav id="petGroups" aria-label="펫 종류" hidden></nav>
    <div id="advList"></div>
    <div id="petTeam" hidden></div>
    <div id="advDetails" aria-live="polite"></div>
    <div id="advActions"></div>
    <section id="advFiles" hidden>
      <h3>이 기기에서 저장</h3>
      <p>캐릭터와 옷, 보석, 장비, 집과 펫, 승수와 최고 점수를 한 파일에 담아요. 파일 앱에 저장하거나 다른 기기로 보내 주세요.</p>
      <div class="adv-file-actions"><button class="pixel" id="advExport">파일 저장</button><button class="flat" id="advShare">공유하기</button></div>
      <h3>다른 기기에서 이어 하기</h3>
      <p>저장한 파일을 골라 기록을 확인해 보세요. 불러오기 전에 지금 기록을 파일로 저장해 두면 다시 돌아올 수 있어요.</p>
      <input type="file" id="advFile" accept=".json,application/json" aria-label="게임 기록 파일 고르기">
      <p id="advFileStatus" role="status"></p>
      <button class="pixel" id="advImport" hidden>이 기기 기록을 바꾸고 이어 하기</button>
    </section>`;
  document.body.append(panel);
  const view = new Voxel3D.View($("advPreview"),{yaw:.36,pitch:.12,onChange:draw});
  let page,selected,frame,lastFrame=0;
  const titles = {pets:"펫 키우기",book:"몬스터 도감",legend:"레벨과 전설 장비",files:"기록 옮기기"};
  const model = ()=>voxelPlayer(avatarProfile.colors || avatarDefault);
  const owned = id=>Object.hasOwn(wallet.pets,id);
  const groups = [...new Set(Object.values(petTypes).map(p=>p.group))];
  const stages = ["","알","아기","청소년","어른"];

  function draw(now=performance.now()) {
    if (!panel.open || page==="files") return;
    const opts = {now:typeof now==="number"?now:performance.now(),motion:!reducedMotion.matches};
    if (page==="book") {
      if (!wallet.defeated.includes(selected)) return;
      VoxelScenes.specimen(view,{...opts,world:selected,monster:voxelMonsters[worlds[selected].sprite]});
    } else {
      const pair = companionData();
      if (page==="pets" && !partyMembers(wallet).includes(selected)) {
        pair.followers = [];
        pair.petKind = selected;
        pair.pet = owned(selected) ? petStage(wallet.pets[selected]) : 2;
        pair.riding = false;
      } else if (page==="legend") pair.legendary = selected;
      VoxelScenes.companion(view,{...opts,...pair,player:model()});
    }
  }
  function tick(now) {
    if (!panel.open || page==="files" || reducedMotion.matches) return;
    if (now-lastFrame>=50) {draw(now);lastFrame=now;}
    frame=requestAnimationFrame(tick);
  }
  function button(target,text,fn,style="flat") {
    const b=document.createElement("button");
    b.type="button"; b.className=style; b.textContent=text;
    b.addEventListener("click",fn); $(target).append(b);
    return b;
  }
  function pick(id,title,detail,locked=false) {
    const b=button("advList",title,()=>{selected=id;refresh();});
    const caption=document.createElement("small");
    caption.textContent=detail;
    b.append(caption);
    b.setAttribute("aria-pressed",String(selected===id));
    b.classList.toggle("adv-locked",locked);
    return b;
  }

  function showPets(progress,detail) {
    const id=selected, type=petTypes[id], stage=petStage(wallet.pets[id]);
    const active=wallet.activePet===id, team=partyMembers(wallet), together=team.includes(id);
    const price=owned(id) || type.available(wallet) ? 0 : type.price || 0;
    const locked=!owned(id) && !type.available(wallet) && !price;
    const next=petThresholds[stage];
    const state=owned(id) ? stages[stage]+(next ? " · 성장 "+wallet.pets[id]+"/"+next : " · 성장 완료")
      : locked ? type.goal : price ? "보석 "+price+"개 · 보유 "+wallet.gems+"개" : type.flying ? "무료로 알을 받을 수 있어요!" : "바로 데려올 수 있어요!";
    progress.textContent=type.name+" · "+state;
    $("petTeam").textContent=team.length ? "함께 모험 중 "+team.length+"마리 · 대표 "+petTypes[wallet.activePet].name : "여러 마리를 함께 데려갈 수 있어요!";
    $("petGroups").replaceChildren();
    for (const group of groups) {
      const ids=Object.keys(petTypes).filter(kind=>petTypes[kind].group===group);
      const tab=button("petGroups",group,()=>{
        selected=ids.includes(wallet.activePet) ? wallet.activePet : ids[0];
        refresh();
      });
      tab.setAttribute("aria-pressed",String(group===type.group));
      const count=document.createElement("small");
      count.textContent=ids.filter(owned).length+"/"+ids.length;
      tab.append(count);
      if (group!==type.group) continue;
      for (const kind of ids) {
        const p=petTypes[kind];
        const status=kind===wallet.activePet ? "대표 펫" : team.includes(kind) ? "동행 중" :
          owned(kind) ? "쉬는 중" : p.available(wallet) ? "데려오기" : p.price ? "보석 "+p.price+"개" : "잠김";
        const card=pick(kind,p.name,status,status==="잠김");
        if (p.price && !owned(kind) && !p.available(wallet)) card.querySelector("small").className="pet-price";
        card.dataset.pet=kind;
        if (team.includes(kind)) card.classList.add("with-player");
        const c=document.createElement("canvas");
        c.setAttribute("aria-hidden","true");
        card.prepend(c);
        const pitch=["ladybug","beetle"].includes(kind) ? .5 : kind==="bee" ? .33 : .12;
        VoxelScenes.petPortrait(new Voxel3D.View(c,{yaw:kind==="bee" ? .72 : .08,pitch}),kind);
      }
    }
    const skill=hasWingWind(id) ? "날개 바람으로 한 번 더 이어요." : "대표로 정하면 한방 단어를 막아 줘요.";
    detail.textContent=(stage===1 ? "부화 후 " : "")+skill+" 혼자 하는 배틀에서 펫 기술은 한 판에 총 한 번이에요.";
    if (locked) {
      if (id==="dragon") detail.textContent="던전 드래곤을 이기면 아직 없는 펫 중 한 마리를 무작위로 받아요. "+detail.textContent;
      return;
    }
    if (price && type.goal) detail.textContent=type.goal+" 달성 시 무료로 데려올 수 있어요. "+detail.textContent;
    if (stage===1 || (!stage && type.flying)) detail.textContent+=" 머리 위 알은 배틀 1승이나 점프 3번으로 부화해요.";
    else if (stage<4) detail.textContent+=" 동행하는 펫은 배틀 1승에 3점, 점프 1번에 1점씩 자라요.";
    if (type.flying && stage<4) detail.textContent+=" 다 자라면 타고 날 수 있어요.";
    if (!together) {
      const action=price>wallet.gems ? "보석 "+(price-wallet.gems)+"개가 더 필요해요" :
        price ? "보석 "+price+"개로 "+(type.flying ? "알 사기" : "데려오기") : owned(id) ? "함께 모험하기" : type.flying ? "알 데려오기" : "무료로 데려오기";
      button("advActions",action,()=>changeWallet(w=>{
        if (partyMembers(w).includes(id)) return;
        if (!Object.hasOwn(w.pets,id)) {
          const cost=type.available(w) ? 0 : type.price;
          if (cost==null || cost>price || w.gems<cost) return;
          w.gems-=cost;
          w.pets[id]=type.flying ? 0 : 3;
        }
        if (w.activePet) w.companions.push(id);
        else leadPet(w,id);
      }),"pixel").disabled=price>wallet.gems;
      return;
    }
    if (!active) button("advActions","대표로 정하기",()=>changeWallet(w=>{
      if (w.companions.includes(id)) leadPet(w,id);
    }),"pixel");
    else if (type.flying && stage===4) button("advActions",wallet.riding?"등에서 내리기":"등에 타고 날기",()=>changeWallet(w=>{
      if (w.activePet===id) w.riding=!w.riding;
    }),"pixel");
    button("advActions","집에서 쉬게 하기",()=>changeWallet(w=>{
      if (w.activePet===id) {
        w.activePet=w.companions.shift() || "";
        w.riding=false;
      } else w.companions=w.companions.filter(kind=>kind!==id);
    }));
  }
  function refresh() {
    if (!panel.open || page==="files") return;
    const progress=$("advProgress"), detail=$("advDetails");
    $("advList").replaceChildren(); $("advActions").replaceChildren();
    $("advStage").hidden=false;
    if (page==="pets") {
      showPets(progress,detail);
    } else if (page==="book") {
      const found=wallet.defeated.includes(selected);
      progress.textContent="발견한 몬스터 "+wallet.defeated.length+" / "+worlds.length;
      $("advStage").hidden=!found;
      worlds.forEach((w,i)=>pick(i,wallet.defeated.includes(i)?w.monster:"? ? ?",w.name,!wallet.defeated.includes(i)));
      detail.textContent=found ? worlds[selected].name+"에서 "+worlds[selected].monster+" 격파! 손가락으로 돌려 보세요." :
        worlds[selected].name+"에서 직접 이기면 도감에 나타나요. "+(selected===portalStage ? "던전 드래곤을 물리치면 포털이 열려요." : "");
    } else {
      const lv=playerLevel(wallet.wins);
      progress.textContent="레벨 "+lv+" · 누적 "+wallet.wins+"승 · 다음 레벨까지 "+(3-wallet.wins%3)+"승";
      for (const [id,item] of Object.entries(legends)) pick(id,item.name,wallet.legendary===id ? "장착 중" : "레벨 "+item.level+(lv>=item.level?" · 획득":" 해금"),lv<item.level);
      const gear=legends[selected];
      const needed=(gear.level-wallet.levelBase)*3-wallet.wins;
      detail.textContent=needed>0 ? gear.name+" 미리 보기 · "+needed+"승만 더 하면 받을 수 있어요!" : "한 번 얻은 전설 장비는 언제든 다시 쓸 수 있어요.";
      if (needed<=0) {
        const id=selected;
        button("advActions",wallet.legendary===id?"장비 벗기":"장착하기",()=>changeWallet(w=>{
          if (playerLevel(w.wins)>=legends[id].level) w.legendary=w.legendary===id ? "" : id;
        }),"pixel");
      }
    }
    draw();
  }
  function open(tab) {
    wallet=readWallet()??wallet;
    page=tab;
    selected=tab==="pets" ? wallet.activePet || "cat" : tab==="book" ? wallet.defeated.at(-1) ?? 0 : wallet.legendary || "sky";
    $("word").blur();$("jumpInput").blur();stopVoice();
    $("advTitle").textContent=titles[tab];
    $("advFiles").hidden=tab!=="files";
    $("petGroups").hidden=$("petTeam").hidden=tab!=="pets";
    panel.dataset.page=tab;
    panel.insertBefore($("advActions"),$(tab==="pets" ? "advDetails" : "advFiles"));
    for(const id of ["advStage","advProgress","advList","advDetails","advActions"]) $(id).hidden=tab==="files";
    $("advFile").value=""; $("advFileStatus").textContent="";$("advImport").hidden=true;
    $("advList").dataset.page=tab;
    panel.showModal();panel.scrollTop=0;
    view.setAngle(.36,.12);
    refresh();
    cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
  }
  $("myPets").onclick=()=>open("pets");
  $("myHouse").onclick=()=>House.open();
  $("myBook").onclick=()=>open("book");
  $("myLegend").onclick=$("levelBadge").onclick=()=>open("legend");
  $("travelSave").onclick=()=>open("files");
  $("advClose").onclick=()=>panel.close();
  panel.addEventListener("close",()=>cancelAnimationFrame(frame));
  $("advRotate").onclick=()=>view.setAngle(view.yaw+Math.PI/4,view.pitch);
  $("enterPortal").onclick=()=>changeWallet(w=>{
    if(!w.defeated.includes(dungeonStage)) return;
    w.battleBackground=portalStage;
    round=null;showMatch(false);showGameMenu("battle");
  });
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) scheduleJumpVoxel();});
  window.Adventure={refresh};

  // Keep room links, login state and other browser data out of portable saves.
  function backup() {
    const {profile,library}=readAvatarState();
    const data={format:"dalli-journey-1",wallet:readWallet()??wallet,avatar:{...profile,library}};
    return new File([JSON.stringify(data)],"끝말잇기-"+data.wallet.wins+"승-"+Date.now()+".json",{type:"application/json"});
  }
  $("advExport").onclick=()=>{
    const file=backup(),a=document.createElement("a");
    a.href=URL.createObjectURL(file);a.download=file.name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  };
  $("resetGame").onclick=()=>{
    $("resetError").hidden=true;
    $("resetDialog").showModal();
  };
  $("resetCancel").onclick=()=>$("resetDialog").close();
  $("resetBackup").onclick=()=>$("advExport").click();
  $("resetConfirm").onclick=async()=>{
    const reset=()=>{
      for (const key of [legacyGemKey,avatarKey,walletKey]) localStorage.removeItem(key);
      window.Multiplayer?.leave(false);
      location.reload();
    };
    $("resetConfirm").disabled=true;
    try {
      if (navigator.locks) await navigator.locks.request(legacyGemKey,reset);
      else reset();
    } catch {
      $("resetError").textContent="초기화를 마치지 못했어요. 이 기기의 저장 설정을 확인해 주세요.";
      $("resetError").hidden=false;
      $("resetConfirm").disabled=false;
    }
  };
  $("advShare").hidden=!navigator.canShare?.({files:[new File(["{}"],"save.json",{type:"application/json"})]});
  $("advShare").onclick=async()=>{
    try {await navigator.share({files:[backup()],title:"끝말잇기 기록"});}
    catch (e) {if (e.name!=="AbortError") $("advFileStatus").textContent="‘파일 저장’을 눌러 파일 앱에 저장해 주세요.";}
  };
  let pending;
  $("advFile").onchange=async event=>{
    pending=null;
    $("advImport").hidden=true;
    const file=event.target.files[0];
    if (!file) return;
    try {
      if (file.size>10*1024*1024) throw Error();
      const data=JSON.parse(await file.text());
      if (event.target.files[0]!==file) return;
      if (data.format!=="dalli-journey-1" || !Array.isArray(data.avatar?.library) ||
          !["wins","gems","jumpBest"].every(key=>Number.isSafeInteger(data.wallet?.[key])&&data.wallet[key]>=0) ||
          !Array.isArray(data.wallet.defeated) || !data.wallet.pets ||
          ![data.avatar,...data.avatar.library].every(a=>a && typeof a.name==="string" && (a.colors===null || validAvatarColors(a.colors)))) throw Error();
      const w=normalizeWallet(data.wallet);
      const profile=decodeAvatar(data.avatar);
      const library=data.avatar.library.map(decodeAvatar).filter(e=>e.id&&e.name);
      pending={wallet:w,avatar:{...profile,library}};
      $("advFileStatus").textContent="불러올 기록 · "+(profile.name||"플레이어")+" · "+w.wins+"승 · 보석 "+w.gems+"개 · 펫 "+Object.keys(w.pets).length+"마리. 현재 "+wallet.wins+"승 기록이 이 파일의 기록으로 바뀌어요.";
      $("advImport").hidden=false;
    } catch {
      $("advFileStatus").textContent="게임 기록을 읽을 수 없어요. 끝말잇기에서 저장한 파일을 다시 골라 주세요.";
    }
  };
  $("advImport").onclick=()=>{
    if (!pending) return;
    const saved=pending;
    const restore=()=>{
      let previous;
      try {
        saved.wallet.legacy=gemAmount(Number(localStorage.getItem(legacyGemKey)));
        previous=localStorage.getItem(avatarKey);
        localStorage.setItem(avatarKey,JSON.stringify(saved.avatar));
        try {localStorage.setItem(walletKey,JSON.stringify(saved.wallet));}
        catch(e) {
          if(previous===null) localStorage.removeItem(avatarKey);
          else localStorage.setItem(avatarKey,previous);
          throw e;
        }
        wallet=readWallet();
        ({profile:avatarProfile,library:avatarLibrary}=readAvatarState());
        showAvatar();showWallet();paintTerrain(battleBackgroundIndex());
        pending=null;$("advImport").hidden=true;
        $("advFileStatus").textContent="기록을 불러왔어요! 누적 "+wallet.wins+"승 · 보석 "+wallet.gems+"개";
      } catch {
        $("advFileStatus").textContent="기록을 불러오지 못했어요. 저장 공간을 확인해 주세요.";
      }
    };
    if (navigator.locks) navigator.locks.request(legacyGemKey,restore);
    else restore();
  };

  // Four small pixel-art signs for the home menu.
  const signs={
    myPets:["..aa......aa..","..aba....aba..","..acaaaaaaca..",".acccccccccca.",".acaccddccaca.",".aaededdedeaa.",".aaedbddbdeaa.","..addebbdedda..","...adddddda...","....aaaaaa...."],
    myHouse:["......aa......",".....abba..aa.","....abccba.ca.","...abccccbaca.","..abccccccba..",".abccccccccba.","abaaaaaaaaaaba","..adddeeddda..","..adffeadfda..","..adffeadfda..","..adddeaddda..","..aaaaaaaaaa.."],
    myBook:[".aaaaa..aaaaa.","abccccaaeeeeea","abcdccaeedeeea","abccccaeedeeea","abcdddaeeeeeea","abccccaeedddea","abcdddaeeeeeea","abccccaeedeeea","abaaaaaaeeeeea","aaafffaafffaaa","...aaaaaaaa..."],
    myLegend:["..b........b..",".bcb..bb..bcb.",".bddbbccbbddb.",".beeddccddeeb.","..beddddddeb..","..bdddfffddb..","...bdffffdb...","...bdeeeedb...","...bccccccb...","...bbbbbbbb..."]
  };
  const palettes={
    myPets:["#813e24","#ff9a80","#ffb446","#fff0bc","#362733"],
    myHouse:["#713f32","#ffab71","#ee6d4d","#ffe3a1","#9d5b35","#6ed9e4"],
    myBook:["#6b4139","#ea9465","#fff0b1","#a97949","#ffd58a","#7cbdad"],
    myLegend:["","#99552d","#fff6aa","#ffcb45","#eba638","#4ec4e7"]
  };
  for (const [key,rows] of Object.entries(signs)) {
    const c=$(key).querySelector("canvas").getContext("2d");
    rows.forEach((row,y)=>[...row].forEach((v,x)=>{
      if (v===".") return;
      c.fillStyle=palettes[key][v.charCodeAt(0)-97];c.fillRect(x+3,y+3,1,1);
    }));
  }
})();
