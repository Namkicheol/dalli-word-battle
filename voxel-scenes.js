(() => {
  const gold = "#ffe585";
  const themes = [
    {accent:"#84bc4d", glow:"#c6ed9a"},
    {accent:"#8a75c1", glow:"#9ce8ef"},
    {accent:"#cf5b39", glow:"#ffc470"},
    {accent:"#9bd4e5", glow:"#f0fcff"},
    {accent:"#dba963", glow:"#ffe1a2"},
    {accent:"#4bad9a", glow:"#baffec"},
    {accent:"#9b8fc7", glow:"#cafff8"}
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
    const {colors,width,height,backColors,leftColors,rightColors,outlineFree=false} = sprite;
    scene.boxes.push(...Voxel3D.sprite(colors,width,height,{
      x,y,z,scale,depth,flip,backColors,leftColors,rightColors,bodyVolume,forwardArms,outlineFree
    }));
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
        const ground = (row+col)%5===0 ? floor[2] : floor[1];
        cube(x,-.06,z,cellW,.12,cellD,floor[1],ground,sides|8);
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
      }
      cube(x-side*.65,.09,-1.26,.25,.18,.27,theme.accent,theme.glow);
    }
  }

  function battle(view,{width,height,world,floor,player,monster,playerLift=0,cpuLift=0,attack,feedback,winner,now=0,motion=true}) {
    if (!width || !height || !player || !monster) return;
    const scene = makeScene();
    const {cube,text} = scene;
    const scale = Math.min(width/6.2,height/4.45);
    const visibleHalf = Math.max(3.05,width/scale*.49);
    terrain(scene,world,floor,visibleHalf);
    const spread = Math.min(visibleHalf-.95,width/scale*.24);
    const pScale = .095;
    const playerY = Math.min(12,Math.max(-4,playerLift))/scale;
    const cpuY = Math.min(12,Math.max(-4,cpuLift))/scale;
    addSprite(scene,player,-spread,playerY,.1,pScale,.92,false,true);
    addGear(scene,player,-spread,playerY,.1,pScale,.92);
    addSprite(scene,monster,spread,cpuY,.1,pScale,.61,true);
    const age = attack ? now-attack.time : Infinity;
    if (age>=0 && age<385) {
      const from = attack.who==="player" ? -spread : spread;
      const to = -from;
      if (age<232) {
        const t = motion ? age/232 : .65;
        const x = from+(to-from)*t;
        const y = 1.2+.75*Math.sin(Math.PI*t);
        const color = attack.who==="player" ? "#9bc772" : "#ac84d2";
        cube(x,y,.5,.42,.42,.42,color,"#f7e9b3");
        text(x,y,.74,attack.letter,Math.max(10,Math.min(17,scale*.26)),"#20372f");
      } else {
        const t = (age-232)/153;
        for (let i=0;i<6;i++) {
          const a = i*Math.PI/3;
          cube(to+Math.cos(a)*t*.8,1.06+Math.sin(a)*t*.7,.5+.12*i,.12,.12,.12,gold);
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
        cube(-spread+Math.cos(a)*r,y,.48+(i%2)*.23,.09,.11,.09,colors[i%2]);
      }
    }
    if (winner==="player" || winner==="cpu") {
      const x = winner==="player" ? -spread : spread;
      const y = (winner==="player" ? player.height : monster.height)*pScale+.23;
      cube(x,y,.08,.7,.16,.3,"#e8b952",gold);
      for (const dx of [-.27,0,.27]) cube(x+dx,y+.15,.08,.16,.18,.26,gold,"#fff5b4");
    }
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,1.03,0],scale});
  }

  function jump(view,{width,height,floor,world,player,tiles,avatarX,avatarY=0,jumping=false}) {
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
    const lift = Math.min(Math.max(0,avatarY),height*.19);
    const forwardArms = jumping ? .6 + .4 * Math.min(1,lift/(height*.19)) : 0;
    addSprite(scene,player,0,lift,0,bodyScale,spriteHeight*.44,false,true,forwardArms);
    addGear(scene,player,0,lift,0,bodyScale,spriteHeight*.44);
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,spriteHeight*.33,0],scale:1});
  }

  function avatar(view,{width,height,colors,backColors,leftColors,rightColors,outlineFree=false}) {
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
    addSprite(scene,{colors,width:20,height:23,backColors,leftColors,rightColors,outlineFree},0,0,0,1,11.5,false,true);
    const scale = Math.min(width/29,height/31);
    view.render({boxes:scene.boxes,billboards:scene.billboards,target:[0,10.4,0],scale});
  }

  window.VoxelScenes = {battle,jump,avatar};
})();
