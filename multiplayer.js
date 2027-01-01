/* Private invite rooms shared by the Sites and GitHub Pages editions. */
(() => {
  const apiOrigin = location.hostname.endsWith("github.io")
    ? "https://dalli-word-battle.obangti.chatgpt.site"
    : location.origin;
  const storageKey = "dalli-word-battle:friend-room:v1";
  const dialog = $("friendDialog");
  let session = null;
  let inviteMode = "battle";
  let incomingRoom = "";
  let connecting = false;
  let pollTimer = 0;
  let jumpQueue = Promise.resolve();
  let skipTimer = 0;

  const invite = $("battleFriendInvite");
  const coopInvite = invite.cloneNode(false);
  coopInvite.id = "coopInvite";
  coopInvite.textContent = "협동 보스전";
  invite.after(coopInvite);
  new MutationObserver(()=>{ coopInvite.hidden = invite.hidden; })
    .observe(invite,{attributes:true,attributeFilter:["hidden"]});
  $("friendStatus").insertAdjacentHTML("afterend", `
    <p id="coopRules" hidden>방장 → 보스 → 친구 → 보스 순서로 명사를 이어요. 친구가 여럿이면 입장 순서대로 돌아가요. 일반 단어로 보스 체력을 1, 한방 단어로 3 깎아요. 첫 단어는 보스가 이을 수 있어야 해요. 한방 뒤에는 새로 시작해요. 넘기면 팀 하트가 1개 줄어요. 1분 뒤에는 친구도 대신 넘길 수 있어요.</p>`);
  $("duel").insertAdjacentHTML("beforeend", `
    <div id="coopHud" hidden>
      <span id="coopHealth"></span><span id="coopLives"></span>
      <progress id="coopBar" aria-label="거대 보스 체력"></progress>
    </div>`);
  $("giveUp").insertAdjacentHTML("beforebegin", '<button type="button" class="flat" id="coopPass" hidden>넘기기 ♥−1</button>');

  function initialProfile() {
    return {
      name: avatarProfile.name || "플레이어",
      colors: avatarProfile.colors,
      faces: avatarProfile.faces,
      extras: avatarProfile.extras,
      outfit: avatarProfile.outfit
    };
  }

  async function request(path, body, token) {
    const headers = {Accept: "application/json"};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(apiOrigin + "/api/multi/rooms" + path, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "친구 방에 연결할 수 없어요.");
      error.status = response.status;
      error.room = data.room;
      throw error;
    }
    return data;
  }

  function persist() {
    try {
      if (session) sessionStorage.setItem(storageKey, JSON.stringify({
        id: session.room.id, token: session.token, playerId: session.playerId
      }));
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }

  function inviteLink(id) {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("friend",id);
    if (session?.room.coop) url.searchParams.set("coop","1");
    return url.href;
  }

  function shareText() {
    return (session?.room.coop ? "달리 끝말잇기에서 같이 보스를 물리쳐요! " : "달리 끝말잇기에서 함께 놀아요! ") + $("friendLink").value;
  }

  // Encode the same public invitation as the share buttons, locally and once per room.
  function drawInviteCode(url) {
    const canvas=$("friendQr"), box=$("friendQrBox");
    if (!url || typeof qrcode!=="function") {
      box.hidden=true;
      canvas.width=0;
      delete canvas.dataset.url;
      return;
    }
    if (canvas.dataset.url===url) return;
    const code=qrcode(0,"M");
    code.addData(url);
    code.make();
    const size=code.getModuleCount(), cell=8;
    canvas.width=canvas.height=(size+8)*cell;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#101810";
    for (let row=0;row<size;row++) for (let col=0;col<size;col++) {
      if (code.isDark(row,col)) ctx.fillRect((col+4)*cell,(row+4)*cell,cell,cell);
    }
    canvas.dataset.url=url;
    box.hidden=false;
  }

  function playerName(room,player) {
    if (!player) return "친구";
    const name = player.profile.name || "플레이어";
    return name === "플레이어" ? "플레이어 " + (room.players.indexOf(player)+1) : name;
  }

  function renderLobby(room) {
    const group = Boolean(room?.groupBattle && room.status === "waiting");
    const lobby = $("friendLobby");
    const startButton = $("friendStart");
    lobby.hidden = !group;
    startButton.hidden = !group || room.players[0].id !== session.playerId;
    if (!group) return;
    startButton.disabled = room.players.length < 2 || session.busy;
    lobby.replaceChildren();
    for (let index=0;index<room.maxPlayers;index++) {
      const player = room.players[index];
      const slot = document.createElement("li");
      slot.dataset.empty = String(!player);
      const name = document.createElement("span");
      const label = document.createElement("small");
      name.textContent = player ? playerName(room,player) : "빈자리";
      label.textContent = index===0 ? "방장 · 첫 차례" : (index+1)+"번째 차례";
      if (player?.id === session.playerId) label.textContent += " · 나";
      slot.append(name,label);
      lobby.append(slot);
    }
  }

  function renderDialog() {
    const room = session?.room;
    const coop = room ? room.coop : inviteMode === "coop";
    const waiting = room?.mode === "battle" && room.status === "waiting";
    invite.disabled = Boolean(waiting && coop);
    coopInvite.disabled = Boolean(waiting && !coop);
    $("coopRules").hidden = !coop;
    $("friendTitle").textContent = coop ? "협동 보스전" : room
      ? (room.mode === "jump" ? "점프 월드 친구 방" : "끝말잇기 친구 방")
      : incomingRoom ? "친구의 초대" : "친구 초대";
    $("friendCreate").hidden = Boolean(room || incomingRoom || connecting);
    $("friendJoin").hidden = Boolean(room || !incomingRoom || connecting);
    $("friendLeave").hidden = !room;
    $("friendShareArea").hidden = !room || room.status !== "waiting" ||
      (room.groupBattle && room.players.length >= room.maxPlayers);
    const link=$("friendShareArea").hidden ? "" : inviteLink(room.id);
    $("friendLink").value=link;
    drawInviteCode(link);
    renderLobby(room);
    if (room?.status === "waiting") {
      $("friendStatus").textContent = room.groupBattle
        ? (room.players.length + "/" + room.maxPlayers + "명 · " +
          (room.players[0].id === session.playerId ? "친구를 초대하고 시작 버튼을 눌러 주세요." : "방장이 시작할 때까지 기다려 주세요."))
        : "친구에게 초대 링크를 보내 주세요. 친구가 들어오면 바로 시작해요!";
      const message = encodeURIComponent(shareText());
      const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      $("friendSms").href = "sms:" + (apple ? "?&body=" : "?body=") + message;
      $("friendLine").href = "https://line.me/R/msg/text/?" + message;
    } else if (room?.status === "playing") {
      $("friendStatus").textContent = "친구와 연결됐어요.";
    } else if (room?.status === "finished") {
      $("friendStatus").textContent = "친구와의 게임이 끝났어요.";
    } else {
      $("friendStatus").textContent = connecting ? "친구 방에 연결 중…" :
        incomingRoom ? "초대받은 방에 들어갈까요?" : "방을 만들고 친구에게 초대 링크를 보내 주세요.";
    }
    $("battleFriendInvite").textContent = waiting && !coop ? "친구 기다리는 중" : "친구 초대";
    coopInvite.textContent = coop && waiting ? "협동 방 대기 중" : "협동 보스전";
    $("jumpFriendInvite").textContent = room?.mode === "jump" && room.status !== "finished" ? "친구 방" : "친구 초대";
  }

  function openInvite(mode) {
    if (connecting) return;
    const current = session?.room.coop ? "coop" : session?.room.mode;
    if (session && (current !== mode || session.room.status === "finished")) leave();
    inviteMode = mode;
    incomingRoom = "";
    renderDialog();
    if (!dialog.open) dialog.showModal();
    if (!session && !connecting) connect(false);
  }

  async function connect(join) {
    if (connecting) return;
    connecting = true;
    renderDialog();
    try {
      const data = await request(join ? "/" + encodeURIComponent(incomingRoom) + "/join" : "", {
        mode: inviteMode === "coop" ? "battle" : inviteMode, language: inviteMode === "jump" ? "ko" : selectedLanguage,
        groupBattle: inviteMode !== "jump", coop: inviteMode === "coop",
        profile: initialProfile()
      });
      session = {...data, started:false, busy:false};
      incomingRoom = "";
      persist();
      if (join) {
        const url = new URL(location.href);
        url.searchParams.delete("friend");
        url.searchParams.delete("coop");
        history.replaceState(null,"",url);
      }
      applyRoom(data.room);
      schedulePoll();
    } catch (error) {
      $("friendStatus").textContent = error.message;
    } finally {
      connecting = false;
      const failed = !session && $("friendStatus").textContent !== "친구 방에 연결 중…"
        ? $("friendStatus").textContent : "";
      renderDialog();
      if (failed) $("friendStatus").textContent = failed;
    }
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    if (!session || session.room.status === "finished") return;
    pollTimer = setTimeout(poll, document.hidden ? 6000 : session.room.status === "waiting" ? 1800 : 900);
  }

  async function poll() {
    const active = session;
    if (!active) return;
    try {
      const data = await request("/" + active.room.id, undefined, active.token);
      if (session === active) applyRoom(data.room);
    } catch (error) {
      if (session !== active) return;
      if ([401,403,404,410].includes(error.status)) {
        if (round?.multiplayer) {
          round.state = "finished";
          setLocks(true);
          status("친구 방이 닫혔어요. 난이도 선택에서 새 방을 만들 수 있어요.");
        }
        leave(false);
        $("friendStatus").textContent = error.message;
      } else if (dialog.open) {
        $("friendStatus").textContent = "연결을 다시 시도하고 있어요…";
      }
    } finally {
      if (session === active) schedulePoll();
    }
  }

  function opponent(room) {
    return room.players.find(player => player.id !== session?.playerId);
  }

  function enterRoom(room) {
    if (session.started) return;
    session.started = true;
    if (dialog.open) dialog.close();
    if ($("avatarEditor").open) $("avatarEditor").close();
    if ($("worldMap").open) $("worldMap").close();
    if (room.mode === "battle") {
      jumpRun?.animations.forEach(animation => animation.cancel());
      jumpRun = null;
      selectedLanguage = room.language;
      showGameMenu("battle");
      start("normal","player",true);
      round.coop = Boolean(room.coop);
      $("mode").textContent = (room.coop ? "협동 보스전 · " : "친구 배틀 · ") + (room.language === "en" ? "English" : "한국어");
      $("back").textContent = "방 나가기";
    } else {
      if (round) {
        clearTimeout(timer);
        stopVoice();
        round = null;
        showMatch(false);
      }
      showGameMenu("jump-play");
      startJump(room.starter || "비행기");
      const mine = room.players.find(player => player.id === session.playerId);
      if (mine?.score) {
        jumpRun.score = mine.score;
        jumpRun.position = mine.position;
        if (mine.nextWord) jumpRun.word = mine.nextWord;
        jumpRun.used = new Set([jumpRun.word]);
        showJumpTrack();
      }
      $("jumpRestart").hidden = true;
      $("jumpTitle").textContent = "친구와 점프 월드";
    }
  }

  function applyRoom(room) {
    if (!session || room.id !== session.room.id || room.revision < session.room.revision ||
        (session.started && room.revision === session.room.revision)) return;
    session.room = room;
    persist();
    renderDialog();
    if (room.status === "waiting") {
      if (room.groupBattle && $("menu").hidden) showGameMenu("battle");
      return;
    }
    if (!session.started && room.status === "finished" && !room.history.length && !room.winner && !room.maxBossHP) {
      leave(false);
      if (dialog.open) {
        $("friendStatus").textContent = "방장이 친구 방을 닫았어요.";
        $("friendCreate").hidden = false;
      }
      return;
    }
    enterRoom(room);
    if (room.mode === "battle") renderBattle(room);
    else renderJump(room);
  }

  function renderGroup(room) {
    const roster = $("battleRoster");
    $("duel").dataset.group = "true";
    roster.hidden = false;
    roster.style.setProperty("--players",room.players.length);
    roster.replaceChildren();
    round.participants = room.players.map(player=>{
      const profile = player.profile;
      const member = document.createElement("div");
      const name = document.createElement("b");
      const word = document.createElement("small");
      const turn = room.turn === player.id;
      const won = room.coop ? room.winner === "team" && !player.left : room.winner === player.id;
      const mine = session.playerId === player.id;
      member.className = "battle-member";
      member.dataset.turn = String(turn);
      member.dataset.won = String(won);
      member.dataset.left = String(Boolean(player.left));
      name.textContent = playerName(room,player) + (mine ? " (나)" : "");
      word.textContent = player.left ? "퇴장" : won ? "승리!" : turn ? "내 차례" : player.word || "—";
      if (turn && !mine) word.textContent = "차례";
      member.title = name.textContent + (player.word ? " · " + player.word : "");
      member.setAttribute("aria-label", name.textContent + " " + word.textContent);
      if (turn) member.setAttribute("aria-current","step");
      member.append(name,word);
      roster.append(member);
      return {id:player.id,avatar:dressedAvatar(profile.colors || avatarDefault,profile.faces,profile.outfit,profile.extras),
        active:!player.left,turn,won,mine};
    });
  }

  function nextActive(room, id) {
    const index = room.players.findIndex(player=>player.id===id);
    for (let step=1;step<room.players.length;step++) {
      const next = room.players[(index+step)%room.players.length];
      if (!next.left) return next.id;
    }
    return null;
  }

  function renderCoop(room) {
    if (round.lives > room.lives && room.history.length === round.used.size) {
      round.attack = {who:"cpu",letter:"♥",time:performance.now(),boss:true};
      round.attackTargetId = round.lastTurn;
    }
    round.lastTurn = room.turn;
    round.bossHP = room.bossHP;
    round.maxBossHP = room.maxBossHP;
    round.lives = room.lives;
    $("coopHud").hidden = false;
    $("coopHealth").textContent = "거대 보스 " + room.bossHP + "/" + room.maxBossHP;
    $("coopBar").max = room.maxBossHP;
    $("coopBar").value = room.bossHP;
    $("coopLives").textContent = "팀 " + "♥".repeat(room.lives) + "♡".repeat(3-room.lives);
    clearTimeout(skipTimer);
    const pass = $("coopPass");
    const mine = room.turn === session.playerId;
    pass.hidden = room.status !== "playing";
    pass.disabled = session.busy || round.bossPending || (!mine && Date.now() < room.skipAt);
    pass.textContent = mine ? "넘기기 ♥−1" : "친구 넘기기 ♥−1";
    if (!mine && !pass.hidden && Date.now() < room.skipAt) {
      skipTimer = setTimeout(()=>renderCoop(room),room.skipAt-Date.now()+100);
    }
  }

  function renderBattle(room) {
    if (!round?.multiplayer) return;
    const entries=room.history.slice(round.used.size);
    const pending=room.coop && room.status==="playing" && entries.length===2 && entries[1].playerId==="boss";
    round.bossPending=!!pending;
    const friend = opponent(room);
    if (room.groupBattle) renderGroup(pending ? {...room,turn:null} : room);
    else if (friend) {
      $("cpuName").textContent = playerName(room,friend);
      round.friendProfile = friend.profile;
    }
    if (room.coop) renderCoop(room);
    if (pending) entries.pop();
    for (const entry of entries) {
      const mine = entry.playerId === session.playerId;
      const boss = entry.playerId === "boss";
      addWord(entry.word,boss || (!room.coop && !mine) ? "cpu" : "player");
      round.attackPlayerId = entry.playerId;
      round.attackTargetId = room.coop ? entry.targetId : nextActive(room,entry.playerId);
      const speaker = room.players.find(player=>player.id===entry.playerId);
      const label=boss ? "보스" : playerName(room,speaker);
      $("log").lastElementChild.setAttribute("aria-label",label+" "+entry.word);
      if (boss) $("log").lastElementChild.textContent="보스 · "+entry.word;
      if (mine) round.count++;
    }
    if (pending) {
      const match=round;
      round.state="cpu";
      setLocks(true);
      $("prompt").textContent="보스 차례";
      status("보스가 ‘"+round.previous+"’에 이어 대답해요.");
      setTimeout(()=>{
        if (round===match && session?.room===room) renderBattle(room);
      },850);
      return;
    }
    if (room.resetChain) round.previous = "";
    if (room.status === "finished") return finishBattle(room);
    if (room.players.find(player=>player.id===session.playerId)?.left) return exitBattle(false,false);
    const mine = room.turn === session.playerId;
    round.state = mine ? "player" : "cpu";
    if (round.previous) showPrompt(last(round.previous));
    else $("prompt").textContent = "첫 단어를 써 보세요";
    setLocks(!mine || session.busy);
    const current = room.players.find(player=>player.id===room.turn);
    const hit = room.history.at(-1);
    let bonus = "";
    if (room.coop && room.lastPass === room.history.length) bonus = "차례 넘김 · 팀 ♥−1 · ";
    else if (room.coop && room.resetChain && hit?.damage === 3) bonus = "한방 공격! 체력 −3 · ";
    else if (room.coop && hit?.playerId==="boss") bonus="보스의 단어 ‘"+hit.word+"’ · "+(room.resetChain ? "새로 시작해요. " : "");
    status(bonus + (mine ? "지금 단어를 이을 차례예요!" : (playerName(room,current) + " 님 차례예요.")));
  }

  function finishBattle(room) {
    if (!round || round.state === "finished") return;
    stopVoice();
    round.state = "finished";
    const won = room.coop ? room.winner === "team" : room.winner === session.playerId;
    const winner = room.players.find(player=>player.id===room.winner);
    round.winner = room.winner ? (won ? "player" : "cpu") : null;
    round.finishTime = performance.now();
    $("play").hidden = $("tools").hidden = true;
    $("result").hidden = false;
    $("resultTitle").textContent = room.winner ? playerName(room,winner) + " 승리!" : "무승부!";
    $("summary").textContent = room.reason === "resign" ? "친구 배틀이 끝났어요." : "끝말잇기 배틀 · 총 " + room.history.length + "개 단어";
    if (room.coop) {
      $("resultTitle").textContent = won ? "함께 보스를 물리쳤어요!" : room.reason === "lives" ? "팀 하트를 다 썼어요" : "협동 전투 종료";
      $("summary").textContent = room.reason === "resign" ? "두 명 이상이어야 함께 싸울 수 있어요." :
        "우리 팀 단어 " + room.history.filter(entry=>entry.playerId!=="boss").length + "개 · 한방 공격 " + room.history.filter(entry=>entry.damage===3).length + "번";
      round.winner = won ? "player" : "cpu";
    }
    $("gemReward").hidden = $("worldUnlock").hidden = true;
    status("");
    syncMusic();
    if (won && !playSound("victory",.48,.31)) soundEffect([[523,.31,.12,.075],[659,.43,.12,.075],[784,.55,.27,.085]]);
    $("resultTitle").focus();
  }

  function renderJump(room) {
    const friend = opponent(room);
    $("jumpFriendScore").hidden = !friend;
    if (!friend) return;
    $("jumpFriendName").textContent = friend.profile.name || "친구";
    $("jumpFriendPoints").textContent = friend.score + "점 · " + friend.position + "칸";
    scheduleJumpVoxel();
    if (room.status === "finished") {
      jumpMessage("친구와의 점프 월드가 끝났어요. 혼자서 계속 점프할 수 있어요.");
      leave(false);
    }
  }

  async function playWord(pass = false) {
    const active = session;
    if (!active || active.busy || round?.bossPending || active.room.status !== "playing") return;
    if (active.room.turn !== active.playerId && !pass) return;
    const word = normalizeWord($("word").value);
    if (!pass) {
      if (!lexicon.has(word)) return rejectWord("명사 사전에서 찾을 수 없어요. 다른 명사를 써 보세요.");
      if (round.used.has(word)) return rejectWord("이미 나온 단어예요.");
      if (round.previous && !allowedStarts(last(round.previous),round.language).includes(word[0])) return rejectWord("끝 글자로 시작해야 해요.");
      if (!round.previous && !replyCount(word)) return rejectWord("첫 단어는 "+(round.coop ? "보스" : "친구")+"가 이어 갈 수 있는 명사로 골라 주세요.");
    }
    active.busy = true;
    $("coopPass").disabled = true;
    stopVoice();
    setLocks(true);
    status(pass ? "차례를 넘기는 중…" : "친구에게 단어를 보내는 중…");
    try {
      const data = await request("/" + active.room.id + "/action",{type:pass ? "pass" : "word",word,revision:active.room.revision},active.token);
      if (session !== active) return;
      $("word").value = "";
      if (!pass) wordFeedback("right");
      applyRoom(data.room);
    } catch(error) {
      if (session !== active) return;
      if (error.room) applyRoom(error.room);
      rejectWord(error.message);
    } finally {
      active.busy = false;
      if (session === active && round?.state !== "finished") setLocks(round.bossPending || active.room.turn !== active.playerId);
      if (session === active && active.room.coop) renderCoop(active.room);
    }
  }

  function jumpProgress(run, word) {
    const active = session;
    if (active?.room.mode !== "jump" || active.room.status !== "playing") return;
    const update = {type:"jump",score:run.score,position:run.position,word,nextWord:run.word};
    jumpQueue = jumpQueue.catch(()=>{}).then(async()=>{
      if (session !== active) return;
      for (let attempt=0;attempt<3 && session===active;attempt++) {
        if (active.room.players.find(player=>player.id===active.playerId)?.score >= update.score) return;
        try {
          const data = await request("/" + active.room.id + "/action",update,active.token);
          if (session === active) applyRoom(data.room);
          return;
        } catch(error) {
          if (session !== active) return;
          if(error.room) applyRoom(error.room);
          if (attempt===2 || error.status===400) {
            if (active.room.players.find(player=>player.id===active.playerId)?.score >= update.score) return;
            jumpMessage("친구에게 점수를 보내지 못했어요. " + error.message,true);
            return;
          }
          await new Promise(resolve=>setTimeout(resolve,900));
        }
      }
    });
  }

  function jumpFriend(run) {
    if (session?.room.mode !== "jump" || session.room.status !== "playing") return null;
    const friend = opponent(session.room);
    if (!friend) return null;
    const profile = friend.profile;
    return {
      avatar:dressedAvatar(profile.colors || avatarDefault,profile.faces,profile.outfit,profile.extras),
      offset:friend.position - run.position
    };
  }

  async function startGroup() {
    const active = session;
    if (!active?.room.groupBattle || active.busy || active.room.status !== "waiting" ||
        active.room.players[0].id !== active.playerId || active.room.players.length < 2) return;
    active.busy = true;
    renderDialog();
    try {
      const data = await request("/" + active.room.id + "/action",{type:"start"},active.token);
      if (session === active) applyRoom(data.room);
    } catch(error) {
      if (session === active) {
        if (error.room) applyRoom(error.room);
        $("friendStatus").textContent = error.message;
      }
    } finally {
      active.busy = false;
      if (session === active && active.room.status === "waiting") renderLobby(active.room);
      if (session === active && active.room.status === "playing" && round?.multiplayer) {
        setLocks(active.room.turn !== active.playerId);
        if (active.room.coop) renderCoop(active.room);
      }
    }
  }

  async function resign() {
    const active = session;
    if (!active || active.room.status === "finished") return;
    try {
      const data = await request("/" + active.room.id + "/action",{type:"resign"},active.token);
      if (session === active) applyRoom(data.room);
    } catch(error) {
      if (session === active) status(error.message);
    }
  }

  function leave(notify = true) {
    const active = session;
    session = null;
    clearTimeout(pollTimer);
    clearTimeout(skipTimer);
    $("coopHud").hidden = $("coopPass").hidden = true;
    persist();
    $("jumpFriendScore").hidden = true;
    $("jumpRestart").hidden = false;
    if (!$("jumpMenu").hidden) $("jumpTitle").textContent = "점프 월드";
    if (notify && active && active.room.status !== "finished") {
      request("/" + active.room.id + "/action",{type:"resign"},active.token).catch(()=>{});
    }
    renderDialog();
  }

  function exitBattle(replay = false, notify = true) {
    const mode = round?.coop ? "coop" : "battle";
    leave(notify);
    clearTimeout(timer);
    stopVoice();
    round = null;
    syncMusic();
    showMatch(false);
    showGameMenu("battle");
    if (replay) openInvite(mode);
  }

  $("battleFriendInvite").addEventListener("click",()=>openInvite("battle"));
  coopInvite.addEventListener("click",()=>openInvite("coop"));
  $("coopPass").addEventListener("click",()=>playWord(true));
  $("jumpFriendInvite").addEventListener("click",()=>openInvite("jump"));
  $("jumpFriendRoom").addEventListener("click",()=>openInvite("jump"));
  $("friendClose").addEventListener("click",()=>dialog.close());
  $("friendCreate").addEventListener("click",()=>connect(false));
  $("friendStart").addEventListener("click",startGroup);
  $("friendJoin").addEventListener("click",()=>connect(true));
  $("friendLeave").addEventListener("click",()=>{
    if (round?.multiplayer) exitBattle();
    else leave();
    dialog.close();
  });
  $("friendCopy").addEventListener("click",async()=>{
    try { await navigator.clipboard.writeText($("friendLink").value); }
    catch { $("friendLink").select(); document.execCommand("copy"); }
    $("friendStatus").textContent = "초대 링크를 복사했어요!";
  });
  $("friendShare").addEventListener("click",async()=>{
    if (navigator.share) {
      try { await navigator.share({title:"달리 끝말잇기",text:session?.room.coop ? "같이 보스를 물리쳐요!" : "같이 놀아요!",url:$("friendLink").value}); }
      catch {}
    } else $("friendCopy").click();
  });
  $("battleBack").addEventListener("click",()=>leave());
  $("levelPicker").addEventListener("click",()=>{if (session?.room.status === "waiting") leave();},true);
  $("orderPicker").addEventListener("click",()=>{if (session?.room.status === "waiting") leave();},true);

  window.Multiplayer = {
    playWord,jumpProgress,jumpFriend,resign,leave,exitBattle,
    playing:()=>session?.room.status === "playing"
  };

  async function restore() {
    const invite = new URL(location.href).searchParams.get("friend");
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey)); } catch {}
    if (saved && (!invite || saved.id === invite)) {
      try {
        const data = await request("/" + encodeURIComponent(saved.id),undefined,saved.token);
        session = {...saved,...data,started:false,busy:false};
        applyRoom(data.room);
        if (data.room.status === "waiting") dialog.showModal();
        schedulePoll();
        return;
      } catch { try { sessionStorage.removeItem(storageKey); } catch {} }
    }
    if (invite && /^[a-zA-Z0-9_-]{12,128}$/.test(invite)) {
      if (new URL(location.href).searchParams.get("coop") === "1") inviteMode = "coop";
      incomingRoom = invite;
      renderDialog();
      dialog.showModal();
    }
  }
  restore();
})();
