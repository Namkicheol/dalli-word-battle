import {readFile,writeFile,mkdir} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {gzipSync} from "node:zlib";

const sourceDirectory = resolve(process.argv[2] || ".");
const output = resolve(process.argv[3] || "dist/server/index.js");
const assetTypes = {
  "index.html":"text/html; charset=utf-8",
  "voxel3d.js":"text/javascript; charset=utf-8",
  "voxel-scenes.js":"text/javascript; charset=utf-8",
  "qrcode.min.js":"text/javascript; charset=utf-8",
  "multiplayer.js":"text/javascript; charset=utf-8",
  "adventure.js":"text/javascript; charset=utf-8",
  "house.js":"text/javascript; charset=utf-8",
  "adventure.css":"text/css; charset=utf-8",
  "house.css":"text/css; charset=utf-8",
  "coop.css":"text/css; charset=utf-8",
  "dungeon.mp3":"audio/mpeg",
  "temple.mp3":"audio/mpeg",
  "fireworks.wav":"audio/wav",
  "level-flame.png":"image/png"
};
const assets = {};
for (const [name,mime] of Object.entries(assetTypes)) {
  const bytes = await readFile(resolve(sourceDirectory,name));
  assets[name] = {mime,length:bytes.length,gzip:gzipSync(bytes,{level:9}).toString("base64")};
}
const api = (await readFile(resolve(sourceDirectory,"multiplayer-worker.js"),"utf8"))
  .replace("export default {fetch:handleMultiplayer};","");
const server = `
const assets = ${JSON.stringify(assets)};
function uncompress(asset) {
  const binary = atob(asset.gzip);
  const bytes = new Uint8Array(binary.length);
  for (let i=0;i<bytes.length;i++) bytes[i]=binary.charCodeAt(i);
  return new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
}
async function loadDictionaryHTML() {
  return new Response(uncompress(assets["index.html"])).text();
}
async function serveAsset(request) {
  const url = new URL(request.url);
  const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const asset = assets[name];
  if (!Object.hasOwn(assets,name)) return new Response("Not found",{status:404});
  if (!["GET","HEAD"].includes(request.method)) return new Response("Method not allowed",{status:405});
  const headers = {
    "Content-Type":asset.mime,
    "Cache-Control":name === "index.html" ? "no-cache" : "public, max-age=3600",
    "Content-Length":String(asset.length),
    "X-Content-Type-Options":"nosniff"
  };
  if (asset.mime.startsWith("audio/")) headers["Accept-Ranges"]="bytes";
  if (request.method === "HEAD") return new Response(null,{headers});
  const range = request.headers.get("Range");
  if (range && asset.mime.startsWith("audio/")) {
    const match = /^bytes=(\\d*)-(\\d*)$/.exec(range);
    let start = match?.[1] ? Number(match[1]) : 0;
    let end = match?.[2] ? Number(match[2]) : asset.length-1;
    if (match && !match[1] && match[2]) {
      start = Math.max(0,asset.length-end);
      end = asset.length-1;
    }
    end = Math.min(end,asset.length-1);
    if (!match || (!match[1] && !match[2]) || start>end || start>=asset.length) {
      return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+asset.length}});
    }
    const bytes = await new Response(uncompress(asset)).arrayBuffer();
    return new Response(bytes.slice(start,end+1),{status:206,headers:{
      ...headers,"Content-Length":String(end-start+1),"Content-Range":"bytes "+start+"-"+end+"/"+asset.length
    }});
  }
  return new Response(uncompress(asset),{headers});
}
export default {
  fetch(request,env) {
    if (new URL(request.url).pathname.startsWith("/api/multi/")) {
      return handleMultiplayer(request,{DB:env.DB,loadDictionaryHTML});
    }
    return serveAsset(request);
  }
};
`;
await mkdir(dirname(output),{recursive:true});
await writeFile(output,api+"\n"+server);
console.log("Worker size:",Buffer.byteLength(api+"\n"+server),"bytes; gzip:",gzipSync(api+"\n"+server,{level:9}).length,"bytes.");
