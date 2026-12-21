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
      const error = new Error(data.error || "친구 방에 연결할 수 없어.");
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
    return url.href;
  }

  function shareText() {
    return "달리 끝말잇기에서 함께 놀자! " + $("friendLink").value;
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
    $("friendTitle").textContent = room
      ? (room.mode === "jump" ? "점프 월드 친구 방" : "끝말잇기 친구 방")
      : incomingRoom ? "친구의 초대" : "친구 초대";
    $("friendCreate").hidden = Boolean(room || incomingRoom || connecting);
    $("friendJoin").hidden = Boolean(room || !incomingRoom || connecting);
    $("friendLeave").hidden = !room;
    $("friendShareArea").hidden = !room || room.status !== "waiting" ||
      (room.groupBattle && room.players.length >= room.maxPlayers);
    renderLobby(room);
    if (room?.status === "waiting") {
      $("friendStatus").textContent = room.groupBattle
        ? (room.players.length + "/" + room.maxPlayers + "명 · " +
          (room.players[0].id === session.playerId ? "친구를 초대하고 시작 버튼을 눌러." : "방장이 시작할 때까지 기다려."))
        : "친구에게 초대 링크를 보내 줘. 친구가 들어오면 바로 시작해!";
      $("friendLink").value = inviteLink(room.id);
      const message = encodeURIComponent(shareText());
      const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      $("friendSms").href = "sms:" + (apple ? "?&body=" : "?body=") + message;
      $("friendLine").href = "https://line.me/R/msg/text/?" + message;
    } else if (room?.status === "playing") {
      $("friendStatus").textContent = "친구와 연결되어 있어.";
    } else if (room?.status === "finished") {
      $("friendStatus").textContent = "친구와의 게임이 끝났어.";
    } else {
      $("friendStatus").textContent = connecting ? "친구 방에 연결 중…" :
        incomingRoom ? "초대받은 방으로 들어갈래?" : "방을 만들고 친구에게 초대 링크를 보내.";
    }
    $("battleFriendInvite").textContent = room?.mode === "battle" && room.status === "waiting" ? "친구 기다리는 중" : "친구 초대";
    $("jumpFriendInvite").textContent = room?.mode === "jump" && room.status !== "finished" ? "친구 방" : "친구 초대";
  }

  function openInvite(mode) {
    if (session && (session.room.mode !== mode || session.room.status === "finished")) leave();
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
        mode: inviteMode, language: inviteMode === "jump" ? "ko" : selectedLanguage, groupBattle: inviteMode === "battle",
        profile: initialProfile()
      });
      session = {...data, started:false, busy:false};
      incomingRoom = "";
      persist();
      if (join) {
        const url = new URL(location.href);
        url.searchParams.delete("friend");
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
          status("친구 방이 닫혔어. 난이도 선택에서 새 방을 만들 수 있어.");
        }
        leave(false);
        $("friendStatus").textContent = error.message;
      } else if (dialog.open) {
        $("friendStatus").textContent = "연결을 다시 시도하고 있어…";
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
      $("mode").textContent = "친구 배틀 · " + (room.language === "en" ? "English" : "한국어");
      $("back").textContent = "방 나가기";
    } else {
      if (round) {
        clearTimeout(timer);
        stopVoice();
        round = null;
        showMatch(false);
      }
      showGameMenu("jump-play");
      startJump();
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
    if (!session.started && room.status === "finished" && !room.history.length && !room.winner) {
      leave(false);
      if (dialog.open) {
        $("friendStatus").textContent = "방장이 친구 방을 닫았어.";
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
      const won = room.winner === player.id;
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

  function renderBattle(room) {
    if (!round?.multiplayer) return;
    const friend = opponent(room);
    if (room.groupBattle) renderGroup(room);
    else if (friend) {
      $("cpuName").textContent = playerName(room,friend);
      round.friendProfile = friend.profile;
    }
    for (const entry of room.history.slice(round.used.size)) {
      const mine = entry.playerId === session.playerId;
      addWord(entry.word,mine ? "player" : "cpu");
      round.attackPlayerId = entry.playerId;
      round.attackTargetId = nextActive(room,entry.playerId);
      const speaker = room.players.find(player=>player.id===entry.playerId);
      $("log").lastElementChild.setAttribute("aria-label",playerName(room,speaker)+" "+entry.word);
      if (mine) round.count++;
    }
    if (room.status === "finished") return finishBattle(room);
    if (room.players.find(player=>player.id===session.playerId)?.left) return exitBattle(false,false);
    const mine = room.turn === session.playerId;
    round.state = mine ? "player" : "cpu";
    if (round.previous) showPrompt(last(round.previous));
    else $("prompt").textContent = "첫 단어를 써 봐";
    setLocks(!mine || session.busy);
    const current = room.players.find(player=>player.id===room.turn);
    status(mine ? "네 차례야!" : (playerName(room,current) + "의 차례야."));
  }

  function finishBattle(room) {
    if (!round || round.state === "finished") return;
    stopVoice();
    round.state = "finished";
    const won = room.winner === session.playerId;
    const winner = room.players.find(player=>player.id===room.winner);
    round.winner = room.winner ? (won ? "player" : "cpu") : null;
    round.finishTime = performance.now();
    $("play").hidden = $("tools").hidden = true;
    $("result").hidden = false;
    $("resultTitle").textContent = room.winner ? playerName(room,winner) + " 승리!" : "무승부!";
    $("summary").textContent = room.reason === "resign" ? "친구 배틀이 끝났어." : "끝말잇기 배틀 · 총 " + room.history.length + "개 단어";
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
      jumpMessage("친구와의 점프 월드가 끝났어. 혼자서 계속 점프할 수 있어.");
      leave(false);
    }
  }

  async function playWord() {
    const active = session;
    if (!active || active.busy || active.room.turn !== active.playerId || active.room.status !== "playing") return;
    const word = normalizeWord($("word").value);
    if (!lexicon.has(word)) return rejectWord("명사 사전에서 찾을 수 없어. 다른 명사를 써 봐.");
    if (round.used.has(word)) return rejectWord("이미 나온 단어야.");
    if (round.previous && !allowedStarts(last(round.previous),round.language).includes(word[0])) return rejectWord("끝 글자로 시작해야 해.");
    if (!round.previous && !replyCount(word)) return rejectWord("첫 명사는 친구가 이어 갈 수 있어야 해.");
    active.busy = true;
    stopVoice();
    setLocks(true);
    status("친구에게 단어를 보내는 중…");
    try {
      const data = await request("/" + active.room.id + "/action",{type:"word",word},active.token);
      if (session !== active) return;
      $("word").value = "";
      wordFeedback("right");
      applyRoom(data.room);
    } catch(error) {
      if (session !== active) return;
      if (error.room) applyRoom(error.room);
      rejectWord(error.message);
    } finally {
      active.busy = false;
      if (session === active && round?.state !== "finished") setLocks(active.room.turn !== active.playerId);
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
            jumpMessage("친구에게 점수를 보내지 못했어. " + error.message,true);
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
    leave(notify);
    clearTimeout(timer);
    stopVoice();
    round = null;
    syncMusic();
    showMatch(false);
    showGameMenu("battle");
    if (replay) openInvite("battle");
  }

  $("battleFriendInvite").addEventListener("click",()=>openInvite("battle"));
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
    $("friendStatus").textContent = "초대 링크를 복사했어!";
  });
  $("friendShare").addEventListener("click",async()=>{
    if (navigator.share) {
      try { await navigator.share({title:"달리 끝말잇기",text:"친구와 같이 놀자!",url:$("friendLink").value}); }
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
      incomingRoom = invite;
      renderDialog();
      dialog.showModal();
    }
  }
  restore();
})();
