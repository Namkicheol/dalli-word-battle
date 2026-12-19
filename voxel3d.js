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
        const points = Array.from({length:8},(_,i) => this.project(
          box.x + (i&1 ? .5 : -.5)*box.w,
          box.y + (i&2 ? .5 : -.5)*box.h,
          box.z + (i&4 ? .5 : -.5)*box.d
        ));
        // Cull only boxes wholly on the same side of the viewport.
        if (points.every(p => p.x < -1) || points.every(p => p.x > this.width+1) ||
            points.every(p => p.y < -1) || points.every(p => p.y > this.height+1)) continue;
        for (const face of visible) {
          if (!(mask&face.mask)) continue;
          const color = box[face.color] || (face.normal[0] !== 0 && box.side) || box.color;
          const push = (vertices, material) => polygons.push({
            points:vertices,
            depth:vertices.reduce((total,p) => total+p.depth,0)/4,
            color:shaded(material,face.shade)
          });
          const strips = box[face.color+"Strips"];
          if (strips) {
            const sideX = box.x+face.normal[0]*box.w/2;
            const lo = box.y-box.h/2, hi = box.y+box.h/2;
            for (const strip of strips) {
              const a = box.z+(strip.start-.5)*box.d;
              const b = box.z+(strip.end-.5)*box.d;
              push([this.project(sideX,lo,a),this.project(sideX,hi,a),
                this.project(sideX,hi,b),this.project(sideX,lo,b)],strip.color || color);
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
    backColors=null,leftColors=null,rightColors=null} = {}) {
    const boxes = [];
    const pixel = (col,row) => {
      if (col < 0 || col >= width || row < 0 || row >= height) return "";
      return colors[row*width+(flip ? width-1-col : col)];
    };
    const backPixel = (col,row) => backColors?.[row*width+(flip ? col : width-1-col)] || "";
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
        const back = backPixel(col,row);
        const top = !pixel(col,row-1);
        const bottom = !pixel(col,row+1);
        while (++col < width && pixel(col,row) === color &&
          backPixel(col,row) === back && !pixel(col,row-1) === top && !pixel(col,row+1) === bottom) {}
        const mask = 48 | (top ? 8 : 0) | (bottom ? 4 : 0) |
          (!pixel(start-1,row) ? 1 : 0) | (!pixel(col,row) ? 2 : 0);
        boxes.push({
          x:x+((start+col)/2-width/2)*scale,
          y:y+(height-row-.5)*scale,z,
          w:(col-start)*scale,h:scale,d:depth,color,mask,
          back,leftStrips,rightStrips
        });
      }
    }
    return boxes;
  }
  window.Voxel3D = {View,sprite};
})();
