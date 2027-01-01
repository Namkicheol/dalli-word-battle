(() => {
  const gold = "#ffe585";
  const themes = [
    {accent:"#84bc4d", glow:"#c6ed9a"},
    {accent:"#8a75c1", glow:"#9ce8ef"},
    {accent:"#cf5b39", glow:"#ffc470"},
    {accent:"#9bd4e5", glow:"#f0fcff"},
    {accent:"#dba963", glow:"#ffe1a2"},
    {accent:"#4bad9a", glow:"#baffec"},
    {accent:"#9b8fc7", glow:"#cafff8"},
    {accent:"#e45438", glow:"#ffd278"},
    {accent:"#51d8ff", glow:"#fff5ad"}
  ];

  function makeScene() {
    const boxes = [];
    const billboards = [];
    function cube(x,y,z,w,h,d,color,top,mask=63) {
      boxes.push({x,y,z,w,h,d,color,top,mask});
    }
    function text(x,y,z,word,size,color="#fffbed") {
      if (word) billboards.push({x,y,z,text:word,size,color});
    }
    return {boxes,billboards,cube,text};
  }

  function addSprite(scene,sprite,x,y,z,scale,depth,flip=false,bodyVolume=false,forwardArms=0) {
    if (!sprite?.colors?.length) return;
    const {colors,width,height,backColors,leftColors,rightColors,extraFaces,outlineFree=false} = sprite;
    scene.boxes.push(...Voxel3D.sprite(colors,width,height,{
      x,y,z,scale,depth,flip,backColors,leftColors,rightColors,extraFaces,bodyVolume,forwardArms,outlineFree
    }));
  }

  function rotation(x,y,z,angleX=0,angleZ=0) {
    return {x,y,z,cosX:Math.cos(angleX),sinX:Math.sin(angleX),cosZ:Math.cos(angleZ),sinZ:Math.sin(angleZ)};
  }

  function rotateBoxes(scene,start,pivot) {
    for (let i=start;i<scene.boxes.length;i++) scene.boxes[i].rotation = pivot;
  }

  function addCape(scene,player,x,y,z,scale,depth,flutter=0,flying=false) {
    if (player.outfit?.cape !== "redCape") return;
    const red = "#c73541", highlight = "#ed5254", fold = "#98243b";
    const neck = y+(player.height-12)*scale;

    // The shoulder drapes attach the cape to the upper torso. Below them,
    // progressively wider fabric sections hang behind the body and armor.
    for (const side of [-1,1]) {
      scene.cube(x+side*4.2*scale,neck-.25*scale,z-.06*depth,
        1.5*scale,.65*scale,depth*1.05,red,highlight);
    }
    const sections = [
      {width:9.3,height:1.5,offset:.66},
      {width:10.5,height:2.5,offset:.74},
      {width:11.7,height:2.8,offset:.84},
      {width:13.1,height:2.2,offset:.94}
    ];
    let top = neck;
    let trailingZ = z-depth*.55;
    for (const [index,section] of sections.entries()) {
      const width = section.width*scale;
      const height = section.height*scale;
      if (flying) {
        const angle = .95+Math.sin(flutter-index*.85)*.22;
        const centerY = top-height*Math.cos(angle)/2;
        const back = trailingZ-height*Math.sin(angle)/2;
        const start = scene.boxes.length;
        scene.cube(x,centerY,back,width,height,depth*.16,red,highlight);
        for (const side of [-1,1]) scene.cube(x+side*width*.36,centerY,back-depth*.09,width*.16,height,depth*.10,fold,red);
        rotateBoxes(scene,start,rotation(x,centerY,back,angle));
        top -= height*Math.cos(angle);
        trailingZ -= height*Math.sin(angle);
        continue;
      }
      const back = z-depth*(section.offset+index*.032*flutter);
      const centerY = top-height/2;
      scene.cube(x,centerY,back,width,height,depth*.21,red,highlight);
      // Raised fabric folds catch the light on both sides of the back.
      for (const side of [-1,1]) {
        scene.cube(x+side*width*.36,centerY,back-depth*.09,
          width*.16,height,depth*.10,fold,red);
      }
      top -= height;
    }
  }

  function addGear(scene,player,x,y,z,scale,depth) {
    if (!player.gear) return;
    const equipment = Object.fromEntries(player.gear.map(gear => [gear.id,gear]));
    // Chest armor wraps around all four sides of the torso.
    if (equipment.armor) {
      const armor = equipment.armor;
      const armorColor = armor.colors[3*armor.width+4] || "#5375ca";
      const armorHighlight = armor.colors[2*armor.width+3] || "#9abdfa";
      addSprite(scene,armor,x-.5*scale,y+4*scale,z+depth*.54,scale,depth*.19);
      addSprite(scene,armor,x-.5*scale,y+4*scale,z-depth*.54,scale,depth*.19,true);
      for (const side of [-1,1]) {
        scene.cube(x+side*4.8*scale,y+7.5*scale,z,
          1.35*scale,6.5*scale,depth*1.21,armorColor,armorHighlight);
        scene.cube(x+side*5.0*scale,y+10.7*scale,z,
          2.2*scale,1.4*scale,depth*1.3,armorColor,armorHighlight);
      }
    }
    if (equipment.shield) {
      addSprite(scene,equipment.shield,x-8*scale,y+4.5*scale,z+depth*.54,scale,depth*.28);
    }
    if (equipment.sword) {
      addSprite(scene,equipment.sword,x+10.4*scale,y+4.5*scale,z+depth*.47,scale,depth*.23);
    }
    if (equipment.shoe) {
      for (const dx of [-4,3]) {
        addSprite(scene,equipment.shoe,x+dx*scale,y,z+depth*.13,scale,depth*.95);
      }
    }
  }

  function dragonWing(scene,x,y,z,side,size=1,flap) {
    const start = scene.boxes.length;
    const shadow = "#60273e", ridge = "#c65751", wing = "#7f304f", wingEdge = "#461e35", horn = "#ead6a0";
    const block = (dx,dy,dz,w,h,d,color,top) => scene.cube(
      x+side*dx*size,y+dy*size,z+dz*size,w*size,h*size,d*size,color,top);
    block(.57,1.40,-.23,.35,.32,.33,shadow,ridge);
    block(.76,1.70,-.34,.32,.34,.19,wingEdge,ridge);
    block(.96,1.91,-.42,.27,.31,.17,wingEdge,ridge);
    block(1.19,2.07,-.48,.29,.17,.16,wingEdge,ridge);
    block(1.38,2.03,-.53,.15,.14,.13,horn);
    block(.74,1.49,-.39,.28,.39,.10,wing,"#c45462");
    block(.98,1.59,-.46,.28,.50,.10,wing,"#c45462");
    block(1.22,1.75,-.51,.26,.46,.10,"#a53f57","#d45d63");
    block(.92,1.36,-.46,.12,.10,.13,wingEdge);
    block(1.16,1.51,-.51,.10,.15,.13,wingEdge);
    if (flap !== undefined) rotateBoxes(scene,start,rotation(x+side*.57*size,y+1.4*size,z-.23*size,0,side*flap));
  }

  function dragon(scene,x,y,z,flap) {
    const scale = "#a83c49", ridge = "#c65751", shadow = "#60273e";
    const belly = "#e99b5c";
    const horn = "#ead6a0", claw = "#f4dfab";
    const block = (dx,dy,dz,w,h,d,color,top) =>
      scene.cube(x+dx,y+dy,z+dz,w,h,d,color,top);

    // A thick body, raised neck and projecting muzzle form the dragon's silhouette.
    block(0,.78,-.11,.78,.77,1.12,shadow,scale);
    block(0,1.03,.08,.92,.66,.94,scale,ridge);
    block(0,1.03,.56,.63,.56,.22,belly,"#ffc785");
    block(0,1.41,.38,.65,.65,.66,scale,ridge);
    block(0,1.75,.55,.88,.64,.72,scale,ridge);
    block(0,1.68,.99,.72,.37,.46,ridge,"#db705c");
    block(0,1.45,.99,.73,.12,.43,shadow);
    block(0,1.37,.98,.69,.11,.39,scale);
    for (const side of [-1,1]) {
      // Forelegs, haunches and three ivory claws on each front foot.
      const legsStart = scene.boxes.length;
      block(side*.34,.42,.40,.25,.66,.28,scale,ridge);
      block(side*.34,.10,.52,.35,.20,.43,shadow,ridge);
      block(side*.40,.42,-.46,.38,.65,.43,scale,ridge);
      block(side*.40,.10,-.31,.38,.18,.43,shadow);
      for (const offset of [-.11,0,.11]) {
        block(side*.34+offset,.075,.76,.08,.09,.12,claw);
        block(side*.4+offset,.075,-.07,.08,.09,.13,claw);
      }

      if (flap !== undefined) {
        const front = rotation(x+side*.34,y+.75,z+.4,-1.15,side*.15);
        const back = rotation(x+side*.40,y+.74,z-.46,1.25,side*.18);
        for (let i=legsStart;i<scene.boxes.length;i++) {
          const leg = scene.boxes[i];
          leg.rotation = leg.z>z ? front : back;
        }
      }

      // Hooded eyes, teeth, nostrils and stepped bone-colored horns.
      block(side*.27,1.9,.908,.26,.19,.055,shadow);
      block(side*.27,1.90,.941,.17,.11,.035,"#ffc243");
      block(side*.27,1.9,.964,.046,.115,.015,"#361729");
      block(side*.453,1.90,.60,.028,.14,.16,"#efad38");
      block(side*.20,1.77,1.224,.11,.08,.025,"#572437");
      block(side*.23,1.46,1.15,.10,.12,.10,horn);
      block(side*.30,2.11,.30,.21,.24,.22,"#b77b59",horn);
      block(side*.32,2.26,.23,.16,.20,.16,horn);
      block(side*.35,2.39,.17,.09,.12,.10,"#fff0bc");

      // The bony wing arms rise from the shoulders, then the thin membrane
      // spreads in stepped sections toward the outer tips and trailing edge.
      dragonWing(scene,x,y,z,side,1,flap);
    }

    // Segmented tail and dorsal scales give the rear view real depth.
    block(0,.66,-.78,.45,.42,.43,scale,ridge);
    block(.08,.52,-1.08,.31,.29,.35,shadow,ridge);
    block(.20,.42,-1.32,.23,.22,.23,scale,ridge);
    block(.31,.50,-1.48,.18,.25,.16,shadow,ridge);
    for (const [height,depth] of [[1.51,-.38],[1.47,-.67],[.92,-.91],[.73,-1.15]]) {
      block(0,height,depth,.14,.19,.17,horn);
    }
    for (const [height,depth] of [[.82,.68],[1.02,.68],[1.22,.68]]) {
      block(0,height,depth,.57,.045,.018,"#bd7152");
    }
  }

  function glowingColor(color,amount) {
    const value = parseInt(color.slice(1),16);
    const light = [255,245,192];
    const source = [value>>16,(value>>8)&255,value&255];
    return "#"+source.map((channel,i) => Math.round(channel+(light[i]-channel)*amount)
      .toString(16).padStart(2,"0")).join("");
  }

  function defeatedDragon(scene,x,y,z,winAge,motion) {
    const age = motion ? Math.max(0,winAge)/1000 : 3.1;
    const burstTime = .95;
    const centerY = y+1.18;
    const lightColors = ["#fff7cd","#ffd777","#eab6ff","#ff9c56"];

    if (age < burstTime) {
      const start = scene.boxes.length;
      dragon(scene,x,y+.24*age,z);
      const charge = Math.min(1,Math.round(age/burstTime*16)/16);
      for (let i=start;i<scene.boxes.length;i++) {
        const box = scene.boxes[i];
        box.color = glowingColor(box.color,.12+.86*charge);
        box.top = glowingColor(box.top || box.color,.30+.70*charge);
        box.softLight = true;
      }
      // Short bars of light grow outward as the dragon charges up.
      for (let i=0;i<9;i++) {
        const angle = i*Math.PI*2/9+.18;
        const radius = .82+charge*.67;
        const px = x+Math.cos(angle)*radius;
        const py = centerY+Math.sin(angle)*radius+.22*charge;
        const first = scene.boxes.length;
        scene.cube(px,py,z-.06+(i%3)*.12,.07+.09*charge,.16+.60*charge,.095,
          lightColors[i%lightColors.length],"#fffbe8");
        rotateBoxes(scene,first,rotation(px,py,z-.06+(i%3)*.12,0,angle-Math.PI/2));
      }
    } else if (age < 2.55) {
      // Break the original body into moving, individually rotating voxel pieces.
      const start = scene.boxes.length;
      dragon(scene,x,y+.23,z);
      const parts = scene.boxes.splice(start);
      const t = Math.min(1,(age-burstTime)/1.60);
      const distance = 1.55*(1-Math.exp(-3*t));
      const shrink = .77*(1-t*.82);
      for (const [i,part] of parts.entries()) {
        const dx = part.x-x, dy = part.y-centerY, dz = part.z-z;
        const angle = i*2.39996;
        const size = Math.hypot(dx,dy,dz) || 1;
        const px = x+dx+(dx/size*.76+Math.cos(angle)*.24)*distance;
        const py = Math.max(.10,part.y+(dy/size*.54+.55)*distance-1.00*t*t);
        const pz = z+dz+(dz/size*.72+Math.sin(angle)*.24)*distance;
        scene.boxes.push({
          x:px,y:py,z:pz,w:part.w*shrink,h:part.h*shrink,d:part.d*shrink,
          color:glowingColor(part.color,Math.max(.18,.86-t*.68)),
          top:lightColors[i%lightColors.length],mask:63,softLight:true,
          rotation:rotation(px,py,pz,t*(i%3-1)*2.7,t*(i%5-2)*1.4)
        });
      }
    }

    // Three successive showers of gold, violet and white sparks follow the
    // shockwaves in the defeat effect, then fade out of the arena.
    for (const [pulse,started] of [.95,1.79,2.39].entries()) {
      const t = (age-started)/1.35;
      if (t < 0 || t >= 1) continue;
      const radius = .22+1.91*Math.pow(t,.65);
      for (let i=0;i<18;i++) {
        const angle = i*Math.PI*2/18+pulse*.43;
        const size = (.20+(i%3)*.027)*(1-t*.83);
        const py = Math.max(.15,centerY+Math.sin(angle)*radius*.72+.45*t);
        scene.cube(x+Math.cos(angle)*radius,py,z+Math.sin(i*2.4)*radius*.67,
          size,size,size,lightColors[(i+pulse)%4],"#fffbe8");
      }
    }
  }

  function flyingAvatar(scene,avatar,x,y,z,scale,depth,flap,flutter) {
    if (avatar.kind === "dragon") {
      // Replace the preset's flat wing pixels with articulated solid wings.
      const colors = avatar.colors.map((color,i) => {
        const row = Math.floor(i/avatar.width), col = i%avatar.width;
        return row>=11 && row<=16 && (col<6 || col>=14) ? "" : color;
      });
      const start = scene.boxes.length;
      addSprite(scene,{...avatar,colors},x,y,z,scale,depth,false,true);
      for (let i=start;i<scene.boxes.length;i++) {
        const box = scene.boxes[i];
        if (box.y < y+3*scale) {
          const side = Math.sign(box.x-x);
          box.rotation = rotation(x+side*2.7*scale,y+3*scale,z,1.1,side*.18);
          box.mask = 63;
        }
      }
      for (const side of [-1,1]) {
        const foreStart = scene.boxes.length;
        const legColor = avatar.colors[17*avatar.width+Math.floor(avatar.width/2)-3] || "#a83c49";
        scene.cube(x+side*.33,y+.8,z+.20,.22,.55,.22,legColor,"#c65751");
        scene.cube(x+side*.33,y+.53,z+.27,.25,.15,.31,legColor,"#ead6a0");
        rotateBoxes(scene,foreStart,rotation(x+side*.33,y+1.05,z+.2,-1.2,side*.16));
        dragonWing(scene,x,y-.12,z-.1,side,.84,flap);
      }
    } else {
      addSprite(scene,avatar,x,y,z,scale,depth,false,true,.82);
    }
    addCape(scene,avatar,x,y,z,scale,depth,flutter,true);
    addGear(scene,avatar,x,y,z,scale,depth);
  }

  function headTop(avatar,scale) {
    const mid = Math.floor(avatar.width/2);
    for (let row=0;row<avatar.height;row++) {
      if (avatar.colors?.slice(row*avatar.width+mid-2,row*avatar.width+mid+2).some(Boolean)) {
        return (avatar.height-row)*scale;
      }
    }
    return avatar.height*scale;
  }

  function star(scene,x,y,z,size,color) {
    scene.cube(x,y,z,size*.33,size,size*.33,color);
    scene.cube(x,y,z,size*.86,size*.3,size*.33,color);
    scene.cube(x,y,z,size*.33,size*.3,size*.86,color);
  }

  function guardian(scene,x,y,z,time) {
    const blue="#3567c6", indigo="#393f9c", ice="#8aedff", amber="#ecad39";
    const block = (dx,dy,dz,...args) => scene.cube(x+dx,y+dy,z+dz,...args);
    const pulse = Math.sin(time*3);
    block(0,1.25,0,1.03,.90,.67,indigo,blue);
    block(0,1.49,0,1.26,.19,.79,blue,ice);
    block(0,.87,0,1.1,.14,.75,amber,gold);
    block(0,1.97,0,.88,.62,.69,blue,ice);
    block(0,1.98,.36,.74,.33,.10,indigo);
    block(0,2.21,.41,.16,.33,.12,amber,gold);
    block(0,2.25,.47,.1,.14,.08,ice);
    block(0,1.25,.38,.47,.47,.13,amber,gold);
    star(scene,x,y+1.25,z+.49,.45+.06*pulse,"#fffad2");
    for (const s of [-1,1]) {
      block(s*.2,1.99,.422,.23,.095,.05,"#c5ffff");
      block(s*.47,2.22,0,.16,.4,.31,amber,gold);
      block(s*.55,2.47,0,.10,.19,.18,gold);
      block(s*.31,.49,0,.41,.68,.47,blue,ice);
      block(s*.32,.18,.08,.49,.3,.66,indigo,ice);
      block(s*.32,.29,.09,.5,.07,.66,amber,gold);
      const bob = .06*Math.sin(time*3+s);
      block(s*.83,1.5+bob,0,.51,.46,.72,blue,ice);
      block(s*.83,1.65+bob,0,.55,.08,.76,amber,gold);
      block(s*.9,1.1+bob,0,.29,.33,.42,ice);
      block(s*.94,.83+bob,.03,.49,.47,.61,indigo,blue);
      block(s*.94,.96+bob,.04,.51,.10,.63,amber,gold);
      for (let i=0;i<3;i++) {
        block(s*(.67+i*.23),1.75+i*.18+bob,-.36,.18,.69-i*.07,.23,blue,ice);
        star(scene,x+s*(.79+i*.3),y+2.29+Math.sin(time+i)*.13,z-.36,.13+i*.025,gold);
      }
    }
  }

  function legendaryGear(scene,avatar,x,y,z,scale,depth,legendary,time) {
    if (!legendary) return;
    const head = y+headTop(avatar,scale);
    const block = (dx,dy,dz,w,h,d,color,top) =>
      scene.cube(x+dx*scale,head+dy*scale,z+dz*scale,w*scale,h*scale,d*scale,color,top);
    if (legendary==="crown") {
      block(0,.18,0,10,1.35,depth/scale+.5,"#de9829",gold);
      for (let i=-2;i<=2;i++) {
        const height = i===0 ? 3.9 : Math.abs(i)===2 ? 3 : 1.7;
        block(i*2,height/2+.72,0,1.6,height,2,"#ffca45",gold);
        block(i*2,height+.85,0,1,1,1,"#fff9bd");
      }
      block(0,.7,depth/(2*scale)+.5,1.9,1.9,1,"#65eafa","#eeffff");
      for (const side of [-1,1]) star(scene,x+side*6*scale,head+(3+Math.sin(time*4+side))*scale,z,1.75*scale,gold);
      return;
    }
    const sun = legendary==="sun";
    const edge = sun ? "#ffe15c" : "#dfffff";
    const feather = sun ? "#ff8533" : "#7adfff";
    const shadow = sun ? "#ee4730" : "#4a9ce5";
    const shoulder = y+(avatar.height-12)*scale;
    const back = z-depth*.65;
    for (const side of [-1,1]) {
      const first = scene.boxes.length;
      for (let i=0;i<6;i++) {
        const dx = (4+i*1.85)*side;
        const length = [5,7,8,7,5,3][i];
        const top = i*1.6+.5;
        const p = x+dx*scale, q = shoulder+top*scale, r = back-i*.48*scale;
        scene.cube(p,q-length*scale*.5,r,2*scale,length*scale,1.54*scale,feather,edge);
        scene.cube(p,q,r,2*scale,scale,1.66*scale,edge);
        scene.cube(p,q-(length+.35)*scale,r,1.66*scale,1.65*scale,1.43*scale,shadow,feather);
        scene.cube(p,q-(length*.5)*scale,r+.85*scale,scale,2.3*scale,scale*.46,edge);
      }
      rotateBoxes(scene,first,rotation(x+side*4*scale,shoulder,back,0,side*Math.sin(time*4)*.18));
      star(scene,x+side*15*scale,shoulder+(7+Math.sin(time*4))*scale,back,1.9*scale,edge);
    }
  }

  const eggSpots = {
    dragon:["#16bfae","#72f3d1"],griffin:["#d38836","#ffeac2"],
    owl:["#99635d","#edab57"],pegasus:["#aa83d8","#ec9db8"],
    phoenix:["#ef482d","#ff9a2b"],skywhale:["#5389d5","#4acee1"],
    butterfly:["#7752c5","#ed87b5"],bee:["#f2b934","#393441"],
    ladybug:["#ed4045","#292c3b"],beetle:["#168d91","#153b4a"]
  };

  // Local units keep the hatchling, flying mount and jump companion in proportion.
  function petModel(scene,x,y,z,size,stage,time,mounted,kind,windAge) {
    const block = (dx,dy,dz,w,h,d,color,top) => {
      scene.cube(x+dx*size,y+dy*size,z+dz*size,w*size,h*size,d*size,color,top);
      if (d<=.12 && dz>.22) scene.boxes.at(-1).faceCenter=x;
    };
    if (kind==="mantis") {
      const leaf="#63bc3b", lime="#a2e958", pale="#e9ffa0", deep="#217047";
      const gusting=windAge<650;
      const sway=Math.sin(time*3)*.04;
      // Segmented abdomen and long neck under a broad triangular face.
      block(0,.65,-.28,.47,.4,1.17,deep,leaf);
      block(0,.69,-.94,.29,.28,.38,leaf,lime);
      block(0,.91,.17,.37,.81,.4,leaf,lime);
      block(0,.91,.39,.21,.58,.06,pale);
      block(0,1.51+sway,.36,1.11,.38,.68,leaf,lime);
      block(0,1.29+sway,.41,.77,.23,.59,lime);
      block(0,1.15+sway,.48,.42,.14,.43,pale);
      block(0,1.29+sway,.72,.21,.05,.04,deep);
      for (const s of [-1,1]) {
        block(s*.44,1.54+sway,.65,.36,.37,.28,pale,"#f6ffce");
        block(s*.44,1.56+sway,.81,.21,.24,.065,"#163449");
        block(s*.4,1.62+sway,.86,.08,.09,.04,"#fffdf2");
        block(s*.2,1.82+sway,.32,.06,.29,.07,deep);
        block(s*.28,1.98+sway,.32,.18,.08,.08,deep);
        block(s*.4,2.04+sway,.32,.11,.14,.12,lime);
        for (const leg of [-.61,.02]) {
          block(s*.4,.59,leg,.46,.14,.16,leaf);
          block(s*.64,.34,leg,.13,.55,.14,deep);
          block(s*.68,.07,leg+.07,.23,.13,.29,leaf);
        }
        const front=scene.boxes.length;
        block(s*.48,.87,.47,.55,.16,.21,deep);
        block(s*.77,1.11,.53,.2,.64,.24,leaf,lime);
        block(s*.75,1.46,.55,.18,.16,.22,lime);
        block(s*.66,1.24,.73,.11,.42,.11,pale);
        block(s*.59,1.04,.73,.12,.16,.13,pale);
        rotateBoxes(scene,front,rotation(x+s*.28*size,y+.9*size,z+.46*size,0,
          -s*(gusting ? .9+.45*Math.sin(windAge*.032) : .15+.11*Math.sin(time*4))));
        const wing=scene.boxes.length;
        block(s*.23,.89,-.48,.34,.12,1.31,leaf,lime);
        if (gusting) {
          block(s*.83,.91,-.46,.91,.08,.87,"#cdffd5");
          block(s*1.32,.94,-.56,.28,.09,.52,"#efff9f");
          rotateBoxes(scene,wing,rotation(x+s*.18*size,y+.88*size,z-.43*size,0,s*(.6+.6*Math.sin(windAge*.035))));
        }
      }
      return;
    }
    if (stage>=2 && kind==="butterfly") {
      const flap=Math.sin(time*7+(windAge<650 ? windAge*.016 : 0));
      const dark="#41385e", body="#8c75af", light="#dac5ec";
      block(0,.69,-.1,.6,.86,1.05,body,light);
      block(0,1.19,.47,.91,.75,.7,"#ae94c5",light);
      block(0,1.03,.84,.48,.22,.08,"#f4d8ed");
      for (const s of [-1,1]) {
        block(s*.25,1.27,.835,.14,.19,.05,dark);
        block(s*.22,1.32,.866,.05,.06,.025,"#ffffff");
        block(s*.35,1.07,.84,.12,.07,.03,"#ef9dbe");
        block(s*.25,1.68,.43,.09,.3,.09,dark);
        block(s*.31,1.84,.43,.17,.13,.14,"#f3b9de");
        for (const leg of [-.44,-.05,.32]) block(s*.34,.19,leg,.12,.32,.12,dark);
        const first=scene.boxes.length;
        block(s*.68,1.15,-.29,.65,.98,.15,"#4869d2","#85b7ff");
        block(s*1.02,1.3,-.29,.48,.86,.15,"#6359c9","#91c2ff");
        block(s*1.27,1.32,-.29,.25,.62,.15,"#7452b9","#a4c8ff");
        block(s*.72,.67,-.29,.59,.54,.15,"#7e5cc4","#b58ae4");
        block(s*1.04,.65,-.29,.39,.43,.15,"#5f7cdd","#a4caff");
        block(s*1.21,.7,-.29,.16,.25,.15,"#6654b9");
        block(s*.96,1.37,-.19,.27,.29,.04,"#fbe17d");
        block(s*.96,1.37,-.16,.12,.13,.025,"#ed87b5");
        block(s*.76,.7,-.19,.2,.19,.04,"#bdf2ee");
        rotateBoxes(scene,first,rotation(x+s*.38*size,y+1.04*size,z-.29*size,0,s*(.1+.35*flap)));
      }
      if (mounted) {
        block(0,1.19,-.42,.84,.14,.72,"#a95e59","#f7c879");
        for (const s of [-1,1]) block(s*.42,1,-.42,.1,.35,.19,"#bc8060");
      }
      return;
    }
    if (stage>=2 && kind==="bee") {
      const flap=Math.sin(time*12+(windAge<650 ? windAge*.025 : 0));
      const dark="#393441", gold="#f2b934", cream="#fff1ca";
      for (let i=0;i<5;i++) {
        const w=i===0 ? .82 : 1.02;
        block(0,.69,-.78+i*.28,w,.86,.28,i%2 ? dark : gold,i%2 ? "#59505a" : "#ffe078");
      }
      block(0,1.05,.64,.9,.75,.65,gold,"#ffe078");
      block(0,.88,.99,.53,.2,.07,cream);
      for (const s of [-1,1]) {
        block(s*.26,1.13,.99,.15,.19,.05,dark);
        block(s*.23,1.18,1.02,.05,.06,.025,"#ffffff");
        block(s*.35,.94,1,.11,.07,.03,"#f2938d");
        block(s*.25,1.52,.56,.08,.25,.08,dark);
        block(s*.3,1.65,.56,.14,.12,.13,dark);
        for (const leg of [-.59,-.18,.25]) block(s*.42,.2,leg,.13,.34,.13,dark);
        const first=scene.boxes.length;
        block(s*.63,1.11,-.37,.52,.15,.64,"#b9e8f1","#f3ffff");
        block(s*.91,1.13,-.48,.36,.12,.5,"#d4f5f6","#ffffff");
        block(s*.72,1.13,-.03,.46,.13,.4,"#caedf2","#ffffff");
        rotateBoxes(scene,first,rotation(x+s*.4*size,y+1.1*size,z-.3*size,0,s*(.18+.4*flap)));
      }
      block(0,.61,-1.02,.23,.2,.28,dark);
      block(0,.61,-1.2,.1,.1,.18,"#736171");
      if (mounted) {
        block(0,1.19,-.42,.98,.16,.8,"#a95e59","#f7c879");
        for (const s of [-1,1]) block(s*.49,.99,-.42,.1,.38,.2,"#bc8060");
      }
      return;
    }
    if (stage>=2 && (kind==="ladybug" || kind==="beetle")) {
      const lady = kind==="ladybug", adult = stage===4;
      const dark = lady ? "#292c3b" : "#153b4a";
      const shell = lady ? "#ed4045" : "#168d91";
      const shine = lady ? "#ff7970" : "#65d9c7";
      const moving = windAge<650;
      const flap = moving ? .48+.34*Math.sin(windAge*.03) : 0;
      // Rounded, stepped abdomen and a separate friendly head face toward +Z.
      block(0,.49,-.16,1.34,.53,1.6,dark,lady?"#414351":"#27616b");
      block(0,.64,-.19,1.45,.35,1.55,shell,shine);
      block(0,.69,.67,1.05,.66,.68,dark,lady?"#494b59":"#286d74");
      block(0,.55,1.005,.58,.24,.09,lady?"#41414e":"#225966");
      for (const s of [-1,1]) {
        // Six short articulated legs remain below the shell silhouette.
        for (const dz of [-.67,-.08,.5]) {
          const step = .035*Math.sin(time*6+dz*5+s);
          block(s*.76,.35+step,dz,.31,.16,.19,dark);
          block(s*.86,.18+step,dz+.04,.18,.29,.22,dark);
          block(s*.91,.07,dz+.11,.24,.12,.3,dark);
        }
        block(s*.3,.77,1.025,.2,.25,.065,"#fffdf3");
        block(s*.3,.77,1.065,.115,.16,.035,"#172430");
        block(s*.27,.83,1.089,.045,.05,.02,"#ffffff");
        block(s*.43,.57,1.02,.14,.07,.035,lady?"#f18e85":"#71cfc1");
        for (let row=-1;row<=1;row++) {
          const top=row===0 ? 1.17 : 1.09, dz=-.19+row*.46;
          const dx=row===0 ? .43 : .31;
          block(s*.34,top-.16,dz,.64,.32,.46,shell,shine);
          block(s*dx,top+.025,dz,.21,.06,.23,lady ? dark : shell);
        }
        if (lady) {
          block(s*.53,.86,.595,.17,.19,.045,dark);
          block(s*.37,1.14,.66,.09,.3,.09,dark);
          block(s*.43,1.32,.66,.16,.11,.13,dark);
        } else {
          block(s*.45,.95,.56,.11,.12,.05,shine);
        }
        if (moving) {
          const wing = scene.boxes.length;
          block(s*.97,1.02,-.2,.72,.08,.94,lady?"#ffe5c5":"#b4f8df");
          block(s*1.23,1.03,-.3,.27,.09,.62,lady?"#fff4db":"#d6fff0");
          rotateBoxes(scene,wing,rotation(x+s*.63*size,y+1.02*size,z-.2*size,0,s*flap));
        }
      }
      // A narrow central seam keeps the two wing cases legible from above.
      block(0,1.02,-.2,.045,.29,1.28,dark);
      if (!lady) {
        // The raised central horn branches into two unmistakable prongs.
        block(0,1.12,.66,.27,.29,.3,dark,shine);
        block(0,1.32,.84,.23,.28,.29,dark,shine);
        block(0,1.5,1.03,.2,.22,.28,dark,shine);
        for (const s of [-1,1]) {
          block(s*.14,1.64,1.17,.19,.14,.26,dark,shine);
          block(s*.22,1.76,1.26,.12,.22,.17,dark,shine);
        }
        if (adult) block(0,1.28,.79,.075,.19,.045,shine);
      }
      if (mounted) {
        block(0,1.18,-.42,.88,.13,.65,"#a85b3e","#f6c97b");
        for (const s of [-1,1]) block(s*.48,1.02,-.42,.1,.36,.16,"#c98047","#ffe1a0");
      }
      return;
    }
    if (kind==="corgi") {
      const fur="#d88743", light="#fff1d5", dark="#553d36";
      block(0,.57,-.14,.96,.66,1.48,fur,"#f3ab60");
      block(0,.9,.52,1.04,.76,.81,fur,"#f3ab60");
      block(0,.81,.94,.77,.32,.16,light);
      block(0,.86,1.045,.17,.11,.07,dark);
      block(0,1.1,.945,.15,.31,.07,light);
      for (const s of [-1,1]) {
        block(s*.38,1.43,.46,.3,.44,.3,fur);
        block(s*.38,1.46,.625,.15,.24,.045,"#eaa197");
        block(s*.29,1.03,.94,.14,.18,.05,dark);
        block(s*.27,1.08,.975,.055,.055,.025,"#ffffff");
        for (const leg of [-.63,.44]) {
          block(s*.34,.21,leg,.3,.4,.36,fur);
          block(s*.34,.1,leg+.05,.32,.18,.4,light);
        }
      }
      block(.1+Math.sin(time*5)*.08,.79,-.95,.27,.23,.24,light);
      return;
    }
    if (kind==="rabbit") {
      const fur="#e8e4f5", light="#fff9ff", pink="#eeb2c9";
      block(0,.57,-.1,.83,.76,1.04,fur,light);
      block(0,1.12,.38,.98,.77,.77,light);
      block(0,.97,.79,.46,.23,.13,fur,light);
      block(0,1.05,.875,.13,.09,.045,pink);
      for (const s of [-1,1]) {
        const sway=Math.sin(time*2+s)*.035;
        block(s*.29+sway,1.8,.3,.25,.69,.23,fur,light);
        block(s*.29+sway,1.81,.43,.12,.45,.035,pink);
        block(s*.3,1.18,.785,.13,.19,.045,"#4b4561");
        block(s*.28,1.23,.815,.05,.055,.025,"#ffffff");
        block(s*.3,.19,-.36,.3,.36,.45,fur);
        block(s*.31,.1,.39,.32,.19,.49,light);
      }
      block(.12+Math.sin(time*3)*.035,.53,-.75,.33,.34,.31,light);
      return;
    }
    if (kind==="panda") {
      const black="#303640", white="#f8f6ec";
      block(0,.63,-.1,.99,.83,1.24,white);
      block(0,.66,.38,1.01,.7,.43,black);
      block(0,1.19,.5,1.09,.82,.79,white);
      block(0,1.05,.93,.44,.25,.15,white);
      block(0,1.13,1.025,.17,.1,.06,black);
      for (const s of [-1,1]) {
        block(s*.4,1.68,.43,.3,.29,.3,black);
        block(s*.32,1.24,.91,.28,.32,.06,black);
        block(s*.32,1.27,.95,.11,.14,.035,"#ffffff");
        block(s*.31,1.29,.973,.055,.07,.02,"#29303a");
        for (const leg of [-.49,.4]) block(s*.37,.23,leg,.33,.46,.41,black);
      }
      block(.1+Math.sin(time*3)*.025,.63,-.79,.23,.23,.2,white);
      return;
    }
    if (kind==="elephant") {
      const skin="#9daebc", light="#c8d3d7", pink="#dcaeb3";
      block(0,.66,-.13,1.02,.91,1.31,skin,light);
      block(0,1.15,.51,.96,.83,.79,skin,light);
      for (const s of [-1,1]) {
        block(s*.58,1.17,.41,.34,.7,.32,skin,light);
        block(s*.61,1.16,.59,.2,.48,.045,pink);
        block(s*.3,1.28,.92,.13,.18,.05,"#384853");
        block(s*.28,1.33,.955,.055,.055,.025,"#ffffff");
        for (const leg of [-.52,.4]) {
          block(s*.37,.27,leg,.31,.54,.37,skin,light);
          block(s*.37,.08,leg+.06,.32,.12,.39,light);
        }
      }
      const sway=Math.sin(time*2.5)*.055;
      block(sway,.96,1,.26,.43,.23,skin,light);
      block(sway,.75,1.08,.25,.24,.26,skin,light);
      block(sway,.66,1.19,.26,.17,.26,skin,light);
      block(Math.sin(time*3)*.08,.67,-.88,.1,.34,.1,skin);
      return;
    }
    if (kind==="penguin") {
      const sway=Math.sin(time*3)*.035;
      block(0,.72,0,.96,1.14,.82,"#293f59","#49657b");
      block(0,1.38,.08,.91,.75,.79,"#293f59","#49657b");
      block(0,.7,.435,.69,.84,.08,"#f8f1df");
      block(0,1.29,.485,.7,.52,.055,"#f8f1df");
      block(0,1.18,.59,.26,.14,.2,"#ed9c38","#ffc35d");
      for (const s of [-1,1]) {
        block(s*.23,1.44,.525,.13,.19,.045,"#263a4a");
        block(s*.21,1.49,.55,.05,.055,.02,"#ffffff");
        block(s*.32,.1,.23,.35,.2,.54,"#e99839","#ffca69");
        const flipper=scene.boxes.length;
        block(s*(.56+sway),.76,-.04,.2,.7,.49,"#344b64","#58748b");
        if (windAge<650) {
          const angle=(1+Math.sin(windAge*Math.PI/110))*.96;
          rotateBoxes(scene,flipper,rotation(x+s*.55*size,y+1.06*size,z,0,s*angle));
        }
        block(s*.36,1.2,.525,.12,.08,.03,"#f3b3aa");
      }
      return;
    }
    if (kind==="turtle") {
      const nod=Math.sin(time*2.5)*.035;
      block(0,.48,-.16,1.1,.58,1.4,"#527e56","#84a96a");
      block(0,.76,-.16,.9,.19,1.16,"#6e9b5e","#add083");
      block(0,.87,-.16,.5,.08,.7,"#a3c779","#c8e69a");
      block(0,.31,-.13,.91,.18,1.27,"#dfc991");
      block(0,.56+nod,.73,.7,.53,.66,"#83c6a0","#b6e4b6");
      block(0,.45+nod,1.08,.54,.22,.16,"#a7dcaf");
      for (const s of [-1,1]) {
        block(s*.23,.67+nod,1.07,.13,.18,.05,"#234d4b");
        block(s*.21,.72+nod,1.1,.05,.05,.02,"#ffffff");
        block(s*.22,.44+nod,1.17,.06,.05,.025,"#508e78");
        block(s*.58,.15,.4,.42,.3,.49,"#79bd92","#a9daa6");
        block(s*.58,.14,-.64,.37,.28,.4,"#79bd92","#a9daa6");
        block(s*.34,.79,-.16,.07,.06,.86,"#527e56");
      }
      block(0,.78,-.16,.72,.06,.07,"#527e56");
      block(0,.26,-.99,.2,.19,.3,"#79bd92");
      return;
    }
    if (kind==="seal") {
      const wiggle=Math.sin(time*3)*.045;
      block(0,.43,-.12,.98,.72,1.38,"#8cacc0","#bad2dd");
      block(0,.51,.55,.82,.72,.72,"#a6c5d3","#d4e5e9");
      block(0,.32,.91,.65,.32,.18,"#e5ece7");
      block(0,.49,1.02,.17,.11,.08,"#42586a");
      block(0,.35,1.03,.055,.12,.04,"#6c8190");
      for (const s of [-1,1]) {
        block(s*.27,.67,.915,.16,.21,.05,"#304b60");
        block(s*.245,.73,.947,.06,.06,.02,"#ffffff");
        block(s*.29,.42,1.015,.19,.055,.025,"#a4b9bc");
        block(s*(.57+wiggle),.15,-.02,.39,.19,.56,"#82a5b8","#b5ced9");
        block(s*.27,.14,-.91,.49,.18,.43,"#82a5b8","#b5ced9");
      }
      return;
    }
    if (kind==="axolotl") {
      const flutter=Math.sin(time*4)*.04;
      block(0,.43,-.22,.81,.56,1.24,"#f3aeb9","#ffd3d4");
      block(0,.66,.53,1.02,.61,.75,"#ffc8cd","#ffe2df");
      block(0,.49,.92,.72,.2,.1,"#ffe2df");
      block(0,.49,.982,.18,.035,.025,"#b96980");
      for (const s of [-1,1]) {
        block(s*.29,.75,.93,.13,.17,.05,"#604654");
        block(s*.27,.8,.96,.05,.05,.02,"#ffffff");
        block(s*.39,.58,.94,.13,.07,.025,"#ef91a5");
        block(s*.32,.16,.38,.22,.32,.31,"#f3aeb9","#ffd3d4");
        block(s*.32,.16,-.6,.22,.32,.31,"#f3aeb9","#ffd3d4");
        for (let i=0;i<3;i++) {
          block(s*(.59+i*.1),.63+i*.17+flutter,.4-i*.12,.24,.1,.12,"#e77d9c","#ffaac0");
          block(s*(.69+i*.1),.7+i*.17+flutter,.4-i*.12,.1,.2,.13,"#ef91ab");
        }
      }
      block(0,.39,-.97,.48,.37,.39,"#f3aeb9","#ffd3d4");
      block(Math.sin(time*3)*.09,.42,-1.23,.25,.36,.23,"#f8bac5","#ffd9d9");
      return;
    }
    if (stage>=2 && ["phoenix","pegasus","owl","skywhale"].includes(kind)) {
      const adult=stage===4, face=stage===2 ? 1.13 : 1;
      const wave=windAge<650 ? 1.72*Math.sin(windAge*Math.PI/135) : Math.sin(time*(adult ? 5 : 8));
      const phoenix=kind==="phoenix", pegasus=kind==="pegasus", owl=kind==="owl", whale=kind==="skywhale";
      const body=phoenix ? "#e55b38" : pegasus ? "#e7e7ff" : owl ? "#a97b61" : "#779ed3";
      const light=phoenix ? "#ffc45a" : pegasus ? "#ffffff" : owl ? "#f5d5a7" : "#c6eaf2";
      const dark=phoenix ? "#a83f46" : pegasus ? "#a99bd6" : owl ? "#694c55" : "#4e739f";
      if (whale) {
        block(0,.76,-.13,1.25,.91,1.85,body,light);
        block(0,.54,.16,1.08,.3,1.47,light);
        block(0,.88,.91,1.33,.74,.65,body,light);
        block(0,.62,1.245,1.04,.2,.08,light);
        for (const s of [-1,1]) {
          block(s*.4,1.02,1.247,.18,.2,.05,"#283e69");
          block(s*.37,1.08,1.28,.07,.07,.025,"#ffffff");
          block(s*.51,.73,1.255,.14,.07,.03,"#eea9ba");
          const first=scene.boxes.length;
          block(s*.88,.68,-.12,.62,.16,.53,body,light);
          block(s*1.2,.64,-.23,.35,.13,.38,light);
          rotateBoxes(scene,first,rotation(x+s*.58*size,y+.69*size,z-.12*size,0,s*(.16+.35*wave)));
          block(s*.28,.53,-1.2,.57,.14,.43,body,light);
        }
        block(0,.7,-1.02,.47,.38,.46,body);
        block(0,1.27,-.32,.16,.09,.2,"#e9fcff");
        block(-.12,1.43,-.33,.12,.23,.12,"#c6f5ff");
        block(.12,1.47,-.33,.12,.31,.12,"#c6f5ff");
      } else {
        block(0,.75,-.14,owl ? 1.08 : .91,.87,owl ? 1.2 : 1.53,body,light);
        block(0,1.35,.63,(owl ? 1.2 : .91)*face,owl ? 1.04 : .83,.79,body,light);
        if (owl) {
          for (const s of [-1,1]) {
            block(s*.29,1.39,1.045,.49,.57,.07,light);
            block(s*.29,1.43,1.09,.21,.25,.05,"#3b344b");
            block(s*.25,1.5,1.12,.08,.08,.03,"#ffffff");
            block(s*.46,1.94,.56,.22,.24,.28,dark);
          }
          block(0,1.17,1.12,.2,.19,.18,"#e9a64b");
          block(0,.73,.52,.66,.43,.1,light);
        } else {
          block(0,1.17,1.13,pegasus ? .66 : .49,.31,.38,light);
          block(0,1.1,1.35,pegasus ? .38 : .23,.12,.1,pegasus ? "#d9adc8" : "#e99b35");
          for (const s of [-1,1]) {
            block(s*.27*face,1.47,1.045,.17,.23,.05,"#344366");
            block(s*.25*face,1.53,1.08,.07,.07,.025,"#ffffff");
            block(s*.35,1.85,.59,.19,.3,.22,pegasus ? body : light);
            if (pegasus) block(s*.35,1.87,.72,.1,.17,.04,"#f4b8d3");
          }
          if (phoenix) {
            block(0,2.04,.52,.19,.38,.2,"#ff9c38");
            block(-.15,1.99,.44,.14,.27,.18,"#ffe277");
          } else {
            block(0,1.9,.38,.27,.22,.45,"#c5a7ec");
            block(0,1.72,.16,.25,.28,.38,"#f6b8d7");
          }
        }
        for (const s of [-1,1]) {
          if (pegasus) {
            for (const leg of [-.61,.4]) {
              block(s*.32,.38,leg,.23,.65,.26,body,light);
              block(s*.32,.1,leg+.04,.28,.2,.32,dark);
            }
          } else {
            block(s*.32,.25,.19,.18,.42,.2,dark);
            block(s*.32,.08,.32,.26,.16,.35,phoenix ? "#e9a64b" : dark);
          }
          const first=scene.boxes.length;
          for (let i=0;i<(adult ? 5 : 4);i++) {
            const h=[.42,.58,.68,.56,.38][i];
            block(s*(.54+i*.25),1.08+i*.05-h*.35,-.24-i*.07,.27,h,.2,
              phoenix ? (i%2 ? "#ffbb4b" : "#f47b3f") : owl ? (i%2 ? light : body) : light);
          }
          rotateBoxes(scene,first,rotation(x+s*.45*size,y+1.08*size,z-.24*size,0,s*(.15+.54*wave)));
        }
        for (let i=0;i<3;i++) {
          const tailX=(i-1)*.21+Math.sin(time*4-i*.45)*.05;
          block(tailX,.69+i*.1,-1.02-i*.19,.19,.19,.4,phoenix ? (i===1 ? "#ffe179" : "#f99638") : pegasus ? "#c9b1ef" : dark);
        }
      }
      if (mounted) {
        block(0,1.19,-.42,1.08,.16,.91,"#a95e59","#f7c879");
        for (const s of [-1,1]) block(s*.54,.98,-.42,.12,.49,.23,"#bc8060","#f7c879");
      }
      return;
    }
    const fox = kind==="fox", cat = kind==="cat", griffin = kind==="griffin";
    if ((cat || fox) && stage===1) {
      block(0,.18,0,1.62,.37,1.36,"#c77a44","#fcbd65");
      block(0,.39,0,1.39,.14,1.12,"#ffbea1","#ffe2be");
      for (const s of [-1,1]) {
        block(s*.76,.43,0,.18,.32,1.38,"#f3ac52",gold);
        block(0,.43,s*.61,1.59,.22,.17,"#ec923f",gold);
      }
      block(0,.54,.05,.95,.28,.77,fox ? "#d7f3ff" : "#ffa857");
      block(.35,.68,.23,.52,.42,.52,fox ? "#f2ffff" : "#ffbc6d");
      for (const s of [-1,1]) block(.35+s*.19,.94,.21,.14,.19,.14,fox ? "#6bcaff" : "#df7c37");
      return;
    }
    if (cat || fox) {
      const fur=fox ? "#e6f8ff" : "#f99741", tip=fox ? "#73caff" : "#ba5e32";
      const face=stage===2 ? 1.22 : 1;
      block(0,.69,-.07,.87,.77,1.41,fur);
      block(0,1.23,.55,1.12*face,.89*face,.88,fur);
      block(0,1.11,1.01,.58,.28,.16,"#fff6e0");
      block(0,1.17,1.105,.16,.1,.05,"#dc7683");
      for (const s of [-1,1]) {
        block(s*.4,1.78,.49,.32,.3,.36,tip);
        block(s*.46,2,.49,.18,.19,.21,tip);
        block(s*.4,1.78,.68,.16,.19,.05,"#ffd6c2");
        block(s*.29,1.34,1,.16,.22,.05,"#30577b");
        block(s*.29,1.4,1.035,.069,.063,.024,"#fffefd");
        block(s*.37,.45,-.49,.31,.68,.41,fur);
        block(s*.31,.39,.45,.25,.59,.29,fur);
        for (const leg of [-.44,.54]) block(s*.34,.12,leg,.31,.21,.39,"#fffbed");
        if (cat) block(s*.19,1.59,1,.1,.18,.045,tip);
      }
      const first=scene.boxes.length;
      for (let i=0;i<5;i++) {
        const w=fox ? [.36,.51,.62,.51,.32][i] : .27;
        block(.16+i*.17,.62+i*.22,-.82-i*.12,w,w+.06,w,i===4 ? "#fffbed" : i%2 && cat ? tip : fur);
      }
      rotateBoxes(scene,first,rotation(x,y+.62*size,z-.82*size,0,.28*Math.sin(time*4)));
      return;
    }
    const [sea,mint] = eggSpots[kind];
    const teal = griffin ? "#98613e" : "#137f99";
    const cream = "#fff3bb";
    if (stage===1) {
      block(0,.22,0,.83,.42,.83,"#ffd489",cream);
      block(0,.71,0,1.07,.62,1.07,cream,"#fffceb");
      block(0,1.15,0,.8,.31,.8,cream,"#fffceb");
      block(0,1.37,0,.46,.16,.46,cream);
      block(-.21,.78,.55,.28,.25,.05,sea);
      block(.28,.56,.55,.21,.19,.05,mint);
      block(0,1.17,.41,.24,.20,.05,sea);
      for (const s of [-1,1]) block(.55*s,.66,0,.05,.24,.25,sea);
      return;
    }
    const adult = stage===4;
    const face = stage===2 ? 1.2 : 1;
    const wave = windAge<650 ? 1.72*Math.sin(windAge*Math.PI/135) : Math.sin(time*(adult ? 5 : 8));
    block(0,.74,-.13,1,.88,1.77,teal,sea);
    block(0,.62,.72,.74,.61,.19,cream);
    block(0,1.11,.68,.75,.72,.71,sea,mint);
    block(0,1.44,.94,1.06*face,.83*face,.91,griffin ? "#fffdf2" : sea,mint);
    if (griffin) {
      block(0,1.29,1.58,.51,.33,.53,"#f79e26",gold);
      block(0,1.11,1.79,.29,.19,.16,"#e88923");
      block(0,1.92,.68,.28,.19,.39,"#fffdf2");
    } else {
      block(0,1.29,1.52,.83,.37,.42,mint,"#a6ffe3");
      block(0,1.05,1.46,.72,.13,.46,cream);
    }
    for (const s of [-1,1]) {
      block(s*.31*face,1.57,1.405,.19,.28,.055,"#27547b");
      block(s*.31*face-.024,1.635,1.44,.082,.091,.026,"#ffffff");
      block(s*.53*face,1.56,1.16,.045,.19,.16,"#27547b");
      if (!griffin) block(s*.21,1.36,1.74,.112,.073,.03,teal);
      block(s*.36,1.91,.71,.19,.33,.21,gold,cream);
      if (stage>=3) block(s*.4,2.12,.62,.13,.23,.14,cream);
      for (const leg of [-.71,.41]) {
        block(s*.39,.37,leg,.31,.56,.37,sea,mint);
        block(s*.39,.13,leg+.09,.33,.18,.47,teal,sea);
        block(s*.39,.1,leg+.35,.25,.11,.12,cream);
      }
      const first = scene.boxes.length;
      for (let i=0;i<(adult?6:4);i++) {
        const h = [.5,.67,.81,.68,.54,.34][i];
        const dx = s*(.53+i*.26);
        block(dx,1+i*.1-h*.5,-.26-i*.08,.28,h,.16,griffin ? "#fff9e5" : stage===2 ? mint : "#51d5f0",mint);
        block(dx,1+i*.1,-.26-i*.08,.28,.16,.2,teal,mint);
      }
      rotateBoxes(scene,first,rotation(x+s*.47*size,y+size,z-.26*size,0,s*(.15+.54*wave)));
    }
    for (let i=0;i<5;i++) {
      const w=.43-i*.065;
      const tx=i*.085+Math.sin(time*5-i*.55)*i*.04;
      block(tx,.65-i*.053,-1-i*.25,w,w,.33,sea,mint);
      block(tx,.65-i*.053+w/2,-1-i*.25,.12,.21,.17,gold);
    }
    if (mounted) {
      block(0,1.19,-.42,1.08,.16,.91,"#b55338",gold);
      for (const s of [-1,1]) block(s*.54,.98,-.42,.12,.49,.23,"#ce843d",gold);
    }
  }

  function canRide(pet,kind) {
    return pet===4 && Object.hasOwn(eggSpots,kind);
  }

  // Keep large parties clear of the island words. Extra pets follow on little clouds.
  function followPlayer(scene,followers,x,y,z,unit,time,mounted,windPet,windAge,windTarget) {
    const count=followers.length;
    for (let i=0;i<count;i++) {
      const {kind,stage}=followers[i];
      const sky=stage>1 && Object.hasOwn(eggSpots,kind);
      const phase=time+i*.49;
      const size=[0,.43,.39,.46,.52][stage]*(sky ? .85 : 1)*(count>5 ? .67 : count>2 ? .82 : 1);
      let dx=-1.15, dz=.02, height=sky ? .38+.08*Math.sin(phase*4) : .025;
      if (i>=5) {
        const row=Math.floor((i-5)/4), side=i%2 ? -1 : 1;
        dx=side*((i-5)%4<2 ? 2.12 : 1.29)-.09;
        dz=-.34;
        height=.92+row*(count>17 ? .56 : .8)+.05*Math.sin(phase*3);
        if (!sky) scene.cube(x+dx*unit,y+(height-.045)*unit,z+dz*unit,.62*unit,.09*unit,.5*unit,"#9bd1d5","#e2fcff");
      } else if (count===2 && i===1) {
        dx=.34; dz=1.15;
      } else if (count>2) {
        const n=Math.min(5,count);
        const slot=i%5-(n-1)*.5;
        dx=slot*(n<5 ? .96 : .88)+.38;
        dz=1.02-.1*Math.abs(slot);
      }
      if (mounted && count<=2) {dx=i===0?-1.6:1.6; dz=.32;}
      const px=x+dx*unit, py=y+height*unit, pz=z+dz*unit;
      const age=windPet===kind ? windAge : Infinity;
      petModel(scene,px,py,pz,unit*size,stage,phase,false,kind,age);
      if (age<650) gust(scene,px,py+unit*size,pz,windTarget,age);
    }
  }

  function carryEggs(scene,eggs,x,y,z,unit) {
    const cols=Math.min(eggs.length,eggs.length>6 ? 4 : 3);
    const rows=Math.ceil(eggs.length/cols);
    const size=unit*Math.min(.46,1.03/cols,.91/rows);
    const gap=1.23*size;
    scene.cube(x,y+.04*unit,z,cols*gap+.1*unit,.09*unit,rows*gap+.08*unit,"#a96934","#ffc565");
    eggs.forEach((kind,i)=>{
      const row=Math.floor(i/cols), n=Math.min(cols,eggs.length-row*cols);
      const dx=(i%cols-(n-1)*.5)*gap, dz=((rows-1)*.5-row)*gap;
      petModel(scene,x+dx,y+.08*unit,z+dz,size,1,0,false,kind,Infinity);
    });
  }

  function adventurer(scene,avatar,x,y,z,scale,depth,{pet,petKind,followers=[],riding,legendary,time,guard=Infinity,arms=0,fly=false,crowned=false,windPet=petKind,windAge=Infinity,windTarget}) {
    const unit = scale/.095;
    const eggs=pet===1 ? [petKind] : [];
    const hatched=followers.filter(f=>{
      if (f.stage===1) eggs.push(f.kind);
      return f.stage>1;
    });
    followPlayer(scene,hatched,x,y,z,unit,time,riding,windPet,windAge,windTarget);
    if (windPet!==petKind) windAge=Infinity;
    if (riding && canRide(pet,petKind)) {
      const size = unit*1.03;
      y += (.34+.11*Math.sin(time*3.4))*unit;
      petModel(scene,x,y,z,size,pet,time,true,petKind,windAge);
      if (windAge<650) gust(scene,x+size*.72,y+size,z,windTarget,windAge);
      y += 1.04*size;
      z -= .41*size;
    } else if (pet>=2) {
      const t = Math.max(0,Math.min(1,guard/800));
      const swoop = Math.sin(t*Math.PI);
      const size = [0,.45,.39,.55,.76][pet]*unit;
      const px = x+(1.18+(pet===4 ? .36 : 0))*unit;
      const walks = !Object.hasOwn(eggSpots,petKind);
      const py = y+((walks ? .02 : .45+.16*Math.sin(time*4))+.43*swoop)*unit;
      petModel(scene,px,py,z+swoop*unit,size,pet,time,false,petKind,windAge);
      if (windAge<650) gust(scene,px+size*.64,py+size,z,windTarget,windAge);
    }
    if (guard>=0 && guard<800 && pet) {
      for (let i=0;i<14;i++) {
        const a=i*Math.PI/7+guard*.003;
        const r=(.83+.32*guard/800)*unit;
        const u=(.17-.11*guard/800)*unit;
        star(scene,x+Math.cos(a)*r,y+1.08*unit+Math.sin(a)*r,z+.76*unit,u,i%2 ? "#9efff4" : "#fffac5");
      }
    }
    if (fly) flyingAvatar(scene,avatar,x,y,z,scale,depth,-.62+Math.sin(time*10)*.98,time*9);
    else {
      addSprite(scene,avatar,x,y,z,scale,depth,false,true,arms);
      addCape(scene,avatar,x,y,z,scale,depth,arms);
      addGear(scene,avatar,x,y,z,scale,depth);
    }
    legendaryGear(scene,avatar,x,y,z,scale,depth,legendary,time);
    const head=y+headTop(avatar,scale);
    if (eggs.length) {
      const crownHeight=legendary==="crown" ? .50 : crowned ? .28 : 0;
      carryEggs(scene,eggs,x,head+crownHeight*unit,z+(avatar.kind==="dragon" ? .28*unit : 0),unit);
    }
    return head;
  }

  function terrain(scene,world,floor,halfWidth) {
    const {cube} = scene;
    const theme = themes[world] || themes[0];
    // Divide wide surfaces into cells to keep depth sorting accurate near the
    // players. Only exterior faces and the ground caps need to be rendered.
    const columns = Math.ceil(halfWidth*2/1.05);
    const cellW = halfWidth*2/columns;
    const cellD = 3.1/3;
    for (let row=0;row<3;row++) {
      for (let col=0;col<columns;col++) {
        const x = -halfWidth+(col+.5)*cellW;
        const z = -1.55+(row+.5)*cellD;
        const sides = (col===0?1:0)|(col===columns-1?2:0)|(row===0?16:0)|(row===2?32:0);
        cube(x,-.43,z,cellW,.74,cellD,floor[0],floor[0],sides|4);
        const ground = world!==7 && (row+col)%5===0 ? floor[2] : floor[1];
        cube(x,-.06,z,cellW,.12,cellD,floor[1],ground,sides|8);
        if (world===7 && (row+col)%3===0) {
          cube(x,.007,z-cellD*.22,cellW*.7,.022,.044,"#dd613d","#ffbc66");
          cube(x-cellW*.28,.009,z-cellD*.12,.045,.023,cellD*.2,"#a33d39","#fa9155");
        }
      }
    }
    const count = Math.min(14,Math.ceil(halfWidth*2));
    for (let i=0;i<count;i++) {
      const x = -halfWidth+(i+.5)*halfWidth*2/count;
      cube(x,-.25,1.565,.22+(i%3)*.09,.14,.025,floor[3]);
      if (i%2===0) cube(x+.15,-.59,1.565,.3,.12,.025,floor[4]);
      cube(x,.005,-1.48,.43,.025,.27,i%2 ? floor[1] : floor[2]);
    }
    for (const side of [-1,1]) {
      const x = side*(halfWidth-.65);
      const z = -1.02;
      switch (world) {
        case 0:
          cube(x,.5,z,.24,1,.24,"#805334","#ad7951");
          cube(x,1.04,z,.94,.43,.76,"#3d7a3d","#82be52");
          cube(x,1.38,z,.64,.32,.6,"#558d3c","#9acc5b");
          break;
        case 1:
          cube(x,.25,z,.74,.5,.7,"#514267","#8e79c4");
          cube(x-.17,.74,z,.2,.78,.23,"#4895b9","#9cf6ed");
          cube(x+.18,.51,z+.15,.23,.48,.23,"#7069bd","#c2a8ff");
          cube(x,.98,z,.13,.16,.15,"#8ce4e4","#d7fff4");
          break;
        case 2:
          cube(x,.21,z,.88,.42,.75,"#6f3941","#934638");
          cube(x,.43,z,.56,.3,.48,"#ab4837","#f39043");
          cube(x,.62,z,.28,.2,.29,"#f08c46","#ffdb83");
          cube(x-.31,.07,z+.38,.21,.14,.23,"#f09c4a","#ffe197");
          break;
        case 3:
          cube(x,.17,z,.82,.34,.68,"#7daac5","#e5fbff");
          cube(x-.16,.55,z,.24,.73,.24,"#79bed6","#effcff");
          cube(x+.18,.37,z+.1,.28,.46,.32,"#9dd5e9","#f7ffff");
          break;
        case 4:
          cube(x,.49,z,.23,.98,.25,"#6a9d55","#9bcc76");
          cube(x-.22,.52,z,.22,.18,.2,"#63914e");
          cube(x-.31,.69,z,.16,.44,.18,"#72a660");
          cube(x+.32,.16,z+.17,.35,.32,.32,"#b98650","#ffd59a");
          break;
        case 5:
          cube(x,.38,z,.17,.76,.18,"#c86aa3","#f9b8dd");
          cube(x-.2,.32,z,.25,.15,.16,"#d576b4");
          cube(x-.29,.48,z,.13,.45,.15,"#cc6a99","#ffc5e4");
          cube(x+.24,.28,z+.18,.18,.57,.2,"#54bda8","#9dffe2");
          break;
        case 6:
          cube(x,.1,z,.82,.2,.65,"#524c72","#9d95bb");
          cube(x,.48,z,.12,.74,.13,"#a7b3ce","#eaf1ff");
          cube(x,.81,z,.91,.12,.45,"#4468a3","#88d1f0");
          cube(x-.25,.89,z,.39,.045,.38,"#537bb5","#a5deee");
          cube(x+.25,.89,z,.39,.045,.38,"#537bb5","#a5deee");
          break;
        case 8:
          cube(x,.55,z,.25,1.1,.27,"#415caa","#7ecbff");
          cube(x,1.08,z,.52,.14,.5,"#dca14b",gold);
          star(scene,x,1.46,z,.46,theme.glow);
          break;
        case 7:
          // Obsidian pillars, capstones and a glowing brazier mark the dungeon.
          cube(x,.13,z,.91,.26,.80,"#312637","#6e4c58");
          for (let i=0;i<4;i++) {
            cube(x,.40+i*.31,z,.69,.29,.57,i%2 ? "#483347" : "#3d3044","#78505b");
          }
          cube(x,1.52,z,.90,.18,.78,"#332a3c","#805359");
          for (const dx of [-.27,.27]) {
            cube(x+dx,1.69,z,.22,.23,.68,"#443043","#a56b65");
          }
          cube(x-side*.36,.93,z+.36,.25,.22,.26,"#322333","#be6549");
          cube(x-side*.36,1.11,z+.36,.16,.21,.16,"#e34a32","#ffac42");
          cube(x-side*.36,1.26,z+.36,.085,.18,.085,"#ffca55","#fff39d");
          break;
      }
      cube(x-side*.65,.09,-1.26,.25,.18,.27,theme.accent,theme.glow);
    }
  }

  function gust(scene,x,y,z,target,age) {
    for (let i=-1;i<=1;i++) {
      const front = (age-55*Math.abs(i))/390;
      for (let j=0;j<10;j++) {
        const t = front-j*.054;
        if (t<0 || t>1.15) continue;
        const px = x+(target-x)*t;
        const py = y+(1.36-y)*t+i*(.14+.48*t)+.33*Math.sin(t*Math.PI*2+i*.8)+t*t*.83;
        const pz = z+.48+.20*Math.cos(t*Math.PI*2+i);
        const thickness = .116-j*.01;
        scene.cube(px,py,pz,(target-x)*.066,thickness,thickness,i===0 ? "#efffff" : "#79ecff","#ffffff");
        if (!j) star(scene,px,py,pz,.25,"#fffbc7");
      }
    }
  }

  function battle(view,{width,height,world,floor,player,monster,playerLift=0,cpuLift=0,attack,feedback,winner,now=0,motion=true,friend=false,participants,attackPlayerId,attackTargetId,winAge=now,pet=0,petKind="dragon",followers=[],riding=false,legendary="",petGuardAge=Infinity,coop=false,windPet,windAge=Infinity,returnAge=Infinity}) {
    const group = participants?.length ? participants.slice(0,4) : null;
    if (!width || !height || (!group && (!player || (!monster && world!==8 && world!==7)))) return;
    const scene = makeScene();
    const {cube,text} = scene;
    const dungeon = world===7;
    const raid = coop && group;
    const solo = !group && !friend && !coop && !winner;
    const away = solo && Number.isFinite(windAge);
    const gustAge = away && motion ? Math.max(0,windAge) : Infinity;
    const returning = solo && !away && motion && returnAge>=0 && returnAge<450;
    const boss = raid || (dungeon && !friend && !group);
    const celestial = world===8 && !friend;
    const time = motion ? now/1000 : 0;
    const mounted = riding && canRide(pet,petKind) && !group;
    const bossDefeated = boss && winner==="player";
    const canFly = avatar => avatar?.kind === "dragon" || avatar?.outfit?.cape === "redCape";
    const flying = group ? group.some(p=>p.won && canFly(p.avatar))
      : winner==="player" ? canFly(player) : winner==="cpu" && (boss || canFly(monster));
    const spacing = 2.43;
    const ordinaryScale = group ? Math.min(width/(group.length*spacing+1.4),height/(4.65+.19*(group.length-2)))
      : Math.min(width/(dungeon ? 6.8 : 6.2),height/(dungeon ? 4.75 : 4.45));
    const celebration = flying || bossDefeated;
    let scale = celebration ? Math.min(ordinaryScale,height/6.25,width/(group ? group.length*spacing+2.9 : 8.8)) : ordinaryScale;
    if (raid) scale = Math.min(width/(group.length*spacing+4.8),height/6.15);
    else if (mounted || (!group && (legendary || celestial))) scale = Math.min(scale,width/7.85,height/(mounted?5.45:5.1));
    if (followers.length) scale=Math.min(scale,width/(followers.length>5 ? 9.5 : 8.4),height/5.2);
    if (pet===1 || followers.some(f=>f.stage===1)) scale=Math.min(scale,height/(mounted ? 7.2 : celebration ? 6.8 : 5.6));
    const visibleHalf = Math.max(3.05,width/scale*.49);
    terrain(scene,world,floor,visibleHalf);
    const spread = Math.min(visibleHalf-.95,width/scale*.24,celebration || mounted || pet ? 2.25 : Infinity);
    const pScale = .095;
    const playerY = Math.min(12,Math.max(-4,playerLift))/scale;
    const drop = returning ? (1-(returnAge/450)**2)*(height/scale+2) : 0;
    const cpuY = Math.min(12,Math.max(-4,cpuLift))/scale+drop;
    const positions = new Map();
    let localX = -spread;
    const crown = (x,head,z=.08,small=false) => {
      const width = small ? .4 : .7;
      cube(x,head+.06,z,width,.12,.3,"#e8b952",small?"#ffc54e":gold);
      for (const dx of [-width*.36,0,width*.36]) cube(x+dx,head+.19,z,width*.23,.17,.26,small?"#eaaa32":gold,"#fff5b4");
    };
    const phase = motion ? Math.max(0,winAge)/1000 : 0;
    const takeoff = motion ? Math.min(1,.12+Math.max(0,winAge)/450) : 1;
    const flightPose = x => ({
      x:x+Math.sin(phase*2.2)*(group?.length ? .45 : .85)*takeoff,
      y:(.94+Math.sin(phase*3.6)*.26)*takeoff,
      z:.1+Math.sin(phase*2.2+Math.PI/2)*.25*takeoff,
      flap:motion ? -.62+Math.sin(phase*10)*.98 : -.58,
      flutter:phase*9
    });
    const winningAvatar = (avatar,x) => {
      const pose = flightPose(x);
      flyingAvatar(scene,avatar,pose.x,pose.y,pose.z,pScale,.92,pose.flap,pose.flutter);
      const baby = avatar.kind==="dragon";
      crown(pose.x,pose.y+headTop(avatar,pScale),pose.z+(baby ? .28 : 0),baby);
    };
    const raidX = group ? group.length*spacing/2 : 0;
    if (group) {
      for (const [i,participant] of group.entries()) {
        const x = (i-(group.length-1)/2)*spacing-(raid ? 1.8 : 0);
        positions.set(participant.id,x);
        if (participant.mine) localX = x;
        const avatar = participant.avatar;
        if (!avatar) continue;
        const lift = participant.active===false ? 0 : participant.mine ? playerY : cpuY;
        if (participant.turn) cube(x,.025,.1,1.65,.05,1.42,"#c6a954",gold);
        else if (participant.active===false) cube(x,.025,.1,1.65,.05,1.42,"#6e7274","#9a9da4");
        if ((participant.won || (raid && winner==="player")) && canFly(avatar)) winningAvatar(avatar,x);
        else {
          addSprite(scene,avatar,x,lift+.05,.1,pScale,.92,false,true);
          addCape(scene,avatar,x,lift+.05,.1,pScale,.92);
          addGear(scene,avatar,x,lift+.05,.1,pScale,.92);
          if (participant.won || (raid && winner==="player")) crown(x,headTop(avatar,pScale)+lift+.05,.1,avatar.kind==="dragon");
        }
      }
      if (raid) {
        const first = scene.boxes.length;
        if (bossDefeated) defeatedDragon(scene,raidX,0,.1,winAge,motion);
        else dragon(scene,raidX,cpuY,.1);
        const pivots = new Set();
        for (let i=first;i<scene.boxes.length;i++) {
          const part = scene.boxes[i];
          part.x=raidX+(part.x-raidX)*1.53;
          part.y*=1.53;
          part.z*=1.53;
          part.w*=1.53;
          part.h*=1.53;
          part.d*=1.53;
          if (part.rotation) pivots.add(part.rotation);
        }
        for (const pivot of pivots) {
          pivot.x=raidX+(pivot.x-raidX)*1.53;
          pivot.y*=1.53;
          pivot.z*=1.53;
        }
      }
    } else {
      const won = winner==="player";
      const fly = won && canFly(player) && !mounted;
      const pose = (fly || (won && mounted)) ? flightPose(-spread) : {x:-spread,y:playerY,z:.1};
      const head = adventurer(scene,player,pose.x,pose.y,pose.z,pScale,.92,{
        pet,petKind,followers,riding:mounted,legendary,time,guard:petGuardAge,fly,crowned:won,windPet,windAge:gustAge,windTarget:spread
      });
      if (won && legendary!=="crown") crown(pose.x,head,pose.z+(mounted ? -.42 : player.kind==="dragon" ? .28 : 0),player.kind==="dragon");
      if (away) {
        if (gustAge<650) {
          const t = Math.max(0,(gustAge-120)/530);
          const x = spread+t*t*(visibleHalf+2);
          const y = cpuY+t*(height/scale+1.5);
          const first = scene.boxes.length;
          if (boss) dragon(scene,x,y,.1);
          else if (celestial) guardian(scene,x,y,.1,time);
          else addSprite(scene,monster,x,y,.1,pScale,.61,true);
          rotateBoxes(scene,first,rotation(x,y+1.13,.1,0,-t*Math.PI*2));
        }
      } else if (winner==="cpu" && boss) {
        const pose = flightPose(spread);
        dragon(scene,pose.x,pose.y,pose.z,pose.flap);
        crown(pose.x,pose.y+2.07,pose.z+.55,true);
      } else if (winner==="cpu" && canFly(monster)) winningAvatar(monster,spread);
      else if (friend) {
        addSprite(scene,monster,spread,cpuY,.1,pScale,.92,false,true);
        addCape(scene,monster,spread,cpuY,.1,pScale,.92);
        addGear(scene,monster,spread,cpuY,.1,pScale,.92);
      } else if (bossDefeated) defeatedDragon(scene,spread,0,.1,winAge,motion);
      else if (boss) dragon(scene,spread,cpuY,.1);
      else if (celestial) guardian(scene,spread,cpuY,.1,time);
      else addSprite(scene,monster,spread,cpuY,.1,pScale,.61,true);
      if (winner==="cpu" && !boss && !canFly(monster)) crown(spread,(celestial ? 2.58 : headTop(monster,pScale))+cpuY,.1);
    }
    const age = attack && !away ? now-attack.time : Infinity;
    const special = boss && attack?.boss && attack.who==="cpu";
    const flight = special ? 310 : 232;
    const impact = special ? 245 : 153;
    const from = raid && attack?.who==="cpu" ? raidX : group ? positions.get(attackPlayerId) : attack?.who==="player" ? -spread : spread;
    const to = raid && attack?.who==="player" ? raidX : group ? positions.get(attackTargetId) : -from;
    if (age>=0 && age<flight+impact && Number.isFinite(from) && Number.isFinite(to)) {
      if (age<flight) {
        const t = motion ? age/flight : .65;
        const x = from+(to-from)*t;
        const y = 1.2+.75*Math.sin(Math.PI*t);
        const color = from===localX ? "#9bc772" : "#ac84d2";
        if (special) {
          // Bright core and a stepped trail of sparks sell a fiery boss spell.
          for (let i=3;i>=1;i--) {
            const size = .22 + (3-i)*.07;
            cube(x+i*.18,y+.08*Math.sin(age*.03+i),.50,size,size,size,i%2 ? "#e54a35" : "#ff9a44");
          }
          cube(x,y,.5,.62,.62,.52,"#df3d2e","#ff7b3a");
          cube(x,y,.76,.36,.36,.065,"#ffd16b","#fff3b2");
          text(x,y,.82,attack.letter,Math.max(12,Math.min(20,scale*.30)),"#532c31");
        } else {
          cube(x,y,.5,.42,.42,.42,color,"#f7e9b3");
          text(x,y,.74,attack.letter,Math.max(10,Math.min(17,scale*.26)),"#20372f");
        }
      } else {
        const t = (age-flight)/impact;
        const count = special ? 14 : 6;
        for (let i=0;i<count;i++) {
          const a = i*Math.PI*2/count;
          const size = special ? .19*(1-t*.65) : .12;
          cube(to+Math.cos(a)*t*(special ? 1.3 : .8),1.06+Math.sin(a)*t*(special ? 1.1 : .7),
            .5+.12*(i%6),size,size,size,special ? ["#ff5239","#ffd366","#fa8d3b"][i%3] : gold);
        }
      }
    }
    if (feedback && now-feedback.time<560) {
      const t = Math.max(0,(now-feedback.time)/560);
      const correct = feedback.kind==="right";
      const colors = correct ? [gold,"#fff9c5"] : ["#ff8d51","#ffdc88"];
      for (let i=0;i<6;i++) {
        const a = i*Math.PI/3;
        const r = .38+t*.43;
        const y = correct ? 2.1+t*.32+Math.sin(a)*.15 : 1.2+Math.sin(a)*r;
        cube(localX+Math.cos(a)*r,y,.48+(i%2)*.23,.09,.11,.09,colors[i%2]);
      }
    }
    const center = raid ? 1.75 : mounted && celebration ? 2.04 : celebration || mounted ? 1.6 : legendary || celestial ? 1.26 : 1.03;
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,center,0],scale});
  }

  function jump(view,{width,height,floor,world,player,tiles,avatarX,avatarY=0,jumping=false,friend,pet=0,petKind="dragon",followers=[],riding=false,legendary="",now=0,motion=true,petGuardAge=Infinity}) {
    if (!width || !height || !player || !tiles.length) return;
    const scene = makeScene();
    const {cube,text} = scene;
    const theme = themes[world] || themes[0];
    const compact = height<125;
    const spriteHeight = Math.min(73,Math.max(20,height*(compact?.30:.39)));
    const bodyScale = spriteHeight/player.height;
    const depth = Math.min(62,Math.max(22,height*.32));
    const thickness = Math.min(33,Math.max(13,height*.14));
    const spacing = Math.abs(tiles[1]?.x-tiles[0].x)||width*.22;
    const chest = tiles.findIndex(tile=>tile.treasure);
    const step = chest>1 ? Math.min(spacing,width*.60/(chest-.45)) : spacing;
    const along = tile => (tile.x-anchor)*step/spacing;
    const tileWidth = Math.min(step*.8,150,height*1.01);
    const fontSize = Math.min(17,Math.max(10,height*.115));
    const anchor = Number.isFinite(avatarX) ? avatarX : (tiles.find(tile=>tile.current)?.x || width*.5);
    // Keep the active character centered vertically and laterally as the camera orbits.
    // The DOM animation continues to determine every island's position along the path.
    let activeWord;
    for (let i=0;i<tiles.length;i++) {
      const tile = tiles[i];
      const x = along(tile);
      if (Math.abs(x)>Math.max(width*1.1,step*3)) continue;
      cube(x,-thickness/2,0,tileWidth,thickness,depth,tile.typed?"#347a72":floor[0],tile.current?gold:floor[1]);
      if (tile.treasure) {
        cube(x,-2,0,tileWidth,4,depth+2,"#e99621","#ffe270");
        const u=Math.min(tileWidth*.135,depth*.26);
        const px=x+tileWidth*.32, pz=-depth*.25;
        cube(px,u*.5,pz,1.52*u,u,u,"#af532c","#ffac31");
        cube(px,u*.85,pz,1.58*u,.22*u,u*1.08,"#ffd640",gold);
        cube(px,u*.66,pz+u*.55,u*.38,u*.48,u*.16,"#fff4a6");
        star(scene,px,u*(1.65+.19*Math.sin(motion?now*.006:0)),pz,u*.83,"#fffa8c");
      } else cube(x,-2,0,tileWidth,4,depth+2,tile.current?"#c6a954":floor[1],tile.current?gold:floor[2]);
      cube(x,-thickness-3,0,tileWidth*.76,6,depth*.73,floor[4],floor[3]);
      cube(x-tileWidth*.17,-thickness-7,-depth*.12,tileWidth*.19,7,depth*.24,floor[3]);
      cube(x+tileWidth*.23,-thickness*.56,depth/2+.25,tileWidth*.11,3,1,theme.accent);
      cube(x-tileWidth*.28,-thickness*.7,depth/2+.25,tileWidth*.13,3,1,floor[3]);
      if (!tile.word) {
        // Tiny voxel deposits echo the current realm without competing with words.
        cube(x+tileWidth*.22,3,-depth*.23,6,6,6,theme.accent,theme.glow);
        cube(x+tileWidth*.22-4,1.5,-depth*.23+4,4,3,4,theme.glow);
      }
      if (tile.current) activeWord = {x,word:tile.word};
      else text(x,-thickness*.63,0,tile.word,fontSize);
    }
    if (activeWord) text(activeWord.x,-thickness*.63,0,activeWord.word,fontSize,"#fff5c0");
    const peak = Math.min(30,height*.19);
    const lift = Math.min(Math.max(0,avatarY),peak);
    // Use the actual hop height so both arms lower on every touchdown and
    // swing visibly upward at the crest of each consecutive hop.
    const forwardArms = jumping ? Math.sin(Math.PI/2*lift/peak) : 0;
    const currentIndex = tiles.findIndex(tile=>tile.current);
    const friendTile = friend?.avatar?.colors?.length && friend.avatar.height>0 &&
      Number.isInteger(friend.offset) && currentIndex >= 0
      ? tiles[currentIndex+friend.offset] : undefined;
    const friendX = friendTile ? along(friendTile) : Infinity;
    const showFriend = friendTile && Math.abs(friendX)<=width*.65+tileWidth*.35;
    const sharedIsland = showFriend && friend.offset===0 && Math.abs(friendX)<tileWidth*.25;
    const sharedScale = sharedIsland ? .9 : 1;
    const playerX = sharedIsland ? -tileWidth*.19 : 0;
    const playerZ = sharedIsland ? depth*.15 : 0;
    const playerScale = bodyScale*sharedScale;
    const playerDepth = spriteHeight*.44*sharedScale;
    const hasEgg=pet===1 || followers.some(f=>f.stage===1);
    const factor = riding && canRide(pet,petKind) ? (hasEgg ? .54 : .67) : hasEgg ? .76 : 1;
    adventurer(scene,player,playerX,lift,playerZ,playerScale*factor,playerDepth*factor,{
      pet,petKind,followers,riding,legendary,time:motion ? now/1000 : 0,arms:forwardArms,guard:petGuardAge
    });
    if (showFriend) {
      const other = friend.avatar;
      const x = friendX+(sharedIsland ? tileWidth*.20 : 0);
      const z = sharedIsland ? -depth*.17 : 0;
      const scale = spriteHeight*sharedScale/other.height;
      const height = friend.jumping ? Math.min(peak,spriteHeight*.28) : 0;
      const arms = friend.jumping ? .85 : 0;
      addSprite(scene,other,x,height,z,scale,playerDepth,false,true,arms);
      addCape(scene,other,x,height,z,scale,playerDepth,arms);
      addGear(scene,other,x,height,z,scale,playerDepth);
    }
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[chest>1 ? width*.17 : 0,spriteHeight*.33,0],scale:1});
  }

  function avatar(view,{width,height,colors,backColors,leftColors,rightColors,extraFaces,outlineFree=false,outfit}) {
    if (!width || !height) return;
    const scene = makeScene();
    const {cube} = scene;
    for (let row=0;row<3;row++) {
      for (let col=0;col<4;col++) {
        const sides = (col===0?1:0)|(col===3?2:0)|(row===0?16:0)|(row===2?32:0);
        cube((col-1.5)*5.5,-1.43,(row-1)*5,5.5,2.14,5,"#34574b","#74ac85",sides|4);
        cube((col-1.5)*5.5,-.18,(row-1)*5,5.5,.36,5,"#487c62","#b5de9f",sides|8);
      }
    }
    addSprite(scene,{colors,width:20,height:23,backColors,leftColors,rightColors,extraFaces,outlineFree},0,0,0,1,11.5,false,true);
    addCape(scene,{height:23,outfit},0,0,0,1,11.5);
    const scale = Math.min(width/29,height/31);
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,10.4,0],scale});
  }

  function levelUp(view,{width,height,avatar,now=0,motion=true}) {
    if (!width || !height || !avatar?.colors?.length) return;
    const scene = makeScene();
    const phase = motion ? Math.max(0,now)/1000 : 0;
    const x = Math.sin(phase*2.6)*.20;
    const y = .24+Math.sin(phase*4)*.19;
    const flap = motion ? -.62+Math.sin(phase*10)*.98 : -.58;
    flyingAvatar(scene,avatar,x,y,0,.095,.92,flap,phase*9);

    const colors = [gold,"#fff7c8","#ff8053","#e73e43"];
    for (let i=0;i<10;i++) {
      const angle = i*Math.PI*2/10+phase*1.7;
      const radius = 1.27+.13*Math.sin(phase*3+i);
      const px = x+Math.cos(angle)*radius;
      const py = y+1.10+Math.sin(angle)*1.35;
      const pz = .52*Math.sin(angle+i*.7);
      const size = .085+.065*(.5+.5*Math.sin(phase*7+i*1.8));
      const start = scene.boxes.length;
      scene.cube(px,py,pz,size,size,.08,colors[i%colors.length],"#fff9cf");
      if (i%3===0) {
        scene.cube(px,py,pz,size*.48,size*2.4,.075,colors[i%colors.length]);
        scene.cube(px,py,pz,size*2.4,size*.48,.075,colors[i%colors.length]);
      }
      rotateBoxes(scene,start,rotation(px,py,pz,0,Math.PI/4));
    }
    const scale = Math.min(width/3.8,height/4.1);
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,1.32,0],scale});
  }

  function companion(view,{width=view.canvas?.clientWidth,height=view.canvas?.clientHeight,now=0,pet=0,petKind="dragon",followers=[],player,riding=false,legendary="",motion=true,yaw}) {
    if (!width || !height || !player) return;
    if (Number.isFinite(yaw)) view.yaw=yaw;
    const scene=makeScene();
    const mounted = riding && canRide(pet,petKind);
    const paired = pet>=2 && !mounted;
    const hasEgg=pet===1 || followers.some(f=>f.stage===1);
    adventurer(scene,player,paired && !followers.length ? -.64 : 0,0,0,.095,.92,{
      pet,petKind,followers,riding,legendary,time:motion ? now/1000 : 0
    });
    const w = followers.length ? 5.7 : mounted ? 5.1 : paired && legendary ? 5.35 : paired || legendary ? 4.4 : 3.2;
    const h = mounted ? (followers.length ? 6.3 : 5.1) : followers.length>15 ? 4.8 : paired ? 4.12 : legendary ? 3.85 : 3.3;
    const center=(mounted ? 1.92 : followers.length>15 ? 1.58 : legendary ? 1.28 : 1.07)+(hasEgg ? .35 : 0);
    view.render({boxes:scene.boxes,target:[0,center,0],scale:Math.min(width/w,height/(h+(hasEgg ? .8 : 0)))});
  }

  function petPortrait(view,kind) {
    const scene=makeScene();
    petModel(scene,0,0,0,1,2,.19,false,kind,Infinity);
    const low=["turtle","seal","axolotl","ladybug"].includes(kind);
    const wide=Object.hasOwn(eggSpots,kind);
    const scale=Math.min(view.canvas.clientWidth/(wide ? 3.4 : 2.2),view.canvas.clientHeight/(low ? 1.96 : 2.55));
    const center=kind==="ladybug" ? .68 : low ? .51 : ["skywhale","beetle","bee"].includes(kind) ? .76 : .93;
    view.render({boxes:scene.boxes,target:[0,center,0],scale});
  }

  function specimen(view,{width=view.canvas?.clientWidth,height=view.canvas?.clientHeight,now=0,world=0,monster,motion=true,yaw}) {
    if (!width || !height) return;
    const scene=makeScene();
    if (Number.isFinite(yaw)) view.yaw=yaw;
    const time=motion ? now/1000 : 0;
    const y=.08*Math.sin(time*2.6);
    if (world===7) dragon(scene,0,y,0,motion ? -.24+.42*Math.sin(time*5) : undefined);
    else if (world===8) guardian(scene,0,y,0,time);
    else {
      const model=monster || (typeof voxelMonsters!=="undefined" && voxelMonsters[worlds[world].sprite]);
      if (!model) return;
      addSprite(scene,model,0,y,0,.11,.82,true);
    }
    const extent=world===7 ? 3.86 : world===8 ? 3.43 : 2.94;
    view.render({boxes:scene.boxes,target:[0,world>=7 ? 1.26 : 1.16,0],scale:Math.min(width,height)/extent});
  }

  window.VoxelScenes = {battle,jump,avatar,levelUp,companion,petPortrait,specimen};
})();
