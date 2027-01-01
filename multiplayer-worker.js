const ROOM_TTL = 12 * 60 * 60 * 1000;
const MAX_BODY = 48_000;
const MAX_TURNS = 400;
const DICTIONARY_URL = "https://raw.githubusercontent.com/Namkicheol/dalli-word-battle/main/index.html";
const dictionaryCache = new Map();
const initialChanges = {
  녀:"여", 뇨:"요", 뉴:"유", 니:"이",
  랴:"야", 려:"여", 례:"예", 료:"요", 류:"유", 리:"이",
  라:"나", 래:"내", 로:"노", 뢰:"뇌", 루:"누", 르:"느"
};
const outfitOptions = {
  cape:["redCape"],
  shirt:["longTee","shortTee"],
  pants:["jeans","shorts","longPants"]
};

class RoomError extends Error {
  constructor(status, message, room) {
    super(message);
    this.status = status;
    this.room = room;
  }
}

function allowedOrigins(origin) {
  return !origin ||
    origin === "https://dalli-word-battle.obangti.chatgpt.site" ||
    origin === "https://namkicheol.github.io" ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function json(origin, status, body) {
  const headers = {
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store",
    "Vary":"Origin"
  };
  if (origin && allowedOrigins(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(body),{status,headers});
}

async function readBody(request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) {
    throw new RoomError(413,"초대 정보가 너무 커요.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RoomError(400,"요청을 다시 확인해 주세요.");
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      throw new RoomError(413,"초대 정보가 너무 커요.");
    }
    text += decoder.decode(value,{stream:true});
  }
  try {
    const body = JSON.parse(text+decoder.decode());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new RoomError(400,"요청을 다시 확인해 주세요.");
}

function randomHex(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)),value =>
    value.toString(16).padStart(2,"0")).join("");
}

async function hashToken(token) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(token))),value => value.toString(16).padStart(2,"0")).join("");
}

function validColors(colors) {
  return Array.isArray(colors) && colors.length === 460 &&
    colors.every(color => typeof color === "string" && (color === "" || /^#[0-9a-f]{6}$/i.test(color)));
}

function cleanProfile(profile) {
  profile ||= {};
  const name = typeof profile.name === "string"
    ? profile.name.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,20) : "";
  const faces = {}, extras = {}, outfit = {};
  for (const side of ["left","right","back"]) {
    if (validColors(profile.faces?.[side])) faces[side] = profile.faces[side];
    if (validColors(profile.extras?.[side])) extras[side] = profile.extras[side];
  }
  for (const [slot,choices] of Object.entries(outfitOptions)) {
    if (choices.includes(profile.outfit?.[slot])) outfit[slot] = profile.outfit[slot];
  }
  return {name:name || "친구",colors:validColors(profile.colors)?profile.colors:null,faces,extras,outfit};
}

async function newPlayer(profile) {
  const token = randomHex(32);
  const player = {id:randomHex(8),profile:cleanProfile(profile),score:0,position:0,word:"",tokenHash:await hashToken(token)};
  return {player,token};
}

function publicRoom(room) {
  return {...room,players:room.players.map(({tokenHash,...player}) => player)};
}

function allowedStarts(letter,language) {
  if (language === "en") return [letter];
  const code = letter.charCodeAt(0);
  const final = (code - 0xac00) % 28;
  const changed = initialChanges[String.fromCharCode(code-final)];
  return changed ? [letter,String.fromCharCode(changed.charCodeAt(0)+final)] : [letter];
}

function wordPattern(language) {
  return language === "ko" ? /^[가-힣]{2,}$/ : /^[a-z]{2,}$/;
}

function normalizeWord(value) {
  return typeof value === "string"
    ? value.trim().normalize("NFC").replace(/[.!?,。！？…]+$/u,"").trim().toLowerCase() : "";
}

export function parseDictionary(html,language) {
  const id = language === "ko" ? "standard-words" : "english-words";
  const body = html.match(new RegExp(`<script[^>]*id=["']${id}["'][^>]*>([\\s\\S]*?)<\\/script>`))?.[1];
  if (!body) throw new Error("Dictionary not found");
  const words = new Set(body.trim().split(/\s+/));
  if (language === "ko") {
    for (const key of ["koreanGameWords","koreanPlayerWords"]) {
      const source = html.match(new RegExp(`const ${key} = (\\[[\\s\\S]*?\\]);`))?.[1];
      if (source) for (const word of JSON.parse(source)) words.add(word);
    }
  }
  const name = language === "ko" ? "koreanFamiliar" : "englishFamiliar";
  const familiar = new Set(html.split("const "+name+" = new Set(`")[1]?.split("`")[0].trim().split(/\s+/));
  const starts = new Map();
  for (const word of words) {
    if (!starts.has(word[0])) starts.set(word[0],[]);
    starts.get(word[0]).push(word);
  }
  return {words,starts,familiar};
}

async function getDictionary(env,language) {
  const url = env.DICTIONARY_URL || DICTIONARY_URL;
  const key = `${url}:${language}`;
  const cached = dictionaryCache.get(key);
  if (cached && Date.now() < cached.expires) return cached.promise;
  const promise = (async () => {
    if (env.loadDictionaryHTML) return parseDictionary(await env.loadDictionaryHTML(),language);
    const response = await fetch(url,{signal:AbortSignal.timeout(12_000),cf:{cacheTtl:600}});
    if (!response.ok) throw new Error(`Dictionary HTTP ${response.status}`);
    return parseDictionary(await response.text(),language);
  })().catch(error => {
    dictionaryCache.delete(key);
    console.error("Multiplayer dictionary",error.message);
    throw new RoomError(503,"단어 사전을 불러오고 있어요. 잠시 후 다시 시도해 주세요.");
  });
  dictionaryCache.set(key,{promise,expires:Date.now()+600_000});
  return promise;
}

function hasReply(dictionary,word,language,used,maxLength=Infinity) {
  return allowedStarts(word.at(-1),language).some(letter =>
    (dictionary.starts.get(letter)||[]).some(candidate =>
      candidate !== word && !used.has(candidate) && candidate.length <= maxLength));
}

function bossReply(dictionary,word,language,used) {
  const options=allowedStarts(word.at(-1),language)
    .flatMap(letter=>dictionary.starts.get(letter)||[])
    .filter(candidate=>candidate.length<=20 && !used.has(candidate));
  // Prefer familiar nouns that still give the next teammate a playable turn.
  const common=options.filter(candidate=>dictionary.familiar.has(candidate));
  for (const pool of [common,options]) {
    const start=Math.floor(Math.random()*pool.length);
    for (let i=0;i<pool.length;i++) {
      const reply=pool[(start+i)%pool.length];
      if (hasReply(dictionary,reply,language,used,20)) return reply;
    }
  }
  return common[0] || options[0];
}

async function readRoom(db,id) {
  const row = await db.prepare("SELECT room_json FROM multiplayer_rooms WHERE id = ? AND expires_at > ?")
    .bind(id,Date.now()).first();
  if (!row) throw new RoomError(404,"초대 방을 찾을 수 없어요. 새 초대 링크를 만들어 주세요.");
  return JSON.parse(row.room_json);
}

async function updateRoom(db,room,revision) {
  room.revision = revision+1;
  const now = Date.now();
  const result = await db.prepare(
    "UPDATE multiplayer_rooms SET room_json = ?, revision = ?, expires_at = ? WHERE id = ? AND revision = ? AND expires_at > ?"
  ).bind(JSON.stringify(room),room.revision,now+ROOM_TTL,room.id,revision,now).run();
  return result.meta.changes === 1;
}

async function createRoom(db,body) {
  if (!["battle","jump"].includes(body.mode) || !["ko","en"].includes(body.language)) {
    throw new RoomError(400,"게임 종류와 언어를 확인해 주세요.");
  }
  const {player,token} = await newPlayer(body.profile);
  const coop = body.mode === "battle" && body.coop === true;
  const groupBattle = body.mode === "battle" && (body.groupBattle === true || coop);
  const room = {
    id:randomHex(16),mode:body.mode,language:body.mode === "jump" ? "ko" : body.language,
    status:"waiting",players:[player],turn:null,history:[],winner:null,reason:null,revision:0
  };
  if (groupBattle) Object.assign(room,{groupBattle:true,maxPlayers:4});
  if (coop) room.coop = true;
  if (room.mode==="jump") {
    const starters=["비행기","사과","두부","참새","복숭아","화산","껍질","꽃밭","첫눈","바느질"];
    room.starter=starters[Math.floor(Math.random()*starters.length)];
  }
  const now = Date.now();
  await db.prepare("INSERT INTO multiplayer_rooms (id,room_json,revision,expires_at) VALUES (?,?,?,?)")
    .bind(room.id,JSON.stringify(room),0,now+ROOM_TTL).run();
  await db.prepare(
    "DELETE FROM multiplayer_rooms WHERE id IN (SELECT id FROM multiplayer_rooms WHERE expires_at <= ? LIMIT 50)"
  ).bind(now).run();
  return {room:publicRoom(room),token,playerId:player.id};
}

async function joinRoom(db,id,body) {
  const {player,token} = await newPlayer(body.profile);
  for (let attempt=0;attempt<4;attempt++) {
    const room = await readRoom(db,id);
    const maxPlayers = room.groupBattle ? room.maxPlayers : 2;
    if (room.status !== "waiting") {
      throw new RoomError(409,room.groupBattle ? "이미 게임을 시작한 방이에요." : "이미 두 친구가 게임을 시작한 방이에요.");
    }
    if (room.players.length >= maxPlayers) {
      throw new RoomError(409,"초대 방이 가득 찼어요.");
    }
    const revision = room.revision;
    room.players.push(player);
    if (!room.groupBattle) {
      room.status = "playing";
      room.turn = room.mode === "battle" ? room.players[0].id : null;
    }
    if (await updateRoom(db,room,revision)) return {room:publicRoom(room),token,playerId:player.id};
  }
  throw new RoomError(409,"친구가 먼저 들어왔어요. 새 방을 만들어 주세요.");
}

async function requireToken(request) {
  const token = request.headers.get("Authorization")?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!token) throw new RoomError(401,"초대 방에 다시 들어가 주세요.");
  return hashToken(token);
}

function getPlayer(room,tokenHash) {
  const player = room.players.find(entry => entry.tokenHash === tokenHash);
  if (!player) throw new RoomError(403,"이 방의 참가자만 게임할 수 있어요.");
  return player;
}

function finishRoom(room,winner,reason) {
  room.status = "finished";
  room.turn = null;
  room.winner = winner;
  room.reason = reason;
}

function nextActivePlayer(room,playerId) {
  const index = room.players.findIndex(player => player.id === playerId);
  const following = room.players.slice(index+1).concat(room.players.slice(0,index));
  return following.find(player => !player.left);
}

function startGroupBattle(room,player) {
  if (!room.groupBattle || room.status !== "waiting") {
    throw new RoomError(409,"지금은 이 방에서 게임을 시작할 수 없어요.",publicRoom(room));
  }
  if (room.players[0].id !== player.id) {
    throw new RoomError(403,"방장만 게임을 시작할 수 있어요.",publicRoom(room));
  }
  if (room.players.length < 2) {
    throw new RoomError(409,"친구가 한 명 이상 들어와야 시작할 수 있어요.",publicRoom(room));
  }
  room.status = "playing";
  room.turn = player.id;
  if (room.coop) {
    room.maxBossHP = room.bossHP = room.players.length * 4;
    room.lives = 3;
    room.skipAt = Date.now() + 60_000;
  }
}

function resignGroupBattle(room,player) {
  if (room.status === "waiting") {
    if (room.players[0].id === player.id) {
      finishRoom(room,null,"resign");
    } else {
      room.players = room.players.filter(entry => entry.id !== player.id);
    }
    return;
  }
  player.left = true;
  const active = room.players.filter(entry => !entry.left);
  if (active.length <= 1) {
    finishRoom(room,room.coop ? null : active[0]?.id ?? null,"resign");
  } else if (room.turn === player.id) {
    room.turn = nextActivePlayer(room,player.id).id;
    if (room.coop) room.skipAt = Date.now() + 60_000;
  }
}

function passCoop(room,player) {
  if (room.turn !== player.id && Date.now() < room.skipAt) {
    throw new RoomError(409,"친구가 아직 생각 중이에요.",publicRoom(room));
  }
  room.lives--;
  room.lastPass = room.history.length;
  room.resetChain = true;
  if (!room.lives) return finishRoom(room,null,"lives");
  room.turn = nextActivePlayer(room,room.turn).id;
  room.skipAt = Date.now() + 60_000;
}

function playBattle(room,player,body,dictionary) {
  const reject = message => {throw new RoomError(400,message,publicRoom(room));};
  if (room.turn !== player.id) return reject("친구 차례예요. 조금만 기다려 주세요.");
  const word = normalizeWord(body.word);
  if (!wordPattern(room.language).test(word) || word.length > 20 || !dictionary.words.has(word)) {
    return reject("명사 목록에서 찾을 수 없어요. 명사를 써 주세요.");
  }
  const used = new Set(room.history.map(entry => entry.word));
  if (used.has(word)) return reject("이미 쓴 단어예요.");
  const previous = room.resetChain ? "" : room.history.at(-1)?.word;
  if (previous && !allowedStarts(previous.at(-1),room.language).includes(word[0])) {
    return reject("앞 단어의 끝 글자로 시작해야 해요.");
  }
  const hasNext = hasReply(dictionary,word,room.language,used,20);
  if (!previous && !hasNext) return reject("첫 단어로는 한방 단어를 쓸 수 없어요.");
  player.word = word;
  if (room.coop) {
    const damage = hasNext ? 1 : 3;
    room.history.push({playerId:player.id,word,damage});
    room.resetChain = !hasNext;
    room.bossHP = Math.max(0,room.bossHP-damage);
    if (!room.bossHP) return finishRoom(room,"team","boss");
    room.turn = nextActivePlayer(room,player.id).id;
    // Save both moves in the same revision so every device sees the same boss word.
    if (hasNext) {
      used.add(word);
      const reply=bossReply(dictionary,word,room.language,used);
      room.history.push({playerId:"boss",word:reply,targetId:room.turn});
      room.resetChain=!hasReply(dictionary,reply,room.language,used,20);
    }
    room.skipAt = Date.now() + 60_000;
    return;
  }
  room.history.push({playerId:player.id,word});
  if (!hasNext) return finishRoom(room,player.id,"one-shot");
  if (room.history.length >= MAX_TURNS) return finishRoom(room,null,"draw");
  room.turn = nextActivePlayer(room,player.id).id;
}

function playJump(room,player,body,dictionary) {
  const reject = message => {throw new RoomError(400,message,publicRoom(room));};
  const word = normalizeWord(body.word);
  if (!wordPattern("ko").test(word) || word.length > 20 || !dictionary.words.has(word)) {
    return reject("명사 목록에서 찾을 수 없어요. 점프할 명사를 써 주세요.");
  }
  const previous = player.nextWord || room.starter || "비행기";
  if (!allowedStarts(previous.at(-1),"ko").includes(word[0])) {
    return reject("현재 섬 단어의 끝 글자로 시작해야 해요.");
  }
  const nextWord = normalizeWord(body.nextWord);
  if (!dictionary.words.has(nextWord) || nextWord.length > 20) {
    return reject("다음 섬 명사를 확인해 주세요.");
  }
  const points = hasReply(dictionary,word,"ko",new Set(),20) ? 5 : 10;
  const distance = body.position-player.position;
  // A player's own jump run determines a shoe's travel, 2–5 islands per accepted turn.
  if (!Number.isSafeInteger(body.score) || !Number.isSafeInteger(body.position) ||
      body.score !== player.score+points || distance < 2 || distance > 5 ||
      body.score > 1_000_000) {
    return reject("점프 점수가 맞지 않아요. 다시 확인해 주세요.");
  }
  player.score = body.score;
  player.position = body.position;
  player.word = word;
  player.nextWord = nextWord;
}

async function playAction(db,env,id,tokenHash,body) {
  for (let attempt=0;attempt<4;attempt++) {
    const room = await readRoom(db,id);
    const player = getPlayer(room,tokenHash);
    if (room.status === "finished") throw new RoomError(409,"이미 끝난 게임이에요.",publicRoom(room));
    if (player.left) {
      if (body.type === "resign") return {room:publicRoom(room)};
      throw new RoomError(409,"이미 게임에서 나왔어요.",publicRoom(room));
    }
    const revision = room.revision;
    if (body.type === "start") {
      startGroupBattle(room,player);
    } else if (body.type === "resign") {
      if (room.groupBattle) resignGroupBattle(room,player);
      else {
        const opponent = room.players.find(entry => entry.id !== player.id);
        finishRoom(room,opponent?.id ?? null,"resign");
      }
    } else {
      if (room.status !== "playing") throw new RoomError(409,"친구가 들어오기를 기다려 주세요.",publicRoom(room));
      if (room.coop && body.revision !== revision) {
        throw new RoomError(409,"차례가 바뀌었어요. 다시 확인해 주세요.",publicRoom(room));
      }
      if (body.type === "pass" && room.coop) {
        passCoop(room,player);
      } else if (body.type === "word" && room.mode === "battle") {
        playBattle(room,player,body,await getDictionary(env,room.language));
      } else if (body.type === "jump" && room.mode === "jump") {
        playJump(room,player,body,await getDictionary(env,"ko"));
      } else {
        throw new RoomError(400,"게임에 맞는 행동을 선택해 주세요.");
      }
    }
    if (await updateRoom(db,room,revision)) return {room:publicRoom(room)};
  }
  const room = await readRoom(db,id);
  throw new RoomError(409,"동시에 움직였어요. 다시 시도해 주세요.",publicRoom(room));
}

export async function handleMultiplayer(request,env) {
  const origin = request.headers.get("Origin");
  if (!allowedOrigins(origin)) return json(origin,403,{error:"허용된 게임 사이트에서 시작해 주세요."});
  if (request.method === "OPTIONS") {
    const headers = {
      "Access-Control-Allow-Methods":"GET,POST,OPTIONS",
      "Access-Control-Allow-Headers":"Content-Type,Authorization",
      "Access-Control-Max-Age":"600","Vary":"Origin"
    };
    if (origin) headers["Access-Control-Allow-Origin"] = origin;
    return new Response(null,{status:204,headers});
  }
  const {pathname} = new URL(request.url);
  try {
    if (!env.DB) throw new RoomError(503,"친구 연결 서버가 준비 중이에요.");
    if (pathname === "/api/multi/rooms" && request.method === "POST") {
      return json(origin,201,await createRoom(env.DB,await readBody(request)));
    }
    const match = pathname.match(/^\/api\/multi\/rooms\/([0-9a-f]{32})(?:\/(join|action))?$/);
    if (!match) throw new RoomError(404,"게임 방 주소를 확인해 주세요.");
    const [,id,route] = match;
    if (route === "join" && request.method === "POST") {
      return json(origin,200,await joinRoom(env.DB,id,await readBody(request)));
    }
    const tokenHash = await requireToken(request);
    if (!route && request.method === "GET") {
      const room = await readRoom(env.DB,id);
      getPlayer(room,tokenHash);
      return json(origin,200,{room:publicRoom(room)});
    }
    if (route === "action" && request.method === "POST") {
      return json(origin,200,await playAction(env.DB,env,id,tokenHash,await readBody(request)));
    }
    throw new RoomError(405,"지원하지 않는 요청이에요.");
  } catch (error) {
    if (!(error instanceof RoomError)) console.error("Multiplayer API",error.message);
    return json(origin,error.status||500,{
      error:error instanceof RoomError ? error.message : "친구 연결이 잠시 어려워요. 다시 시도해 주세요.",
      ...(error.room?{room:error.room}:{})
    });
  }
}

export default {fetch:handleMultiplayer};
