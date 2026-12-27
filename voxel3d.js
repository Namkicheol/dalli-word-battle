/* Orthographic voxel meshes, rendered locally with the Canvas 2D API. */
(() => {
  "use strict";

  // Vertices use the low/high bits for x, y and z respectively.
  const faces = [
    { vertices:[0,2,6,4], normal:[-1,0,0], shade:.82, color:"left", mask:1 },
    { vertices:[1,5,7,3], normal:[1,0,0], shade:.70, color:"right", mask:2 },
    { vertices:[0,4,5,1], normal:[0,-1,0], shade:.52, color:"bottom", mask:4 },
    { vertices:[2,3,7,6], normal:[0,1,0], shade:1.14, color:"top", mask:8 },
    { vertices:[0,1,3,2], normal:[0,0,-1], shade:.86, color:"back", mask:16 },
    { vertices:[4,6,7,5], normal:[0,0,1], shade:1, color:"front", mask:32 }
  ];
  const shadeCache = new Map();
  function shaded(color, factor) {
    if (factor === 1) return color;
    const key = color + ":" + factor;
    if (shadeCache.has(key)) return shadeCache.get(key);
    let hex = color;
    if (/^#[0-9a-f]{3}$/i.test(hex)) {
      hex = "#" + hex.slice(1).split("").map(c => c + c).join("");
    }
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return color;
    const channels = [1,3,5].map(i => Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16) * factor)));
    const result = "#" + channels.map(c => c.toString(16).padStart(2,"0")).join("");
    // A custom avatar palette can contain arbitrary colors.
    if (shadeCache.size > 2048) shadeCache.clear();
    shadeCache.set(key,result);
    return result;
  }

  function brightness(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return 120;
    return .2126*parseInt(color.slice(1,3),16)+
      .7152*parseInt(color.slice(3,5),16)+.0722*parseInt(color.slice(5,7),16);
  }

  class View {
    constructor(canvas,{yaw=.48,pitch=.42,onChange} = {}) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.yaw = yaw;
      this.pitch = pitch;
      this.onChange = onChange;
      this.drag = null;
      this.canvas.style.touchAction = "none";
      this.canvas.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        this.drag = {id:event.pointerId,x:event.clientX,y:event.clientY};
        this.canvas.setPointerCapture(event.pointerId);
      });
      this.canvas.addEventListener("pointermove", event => {
        if (this.drag?.id !== event.pointerId) return;
        const dx = event.clientX-this.drag.x;
        const dy = event.clientY-this.drag.y;
        this.drag.x = event.clientX;
        this.drag.y = event.clientY;
        this.setAngle(this.yaw-dx*.009,this.pitch+dy*.009);
      });
      this.canvas.addEventListener("lostpointercapture", () => { this.drag = null; });
      this.canvas.addEventListener("pointercancel", () => { this.drag = null; });
      this.canvas.addEventListener("pointerup", () => { this.drag = null; });
      this.canvas.addEventListener("keydown", event => {
        const delta = {ArrowLeft:[.18,0],ArrowRight:[-.18,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[event.key];
        if (!delta) return;
        event.preventDefault();
        this.setAngle(this.yaw+delta[0],this.pitch+delta[1]);
      });
    }

    setAngle(yaw,pitch) {
      this.yaw = Math.atan2(Math.sin(yaw),Math.cos(yaw));
      this.pitch = Math.max(-.65,Math.min(1.2,pitch));
      this.onChange?.(this);
    }

    resize() {
      const bounds = this.canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return false;
      this.width = bounds.width;
      this.height = bounds.height;
      const ratio = Math.min(2,window.devicePixelRatio || 1);
      const width = Math.max(1,Math.round(this.width*ratio));
      const height = Math.max(1,Math.round(this.height*ratio));
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      this.context.setTransform(width/this.width,0,0,height/this.height,0,0);
      return true;
    }

    project(x,y,z) {
      const [tx,ty,tz] = this.target;
      const dx = x-tx,dy = y-ty,dz = z-tz;
      const across = dx*this.cosYaw-dz*this.sinYaw;
      const forward = dx*this.sinYaw+dz*this.cosYaw;
      const up = dy*this.cosPitch-forward*this.sinPitch;
      return {
        x:this.width/2+across*this.scale,
        y:this.height/2-up*this.scale,
        depth:dy*this.sinPitch+forward*this.cosPitch
      };
    }

    render({boxes=[],billboards=[],target=[0,0,0],scale=1}) {
      if (!this.resize()) return;
      this.target = target;
      this.scale = scale;
      this.cosYaw = Math.cos(this.yaw);
      this.sinYaw = Math.sin(this.yaw);
      this.cosPitch = Math.cos(this.pitch);
      this.sinPitch = Math.sin(this.pitch);
      const camera = [this.sinYaw*this.cosPitch,this.sinPitch,this.cosYaw*this.cosPitch];
      const visible = faces.filter(face => face.normal.some((normal,i) => normal*camera[i] > .0001));
      const polygons = [];

      for (const box of boxes) {
        const mask = box.mask ?? 63;
        const rotation = box.rotation;
        // A limb rotates as a solid mesh around its shoulder, including any
        // painted skin faces. The rest of the scene stays axis-aligned.
        const rotate = rotation ? (x,y,z) => {
          const across = x*rotation.cosZ-y*rotation.sinZ;
          const up = x*rotation.sinZ+y*rotation.cosZ;
          return [across,up*rotation.cosX-z*rotation.sinX,up*rotation.sinX+z*rotation.cosX];
        } : null;
        const project = rotation ? (x,y,z) => {
          const [dx,dy,dz] = rotate(x-rotation.x,y-rotation.y,z-rotation.z);
          return this.project(rotation.x+dx,rotation.y+dy,rotation.z+dz);
        } : (x,y,z) => this.project(x,y,z);
        const boxFaces = rotation ? faces.filter(face =>
          rotate(...face.normal).reduce((sum,n,i) => sum+n*camera[i],0) > .0001
        ) : visible;
        const points = Array.from({length:8},(_,i) => project(
          box.x + (i&1 ? .5 : -.5)*box.w,
          box.y + (i&2 ? .5 : -.5)*box.h,
          box.z + (i&4 ? .5 : -.5)*box.d
        ));
        // Cull only boxes wholly on the same side of the viewport.
        if (points.every(p => p.x < -1) || points.every(p => p.x > this.width+1) ||
            points.every(p => p.y < -1) || points.every(p => p.y > this.height+1)) continue;
        // Keep small facial details in front of their wide base when viewed at an angle.
        const detailDepth = box.faceCenter!=null && camera[2]>.2
          ? Math.max(0,(box.faceCenter-box.x)*camera[0]) : 0;
        for (const face of boxFaces) {
          if (!(mask&face.mask)) continue;
          const color = box[face.color] || (face.normal[0] !== 0 && box.side) || box.color;
          const factor = box.softLight ? ({left:.94,right:.89,back:.96}[face.color] ?? face.shade) : face.shade;
          const push = (vertices, material) => polygons.push({
            points:vertices,
            depth:vertices.reduce((total,p) => total+p.depth,0)/4+detailDepth,
            color:shaded(material,factor)
          });
          const strips = box[face.color+"Strips"];
          const exposed = box[face.color+"Spans"];
          if (strips || exposed) {
            const side = face.normal[0] !== 0;
            const sideX = box.x+face.normal[0]*box.w/2;
            const sideY = box.y+face.normal[1]*box.h/2;
            const lo = side ? box.y-box.h/2 : box.x-box.w/2;
            const hi = side ? box.y+box.h/2 : box.x+box.w/2;
            const vertex = (cross,depth) => project(side ? sideX : cross,side ? cross : sideY,depth);
            for (const [start,end] of exposed || [[0,1]]) {
              for (const strip of strips || [{start:0,end:1,color}]) {
                const from = Math.max(start,strip.start), to = Math.min(end,strip.end);
                if (from >= to) continue;
                const a = box.z+(from-.5)*box.d;
                const b = box.z+(to-.5)*box.d;
                push([vertex(lo,a),vertex(hi,a),vertex(hi,b),vertex(lo,b)],strip.color || color);
              }
            }
          } else {
            push(face.vertices.map(i => points[i]),color);
          }
        }
      }
      polygons.sort((a,b) => a.depth-b.depth);
      const ctx = this.context;
      ctx.clearRect(0,0,this.width,this.height);
      ctx.lineWidth = .5;
      ctx.lineJoin = "round";
      for (const polygon of polygons) {
        const [a,b,c,d] = polygon.points;
        ctx.beginPath();
        ctx.moveTo(a.x,a.y);
        ctx.lineTo(b.x,b.y);
        ctx.lineTo(c.x,c.y);
        ctx.lineTo(d.x,d.y);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = polygon.color;
        ctx.fill();
        ctx.stroke();
      }
      // Word labels face the camera so they remain readable from any angle.
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const label of billboards) {
        if (!label.text) continue;
        const {x,y} = this.project(label.x,label.y,label.z);
        ctx.font = "800 " + (label.size || 15) + "px system-ui,sans-serif";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#17251f";
        ctx.fillStyle = label.color || "#fffbe9";
        ctx.strokeText(label.text,x,y);
        ctx.fillText(label.text,x,y);
      }
    }
  }

  function sprite(colors,width,height,{x=0,y=0,z=0,scale=1,depth=scale*4,flip=false,
    backColors=null,leftColors=null,rightColors=null,bodyVolume=false,forwardArms=0,outlineFree=false,
    extraFaces=null} = {}) {
    const boxes = [];
    const rawPixel = (col,row) => {
      if (col < 0 || col >= width || row < 0 || row >= height) return "";
      return colors[row*width+(flip ? width-1-col : col)];
    };
    function interiorMaterial(col,row,direction=0) {
      const color = rawPixel(col,row);
      const light = brightness(color);
      for (let step=1;step<=4;step++) {
        const candidates = direction ? [rawPixel(col+step*direction,row)] :
          [rawPixel(col-step,row),rawPixel(col+step,row),rawPixel(col,row-step),rawPixel(col,row+step)];
        const better = candidates.find(value => value && brightness(value) >= light+22);
        if (better) return better;
      }
      return shaded(color,1.28);
    }
    const visibleColors = outlineFree ? Array.from({length:width*height},(_,i) => {
      const col = i%width, row = Math.floor(i/width), color = rawPixel(col,row);
      const edge = !rawPixel(col-1,row) || !rawPixel(col+1,row) ||
        !rawPixel(col,row-1) || !rawPixel(col,row+1);
      return color && edge && brightness(color) < 100 ? interiorMaterial(col,row) : color;
    }) : null;
    const pixel = (col,row) => {
      if (col < 0 || col >= width || row < 0 || row >= height) return "";
      return visibleColors ? visibleColors[row*width+col] : rawPixel(col,row);
    };
    const volumetric = bodyVolume && width === 20 && height === 23;
    const flatVolume = {depth,offset:0};
    const reach = Math.max(0,Math.min(1,forwardArms));
    const armVolume = {depth:depth*(.68-.22*reach),offset:depth*.07,arm:true};
    const shoulderRotations = reach > 0 ? [-1,1].map(side => {
      const swing = -2.12*reach;
      const outward = side*.40*reach;
      return {
        x:x+(side<0 ? -5.5 : 4.5)*scale,
        y:y+(height-12.25)*scale,z:z+armVolume.offset,
        cosX:Math.cos(swing),sinX:Math.sin(swing),
        cosZ:Math.cos(outward),sinZ:Math.sin(outward)
      };
    }) : null;
    const bodyRows = volumetric ? Array.from({length:height},(_,row) => {
      const torsoDepth = row < 6 ? 1.08 : row < 12 ? 1.14 : row < 19 ? .92 : .76;
      return {depth:depth*torsoDepth,offset:0};
    }) : null;
    const volumeAt = (col,row) => {
      if (!rawPixel(col,row)) return null;
      if (!volumetric) return flatVolume;
      const arm = row >= 12 && row <= 17 && (col <= 5 || col >= 13);
      return arm ? armVolume : bodyRows[row];
    };
    function naturalColor(col,row,direction=0) {
      const color = pixel(col,row);
      if ((!volumetric && !outlineFree) || brightness(color) >= 100) return color;
      return interiorMaterial(col,row,direction);
    }
    const backHair = volumetric && outlineFree ? naturalColor(Math.floor(width/2)-2,4) : "";
    const backPixel = (col,row) => backColors?.[row*width+(flip ? col : width-1-col)] ||
      (backHair && row >= 6 && row <= 10 ? backHair :
        volumetric || outlineFree ? naturalColor(col,row) : "");
    function exposedSpans(volume,neighbor) {
      if (!neighbor) return null;
      // The moving arm and torso are separate solids. Reveal the joint faces
      // which were hidden by the adjoining pixels in the standing pose.
      if (reach > 0 && volume.arm !== neighbor.arm) return null;
      const low = volume.offset-volume.depth/2;
      const high = volume.offset+volume.depth/2;
      const neighborLow = neighbor.offset-neighbor.depth/2;
      const neighborHigh = neighbor.offset+neighbor.depth/2;
      if (neighborHigh <= low || neighborLow >= high) return null;
      const spans = [];
      if (neighborLow > low+1e-5) spans.push([0,(neighborLow-low)/volume.depth]);
      if (neighborHigh < high-1e-5) spans.push([(neighborHigh-low)/volume.depth,1]);
      return spans;
    }
    const stripsForRow = (side,row,reverse) => {
      const colors = side?.slice(row*width,(row+1)*width);
      if (!colors?.some(Boolean)) return null;
      if (reverse) colors.reverse();
      const strips = [];
      let col = 0;
      while (col < width) {
        const start = col, color = colors[col];
        while (++col < width && colors[col] === color) {}
        strips.push({start:start/width,end:col/width,color});
      }
      return strips;
    };
    // Adjacent equal pixels form one solid prism. Internal faces are omitted.
    for (let row=0;row<height;row++) {
      const leftStrips = stripsForRow(flip ? rightColors : leftColors,row,flip);
      const rightStrips = stripsForRow(flip ? leftColors : rightColors,row,!flip);
      let col = 0;
      while (col < width) {
        const color = pixel(col,row);
        if (!color) { col++; continue; }
        const start = col;
        const volume = volumeAt(col,row);
        const back = backPixel(col,row);
        const topNeighbor = volumeAt(col,row-1);
        const bottomNeighbor = volumeAt(col,row+1);
        while (++col < width && pixel(col,row) === color &&
          backPixel(col,row) === back && volumeAt(col,row) === volume &&
          volumeAt(col,row-1) === topNeighbor && volumeAt(col,row+1) === bottomNeighbor) {}
        const leftSpans = exposedSpans(volume,volumeAt(start-1,row));
        const rightSpans = exposedSpans(volume,volumeAt(col,row));
        const topSpans = exposedSpans(volume,topNeighbor);
        const bottomSpans = exposedSpans(volume,bottomNeighbor);
        const mask = 48 | (topSpans?.length !== 0 ? 8 : 0) | (bottomSpans?.length !== 0 ? 4 : 0) |
          (leftSpans?.length !== 0 ? 1 : 0) | (rightSpans?.length !== 0 ? 2 : 0);
        boxes.push({
          x:x+((start+col)/2-width/2)*scale,
          y:y+(height-row-.5)*scale,z:z+volume.offset,
          w:(col-start)*scale,h:scale,d:volume.depth,color,mask,
          back,leftStrips,rightStrips,leftSpans,rightSpans,topSpans,bottomSpans,
          left:naturalColor(start,row,1),right:naturalColor(col-1,row,-1),softLight:volumetric,
          rotation:volume.arm ? shoulderRotations?.[start<=5 ? 0 : 1] : undefined
        });
      }
    }
    if (extraFaces) {
      // These cells are painted on the empty part of a face's projected grid.
      // Give them their own solid voxels so they remain visible while orbiting,
      // even when the front sprite had no material at that row or column.
      const rows = Array.from({length:height},() => []);
      for (const box of boxes) rows[Math.round(height-.5-(box.y-y)/scale)].push(box);
      for (const face of ["back","left","right"]) {
        const additions = extraFaces[face];
        if (!additions?.some(Boolean)) continue;
        const rear = face === "back";
        const side = (face === "right" ? 1 : -1)*(flip ? -1 : 1);
        for (let row=0;row<height;row++) {
          const base = rows[row];
          const py = y+(height-row-.5)*scale;
          let previous = null;
          for (let col=0;col<width;col++) {
            const color = additions[row*width+col];
            if (!color) { previous = null; continue; }
            let px,pz,attachment;
            if (rear) {
              px = x+(col+.5-width/2)*scale*(flip ? 1 : -1);
              // Anchor to the closest occupied rear surface in this row.
              let distance = Infinity;
              for (const box of base) {
                const gap = Math.max(0,Math.abs(px-box.x)-box.w/2);
                if (gap < distance) { distance = gap; attachment = box; }
              }
              pz = (attachment ? attachment.z-attachment.d/2 : z-depth/2)-scale/2;
            } else {
              pz = z+(col+.5-width/2)*scale*(face === "right" ? -1 : 1);
              let projected = false;
              for (const box of base) {
                const visible = Math.abs(pz-box.z) <= box.d/2;
                const outer = !attachment || side*box.x+box.w/2 > side*attachment.x+attachment.w/2;
                if ((visible && !projected) || (visible === projected && outer)) {
                  projected = visible;
                  attachment = box;
                }
              }
              const edge = attachment ? attachment.x+side*attachment.w/2 : x+side*width*scale*.28;
              px = edge+side*scale/2;
            }
            const box = {
              x:px,y:py,z:pz,w:scale,h:scale,d:scale,color,softLight:volumetric,
              rotation:attachment?.rotation
            };
            // Contiguous cells of the same paint can share one rectangular
            // solid, which keeps extensively painted faces cheap to render.
            const axis = rear ? "x" : "z", cross = rear ? "z" : "x", size = rear ? "w" : "d";
            if (previous && previous.color === color && previous.rotation === box.rotation &&
              previous[cross] === box[cross]) {
              previous[axis] = (previous[axis]*previous[size]+box[axis]*scale)/(previous[size]+scale);
              previous[size] += scale;
            } else {
              boxes.push(box);
              previous = box;
            }
          }
        }
      }
    }
    return boxes;
  }
  window.Voxel3D = {View,sprite};
})();
