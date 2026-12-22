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
    {accent:"#e45438", glow:"#ffd278"}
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

  function battle(view,{width,height,world,floor,player,monster,playerLift=0,cpuLift=0,attack,feedback,winner,now=0,motion=true,friend=false,participants,attackPlayerId,attackTargetId,winAge=now}) {
    const group = participants?.length ? participants.slice(0,4) : null;
    if (!width || !height || (!group && (!player || !monster))) return;
    const scene = makeScene();
    const {cube,text} = scene;
    const dungeon = world===7;
    const boss = dungeon && !friend && !group;
    const bossDefeated = boss && winner==="player";
    const canFly = avatar => avatar?.kind === "dragon" || avatar?.outfit?.cape === "redCape";
    const flying = group ? group.some(p=>p.won && canFly(p.avatar))
      : winner==="player" ? canFly(player) : winner==="cpu" && (boss || canFly(monster));
    const spacing = 2.43;
    const ordinaryScale = group ? Math.min(width/(group.length*spacing+1.4),height/(4.65+.19*(group.length-2)))
      : Math.min(width/(dungeon ? 6.8 : 6.2),height/(dungeon ? 4.75 : 4.45));
    const celebration = flying || bossDefeated;
    const scale = celebration ? Math.min(ordinaryScale,height/6.25,width/(group ? group.length*spacing+2.9 : 8.8)) : ordinaryScale;
    const visibleHalf = Math.max(3.05,width/scale*.49);
    terrain(scene,world,floor,visibleHalf);
    const spread = Math.min(visibleHalf-.95,width/scale*.24,celebration?2.25:Infinity);
    const pScale = .095;
    const playerY = Math.min(12,Math.max(-4,playerLift))/scale;
    const cpuY = Math.min(12,Math.max(-4,cpuLift))/scale;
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
    if (group) {
      for (const [i,participant] of group.entries()) {
        const x = (i-(group.length-1)/2)*spacing;
        positions.set(participant.id,x);
        if (participant.mine) localX = x;
        const avatar = participant.avatar;
        if (!avatar) continue;
        const lift = participant.active===false ? 0 : participant.mine ? playerY : cpuY;
        if (participant.turn) cube(x,.025,.1,1.65,.05,1.42,"#c6a954",gold);
        else if (participant.active===false) cube(x,.025,.1,1.65,.05,1.42,"#6e7274","#9a9da4");
        if (participant.won && canFly(avatar)) winningAvatar(avatar,x);
        else {
          addSprite(scene,avatar,x,lift+.05,.1,pScale,.92,false,true);
          addCape(scene,avatar,x,lift+.05,.1,pScale,.92);
          addGear(scene,avatar,x,lift+.05,.1,pScale,.92);
          if (participant.won) crown(x,headTop(avatar,pScale)+lift+.05,.1,avatar.kind==="dragon");
        }
      }
    } else {
      if (winner==="player" && canFly(player)) winningAvatar(player,-spread);
      else {
        addSprite(scene,player,-spread,playerY,.1,pScale,.92,false,true);
        addCape(scene,player,-spread,playerY,.1,pScale,.92);
        addGear(scene,player,-spread,playerY,.1,pScale,.92);
        if (winner==="player") crown(-spread,headTop(player,pScale)+playerY,.1);
      }
      if (winner==="cpu" && boss) {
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
      else addSprite(scene,monster,spread,cpuY,.1,pScale,.61,true);
      if (winner==="cpu" && !boss && !canFly(monster)) crown(spread,headTop(monster,pScale)+cpuY,.1);
    }
    const age = attack ? now-attack.time : Infinity;
    const special = boss && attack?.boss && attack.who==="cpu";
    const flight = special ? 310 : 232;
    const impact = special ? 245 : 153;
    const from = group ? positions.get(attackPlayerId) : attack?.who==="player" ? -spread : spread;
    const to = group ? positions.get(attackTargetId) : -from;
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
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,celebration?1.6:1.03,0],scale});
  }

  function jump(view,{width,height,floor,world,player,tiles,avatarX,avatarY=0,jumping=false,friend}) {
    if (!width || !height || !player || !tiles.length) return;
    const scene = makeScene();
    const {cube,text} = scene;
    const theme = themes[world] || themes[0];
    const compact = height<125;
    const spriteHeight = Math.min(73,Math.max(20,height*(compact?.30:.39)));
    const bodyScale = spriteHeight/player.height;
    const depth = Math.min(62,Math.max(22,height*.32));
    const thickness = Math.min(33,Math.max(13,height*.14));
    const step = Math.abs(tiles[1]?.x-tiles[0].x)||width*.22;
    const tileWidth = Math.min(step*.8,150,height*1.01);
    const fontSize = Math.min(17,Math.max(10,height*.115));
    const anchor = Number.isFinite(avatarX) ? avatarX : (tiles.find(tile=>tile.current)?.x || width*.5);
    // Keep the active character centered vertically and laterally as the camera orbits.
    // The DOM animation continues to determine every island's position along the path.
    let activeWord;
    for (let i=0;i<tiles.length;i++) {
      const tile = tiles[i];
      const x = tile.x-anchor;
      if (Math.abs(x)>Math.max(width*1.1,step*3)) continue;
      cube(x,-thickness/2,0,tileWidth,thickness,depth,tile.typed?"#347a72":floor[0],tile.current?gold:floor[1]);
      cube(x,-2,0,tileWidth,4,depth+2,tile.current?"#c6a954":floor[1],tile.current?gold:floor[2]);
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
    const friendX = friendTile ? friendTile.x-anchor : Infinity;
    const showFriend = friendTile && Math.abs(friendX)<=width*.65+tileWidth*.35;
    const sharedIsland = showFriend && friend.offset===0 && Math.abs(friendX)<tileWidth*.25;
    const sharedScale = sharedIsland ? .9 : 1;
    const playerX = sharedIsland ? -tileWidth*.19 : 0;
    const playerZ = sharedIsland ? depth*.15 : 0;
    const playerScale = bodyScale*sharedScale;
    const playerDepth = spriteHeight*.44*sharedScale;
    addSprite(scene,player,playerX,lift,playerZ,playerScale,playerDepth,false,true,forwardArms);
    addCape(scene,player,playerX,lift,playerZ,playerScale,playerDepth,forwardArms);
    addGear(scene,player,playerX,lift,playerZ,playerScale,playerDepth);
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
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,spriteHeight*.33,0],scale:1});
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

  window.VoxelScenes = {battle,jump,avatar,levelUp};
})();
