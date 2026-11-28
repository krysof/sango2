(()=>{'use strict';

const canvas=document.getElementById('screen');
const ctx=canvas.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
const names=['guan','zhang_fei','zhao_yun','ma_chao','huang_zhong','xu_huang','xiahou_yuan','xiahou_dun','xu_chu','dian_wei','lu_bu','zhang_liao','gan_ning','taishi_ci','huang_gai','sun_ce'];
const projectiles={0:[144,64],1:[72,64],2:[56,48],3:[64,16],4:[104,56],8:[96,72],10:[48,72],11:[48,72],12:[104,32],15:[64,32]};
/* Literal width/height words from group-9 item 4, in 2B47 resource order. */
const roundResultWidths=[85,86,85,88,86,89,115,114,88,86,82,85,87,116,86,86,114,54];
const roundResultHeights=[28,27,27,27,27,27,28,27,28,28,27,27,29,27,27,28,26,24];
const images=new Map();
let arenaPaletteData=null;
function image(path){if(images.has(path))return images.get(path);const result=new Image();result.src='assets/'+path;images.set(path,result);return result;}
function loadAll(){
  const assets=['sft_screen.png','panda_screen.png','title_screen.png','roster_top.png','round_result.png','hud_portraits_p1.png','hud_portraits_p2.png','combat_impact_indices.png','combat_state_effect_indices.png','combat_actor_effect_indices.png','combat_actor_overlay_indices.png'];
  for(let i=0;i<6;i++)assets.push(`main_menu_${i}.png`);
  for(let i=0;i<16;i++)assets.push(`arena_indices_${String(i).padStart(2,'0')}.png`,`fighter_${names[i]}_indices.png`,`hud_template_${String(i).padStart(2,'0')}.png`,`hud_dynamic_${String(i).padStart(2,'0')}.png`,`select_left_${String(i).padStart(2,'0')}.png`,`select_right_${String(i).padStart(2,'0')}.png`);
  for(const key of Object.keys(projectiles))assets.push(`special_projectile_${key}_indices.png`);
  const loads=assets.map(path=>new Promise(resolve=>{const asset=image(path);asset.onload=asset.onerror=resolve;}));
  loads.push(fetch('assets/arena_palette.json').then(response=>response.json()).then(data=>{arenaPaletteData=data;}));
  return Promise.all(loads);
}

/* A9E6/A945 presentation order. Counts are NTSC VBlanks: each 6BC2/6BC6
   fade is 40 frames, followed by the recovered 54/108 BIOS-tick holds. */
const START_SFT_HOLD=40,START_SFT_FADE_OUT=218;
const START_PANDA_FADE_IN=258,START_PANDA_HOLD=298,START_PANDA_FADE_OUT=654;
const START_TITLE_FADE_IN=694,START_TITLE_READY=734;
const SCENE_STARTUP=0,SCENE_TITLE=1,SCENE_TITLE_FADE=2,SCENE_MENU=3,SCENE_SELECTION=4,SCENE_BATTLE=5,SCENE_BATTLE_FADE=6;
let scene=SCENE_STARTUP,sceneFrame=0,menuDisplayed=5,logicalMode=0;
let p1=0,p2=0,keys1=0,keys2=0,lastKeys1=0,lastKeys2=0,touch=0,last=0,acc=0,presentationAcc=0;
const bit1={ArrowRight:1,ArrowLeft:2,ArrowDown:4,ArrowUp:8,KeyZ:16,KeyX:32,Enter:64};
const bit2={KeyD:1,KeyA:2,KeyS:4,KeyW:8,KeyN:16,KeyM:32,ShiftLeft:64};
addEventListener('keydown',event=>{if(bit1[event.code]){keys1|=bit1[event.code];event.preventDefault();}else if(bit2[event.code]){keys2|=bit2[event.code];event.preventDefault();}});
addEventListener('keyup',event=>{if(bit1[event.code]){keys1&=~bit1[event.code];event.preventDefault();}else if(bit2[event.code]){keys2&=~bit2[event.code];event.preventDefault();}});
document.querySelectorAll('.key').forEach(element=>{const value=+element.dataset.bit;const on=event=>{touch|=value;event.preventDefault();},off=event=>{touch&=~value;event.preventDefault();};element.addEventListener('pointerdown',on);element.addEventListener('pointerup',off);element.addEventListener('pointercancel',off);element.addEventListener('pointerleave',off);});
function drawBlack(){ctx.fillStyle='#000';ctx.fillRect(0,0,320,224);}
function drawFade(path,alpha){drawBlack();ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,alpha));ctx.drawImage(image(path),0,0);ctx.restore();}

function drawStartup(){
  if(sceneFrame<START_SFT_HOLD)drawFade('sft_screen.png',(sceneFrame+1)/40);
  else if(sceneFrame<START_SFT_FADE_OUT)ctx.drawImage(image('sft_screen.png'),0,0);
  else if(sceneFrame<START_PANDA_FADE_IN)drawFade('sft_screen.png',(START_PANDA_FADE_IN-sceneFrame-1)/40);
  else if(sceneFrame<START_PANDA_HOLD)drawFade('panda_screen.png',(sceneFrame-START_PANDA_FADE_IN+1)/40);
  else if(sceneFrame<START_PANDA_FADE_OUT)ctx.drawImage(image('panda_screen.png'),0,0);
  else if(sceneFrame<START_TITLE_FADE_IN)drawFade('panda_screen.png',(START_TITLE_FADE_IN-sceneFrame-1)/40);
  else drawFade('title_screen.png',(sceneFrame-START_TITLE_FADE_IN+1)/40);
  if(sceneFrame>=START_TITLE_READY){scene=SCENE_TITLE;sceneFrame=0;}
}
function drawTitle(now){ctx.drawImage(image('title_screen.png'),0,0);if(now!==0){scene=SCENE_TITLE_FADE;sceneFrame=0;}}
function drawTitleFade(){drawFade('title_screen.png',(39-sceneFrame)/40);if(sceneFrame>=39){scene=SCENE_MENU;sceneFrame=0;menuDisplayed=5;}}

function menuStep(){
  /* A64E consumes P1 when nonzero and otherwise P2, then applies its exact
     direction and confirmation masks. */
  const edge1=(keys1|touch)&~lastKeys1,edge2=keys2&~lastKeys2;
  const edge=edge1!==0?edge1:edge2;
  if(edge&(1|4))menuDisplayed=menuDisplayed===5?0:menuDisplayed+1;
  else if(edge&(2|8))menuDisplayed=menuDisplayed===0?5:menuDisplayed-1;
  if(edge&(16|32)){
    const logical=5-menuDisplayed;
    /* 0353 has automatic P2; 0447 keeps both original controller slots live.
       Other incomplete modes remain visible and are never redirected. */
    if(logical===1||logical===2){logicalMode=logical;Module._sango_web_selection_begin(0,0,0,logical===1?2:0);p1=0;p2=0;scene=SCENE_SELECTION;sceneFrame=0;}
  }
}
function drawMenu(){menuStep();ctx.drawImage(image(`main_menu_${menuDisplayed}.png`),0,0);}
function selection(){
  /* A099/A1FA/A336 now run in the C99 reconstruction.  Arcade mode really
     displays both sides together, but only P1 is human-controlled: 4854h
     enables the recovered automatic P2 route and confirmation sequence. */
  const edge1=(keys1|touch)&~lastKeys1,edge2=keys2&~lastKeys2;
  const done=Module._sango_web_selection_tick(edge1,edge2);
  p1=Module._sango_web_selection_value(0);
  p2=Module._sango_web_selection_value(1);
  if(done){
    Module._sango_web_start(p1,p2,logicalMode===1?1:0);
    arenaPaletteLoad(p2);
    scene=SCENE_BATTLE;sceneFrame=0;acc=0;
  }
}
function drawSelection(){drawBlack();ctx.drawImage(image('roster_top.png'),0,0);ctx.drawImage(image(`select_left_${String(p1).padStart(2,'0')}.png`),0,56);ctx.drawImage(image(`select_right_${String(p2).padStart(2,'0')}.png`),80,64);}
function fval(player,field){return Module._sango_web_fighter_value(player,field);}
function pval(player,field){return Module._sango_web_projectile_value(player,field);}
function ival(index,field){return Module._sango_web_impact_value(index,field);}
function seval(index,field){return Module._sango_web_state_effect_value(index,field);}
function aeval(index,field){return Module._sango_web_actor_effect_value(index,field);}
function aoval(index,field){return Module._sango_web_actor_overlay_value(index,field);}
const fighterCanvases=[document.createElement('canvas'),document.createElement('canvas')],fighterContexts=fighterCanvases.map(canvas=>{canvas.width=208;canvas.height=136;return canvas.getContext('2d');}),fighterKeys=['',''];
const projectileCanvases=[document.createElement('canvas'),document.createElement('canvas')],projectileContexts=projectileCanvases.map(canvas=>canvas.getContext('2d')),projectileKeys=['',''];
let arenaPaletteGeneration=0;
function renderIndexedCell(canvas,cellCtx,path,cellWidth,cellHeight,frame,key,keys,slot){if(keys[slot]===key)return;canvas.width=cellWidth;canvas.height=cellHeight;const sourceImage=image(path),source=sourceIndexAtlas(path,sourceImage.naturalWidth,sourceImage.naturalHeight),pixels=cellCtx.createImageData(cellWidth,cellHeight),data=pixels.data,atlasWidth=sourceImage.naturalWidth;for(let py=0;py<cellHeight;py++)for(let px=0;px<cellWidth;px++){const sourceIndex=source[py*atlasWidth+frame*cellWidth+px];if(sourceIndex!==0){const colour=arenaState.source[sourceIndex],at=(py*cellWidth+px)*4;data[at]=colour>>>16;data[at+1]=(colour>>>8)&255;data[at+2]=colour&255;data[at+3]=255;}}cellCtx.putImageData(pixels,0,0);keys[slot]=key;}
function drawFighter(player){const id=fval(player,7),frame=fval(player,5),width=fval(player,2),height=fval(player,3),left=fval(player,0)-Module._sango_web_camera(),top=fval(player,1),orientation=fval(player,11),flipX=(orientation&1)!==0,flipY=(orientation&2)!==0,path=`fighter_${names[id]}_indices.png`,x=left-(208-width)/2,y=top-(flipY?0:136-height),key=[path,frame,arenaPaletteGeneration].join(',');renderIndexedCell(fighterCanvases[player],fighterContexts[player],path,208,136,frame,key,fighterKeys,player);ctx.save();ctx.translate(x+(flipX?208:0),y+(flipY?136:0));ctx.scale(flipX?-1:1,flipY?-1:1);ctx.drawImage(fighterCanvases[player],0,0);ctx.restore();}
function drawProjectile(player){if(!pval(player,0))return;const id=fval(player,7),dimensions=projectiles[id];if(!dimensions)return;const [cellWidth,cellHeight]=dimensions,frame=pval(player,5),width=pval(player,3),height=pval(player,4),orientation=pval(player,7),flipX=(orientation&1)!==0,flipY=(orientation&2)!==0,x=pval(player,1)-Module._sango_web_camera()-(cellWidth-width)/2,y=pval(player,2)-(cellHeight-height)/2,path=`special_projectile_${id}_indices.png`,key=[path,frame,arenaPaletteGeneration].join(',');renderIndexedCell(projectileCanvases[player],projectileContexts[player],path,cellWidth,cellHeight,frame,key,projectileKeys,player);ctx.save();ctx.translate(x+(flipX?cellWidth:0),y+(flipY?cellHeight:0));ctx.scale(flipX?-1:1,flipY?-1:1);ctx.drawImage(projectileCanvases[player],0,0);ctx.restore();}
const impactCanvas=document.createElement('canvas');impactCanvas.width=20;impactCanvas.height=20;
const impactCtx=impactCanvas.getContext('2d');let impactIndices=null;
function loadImpactIndices(){const scratch=document.createElement('canvas'),source=image('combat_impact_indices.png');scratch.width=180;scratch.height=20;const sourceCtx=scratch.getContext('2d',{willReadFrequently:true});sourceCtx.drawImage(source,0,0);const rgba=sourceCtx.getImageData(0,0,180,20).data;impactIndices=new Uint8Array(180*20);for(let at=0;at<impactIndices.length;at++)impactIndices[at]=rgba[at*4];}
function drawImpacts(){if(!impactIndices)loadImpactIndices();for(let index=0;index<8;index++){if(!ival(index,0))continue;const frame=ival(index,4)*3+ival(index,3),pixels=impactCtx.createImageData(20,20),data=pixels.data;for(let y=0;y<20;y++)for(let x=0;x<20;x++){const source=impactIndices[y*180+frame*20+x];if(source!==0){const colour=arenaState.source[source],at=(y*20+x)*4;data[at]=colour>>>16;data[at+1]=(colour>>>8)&255;data[at+2]=colour&255;data[at+3]=255;}}impactCtx.putImageData(pixels,0,0);ctx.drawImage(impactCanvas,ival(index,1)-Module._sango_web_camera(),ival(index,2));}}
const indexedEffectCanvas=document.createElement('canvas');indexedEffectCanvas.width=48;indexedEffectCanvas.height=32;
const indexedEffectCtx=indexedEffectCanvas.getContext('2d');const sourceIndexAtlases=new Map();
function sourceIndexAtlas(path,width,height){if(sourceIndexAtlases.has(path))return sourceIndexAtlases.get(path);const scratch=document.createElement('canvas'),scratchCtx=scratch.getContext('2d',{willReadFrequently:true});scratch.width=width;scratch.height=height;scratchCtx.drawImage(image(path),0,0);const rgba=scratchCtx.getImageData(0,0,width,height).data,result=new Uint8Array(width*height);for(let at=0;at<result.length;at++)result[at]=rgba[at*4];sourceIndexAtlases.set(path,result);return result;}
function drawIndexedEffect(path,atlasWidth,atlasHeight,cellWidth,cellHeight,frame,x,y,flip){const source=sourceIndexAtlas(path,atlasWidth,atlasHeight),pixels=indexedEffectCtx.createImageData(cellWidth,cellHeight),data=pixels.data;for(let py=0;py<cellHeight;py++)for(let px=0;px<cellWidth;px++){const sourceIndex=source[py*atlasWidth+frame*cellWidth+px];if(sourceIndex!==0){const colour=arenaState.source[sourceIndex],at=(py*cellWidth+px)*4;data[at]=colour>>>16;data[at+1]=(colour>>>8)&255;data[at+2]=colour&255;data[at+3]=255;}}indexedEffectCtx.putImageData(pixels,0,0);ctx.save();ctx.translate(x+(flip?cellWidth:0),y);ctx.scale(flip?-1:1,1);ctx.drawImage(indexedEffectCanvas,0,0,cellWidth,cellHeight,0,0,cellWidth,cellHeight);ctx.restore();}
function drawStateEffects(){for(let index=0;index<4;index++)if(seval(index,0))drawIndexedEffect('combat_state_effect_indices.png',96,16,24,16,seval(index,3),seval(index,1)-Module._sango_web_camera(),seval(index,2),seval(index,4)!==0);}
function drawActorEffects(){for(let index=0;index<2;index++)if(aeval(index,0))drawIndexedEffect('combat_actor_effect_indices.png',96,24,24,24,aeval(index,3),aeval(index,1)-Module._sango_web_camera(),aeval(index,2)-16,aeval(index,4)!==0);}
function drawActorOverlays(){for(let index=0;index<2;index++)if(aoval(index,0))drawIndexedEffect('combat_actor_overlay_indices.png',768,32,48,32,aoval(index,3),aoval(index,1)-Module._sango_web_camera(),aoval(index,2),false);}
const arenaCanvas=document.createElement('canvas');arenaCanvas.width=512;arenaCanvas.height=152;
const arenaCtx=arenaCanvas.getContext('2d',{alpha:false,willReadFrequently:true});arenaCtx.imageSmoothingEnabled=false;
const arenaTimers=new Uint16Array(6);let arenaState=null,arenaIndices=null;
function renderArenaPalette(){const pixels=arenaCtx.createImageData(512,152),data=pixels.data;for(let at=0;at<arenaIndices.length;at++){const colour=arenaState.source[arenaIndices[at]],offset=at*4;data[offset]=colour>>>16;data[offset+1]=(colour>>>8)&255;data[offset+2]=colour&255;data[offset+3]=255;}arenaCtx.putImageData(pixels,0,0);}
function arenaPaletteLoad(arena){const source=image(`arena_indices_${String(arena).padStart(2,'0')}.png`),data=arenaPaletteData[arena],scratch=document.createElement('canvas'),scratchCtx=scratch.getContext('2d',{willReadFrequently:true});scratch.width=512;scratch.height=152;scratchCtx.drawImage(source,0,0);const rgba=scratchCtx.getImageData(0,0,512,152).data;arenaIndices=new Uint8Array(512*152);for(let at=0;at<arenaIndices.length;at++)arenaIndices[at]=rgba[at*4];arenaState={data,source:data.dac.slice(),base:data.dac.slice(),display:data.display.slice()};arenaTimers.fill(0);arenaPaletteGeneration++;fighterKeys[0]=fighterKeys[1]=projectileKeys[0]=projectileKeys[1]='';renderArenaPalette();}
function rotateRight(values,start,count){if(count===0)return;const saved=values[start+count-1];for(let index=count-1;index!==0;index--)values[start+index]=values[start+index-1];values[start]=saved;}
function rotateLeft(values,start,count){if(count===0)return;const saved=values[start];for(let index=0;index+1<count;index++)values[start+index]=values[start+index+1];values[start+count-1]=saved;}
function rotateColumnsUp(values,start,rows){if(rows===0)return;for(let column=0;column<16;column++){const first=start+column,saved=values[first];for(let row=0;row+1<rows;row++)values[first+row*16]=values[first+(row+1)*16];values[first+(rows-1)*16]=saved;}}
function arenaPaletteTick(){if(!arenaState)return;let dirty=false;for(let index=0;index<arenaState.data.records.length;index++){const [mode,start,run,delay]=arenaState.data.records[index];if(arenaTimers[index]===0){arenaTimers[index]=delay;if(mode===0)rotateRight(arenaState.source,start,run);else if(mode===1)rotateLeft(arenaState.source,start,run);else if(mode===2)rotateColumnsUp(arenaState.source,start,run);dirty=true;}arenaTimers[index]--;}if(!dirty)return;arenaPaletteGeneration++;renderArenaPalette();}
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=320;shadowCanvas.height=9;
const shadowCtx=shadowCanvas.getContext('2d');const shadowInset=[20,12,6,2,0,2,6,12,20],shadowTrim=[40,24,12,4,0,4,12,24,40];
function drawActorShadows(){const add=new Uint8Array(320*9),camera=Module._sango_web_camera();for(let player=0;player<2;player++){const actorLeft=fval(player,0),actorWidth=fval(player,2);for(let row=0;row<9;row++){let x=actorLeft+shadowInset[row]-camera,width=actorWidth-shadowTrim[row];if(x<0){width+=x;x=0;}if(width<=0)break;if(x+width>320)width=320-x;if(width<=0)break;for(let column=0;column<width;column++){const at=row*320+x+column;add[at]=(add[at]+2)&255;}}}const pixels=shadowCtx.createImageData(320,9),rgba=pixels.data;for(let row=0;row<9;row++)for(let x=0;x<320;x++){const delta=add[row*320+x];if(delta!==0){const source=arenaIndices[(131+row)*512+x+camera],colour=arenaState.source[(source+delta)&255],at=(row*320+x)*4;rgba[at]=colour>>>16;rgba[at+1]=(colour>>>8)&255;rgba[at+2]=colour&255;rgba[at+3]=255;}}shadowCtx.putImageData(pixels,0,0);ctx.drawImage(shadowCanvas,0,171);}
const hudCanvas=document.createElement('canvas');hudCanvas.width=320;hudCanvas.height=40;
const hudCtx=hudCanvas.getContext('2d',{alpha:false});hudCtx.imageSmoothingEnabled=false;
let hudKey='';
function hudColours(arena){const atlas=image(`hud_dynamic_${String(arena).padStart(2,'0')}.png`),sample=document.createElement('canvas'),sampleCtx=sample.getContext('2d',{willReadFrequently:true});sample.width=176;sample.height=16;sampleCtx.drawImage(atlas,0,0);const rgba=sampleCtx.getImageData(160,15,16,1).data,result=[];for(let i=0;i<16;i++)result.push(`rgb(${rgba[i*4]},${rgba[i*4+1]},${rgba[i*4+2]})`);return result;}
function hudPixel(colours,x,y,index){hudCtx.fillStyle=colours[index];hudCtx.fillRect(x,y,1,1);}
function hudColumn(colours,x,y,position,shades,empty,filled){const edge=position===0||position===99;if(filled){if(edge){hudPixel(colours,x,y+1,shades[0]);hudPixel(colours,x,y+2,shades[1]);hudPixel(colours,x,y+3,shades[0]);}else{const order=[0,1,2,2,1,0];for(let row=0;row<6;row++)hudPixel(colours,x,y+row,shades[order[row]]);}}else{let low=empty[0],high=empty[1],count=edge?4:6;if(position&1)[low,high]=[high,low];if(edge){[low,high]=[high,low];y++;}for(let row=0;row<count;row++)hudPixel(colours,x,y+row,(row&1)?high:low);}}
function hudHealthColumn(colours,x,y,position,band){const first=[0,2,6,9],meter=[1,2,3,4,5,6,7,8,9,10,11,12];if(band===0)hudColumn(colours,x,y,position,[0,0,0],[meter[0],meter[1]],false);else{const index=first[band];hudColumn(colours,x,y,position,[meter[index],meter[index+1],meter[index+2]],[meter[0],meter[1]],true);}}
function hudHealth(colours,first,second){const health=[first,second],lower=[0,0],bands=[0,0],threshold=[0,0];for(let side=0;side<2;side++){if(health[side]!==0){const value=health[side]-1;lower[side]=Math.floor(value/100);bands[side]=lower[side]+1;threshold[side]=value%100+1;}}for(let position=0;position<100;position++){hudHealthColumn(colours,139-position,9,position,position<threshold[0]?bands[0]:lower[0]);hudHealthColumn(colours,180+position,9,position,position<threshold[1]?bands[1]:lower[1]);}}
function hudPower(colours,first,second){for(let position=0;position<100;position++){hudColumn(colours,139-position,20,position,[7,8,9],[1,6],position<first);hudColumn(colours,180+position,20,position,[7,8,9],[1,6],position<second);}}
function rebuildHud(arena,time,hp1,hp2,pw1,pw2,wins1,wins2){const n=String(arena).padStart(2,'0'),atlas=image(`hud_dynamic_${n}.png`),colours=hudColours(arena);hudCtx.drawImage(image(`hud_template_${n}.png`),0,0);hudHealth(colours,hp1,hp2);hudPower(colours,pw1,pw2);hudCtx.drawImage(atlas,Math.floor(time/10)*16,0,16,16,143,4,16,16);hudCtx.drawImage(atlas,(time%10)*16,0,16,16,161,4,16,16);for(let marker=0;marker<wins1;marker++)hudCtx.drawImage(atlas,160,0,8,8,39+marker*8,23,8,8);for(let marker=0;marker<wins2;marker++)hudCtx.drawImage(atlas,160,0,8,8,272-marker*8,23,8,8);}
function drawHud(){const time=Module._sango_web_round_time(),hp1=fval(0,4),hp2=fval(1,4),pw1=fval(0,8),pw2=fval(1,8),wins1=fval(0,9),wins2=fval(1,9),key=[p2,time,hp1,hp2,pw1,pw2,wins1,wins2].join(',');if(time!==100){if(key!==hudKey){rebuildHud(p2,time,hp1,hp2,pw1,pw2,wins1,wins2);hudKey=key;}ctx.drawImage(hudCanvas,0,0);}ctx.drawImage(image('hud_portraits_p1.png'),p1*40,0,40,40,0,0,40,40);ctx.drawImage(image('hud_portraits_p2.png'),p2*40,0,40,40,280,0,40,40);}
function drawRoundResult(){if(Module._sango_web_mode()!==2||Module._sango_web_round_result_phase()===0)return;const resource=Module._sango_web_round_result();const width=roundResultWidths[resource],height=roundResultHeights[resource];ctx.drawImage(image('round_result.png'),resource*120,0,120,32,160-width/2,47-height/2,120,32);}
function drawBattle(){drawBlack();ctx.drawImage(arenaCanvas,-Module._sango_web_camera(),40);drawActorShadows();drawFighter(0);drawFighter(1);drawProjectile(0);drawProjectile(1);drawStateEffects();drawImpacts();drawActorEffects();drawActorOverlays();drawHud();drawRoundResult();}
function drawBattleFade(){drawBattle();ctx.fillStyle=`rgba(0,0,0,${Math.min(1,(sceneFrame+1)/40)})`;ctx.fillRect(0,0,320,224);if(sceneFrame>=39){scene=SCENE_MENU;sceneFrame=0;menuDisplayed=5;logicalMode=0;}}
function frame(time){const now1=keys1|touch,now2=keys2,elapsed=Math.min(100,time-last);presentationAcc+=elapsed;while(presentationAcc>=1000/59.922){sceneFrame++;presentationAcc-=1000/59.922;}if(scene===SCENE_STARTUP)drawStartup();else if(scene===SCENE_TITLE)drawTitle(now1|now2);else if(scene===SCENE_TITLE_FADE)drawTitleFade();else if(scene===SCENE_MENU)drawMenu();else if(scene===SCENE_SELECTION){selection();drawSelection();}else if(scene===SCENE_BATTLE_FADE)drawBattleFade();else{acc+=elapsed;const step=1000/26.482;while(acc>=step){const paletteActive=Module._sango_web_mode()===1||Module._sango_web_mode()===2;Module._sango_web_tick(now1,now2);if(paletteActive)arenaPaletteTick();acc-=step;}drawBattle();if(logicalMode===2&&Module._sango_web_mode()===3){scene=SCENE_BATTLE_FADE;sceneFrame=0;}}lastKeys1=now1;lastKeys2=now2;last=time;requestAnimationFrame(frame);}
window.Sango={boot:async()=>{await loadAll();last=performance.now();requestAnimationFrame(frame);},scene:()=>scene,menuDisplayed:()=>menuDisplayed,selection:()=>[p1,p2]};
})();
