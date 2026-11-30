(()=>{'use strict';

const canvas=document.getElementById('screen');
const ctx=canvas.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
const images=new Map();
let titleIntroData=null,dosPcmAvailable=new Set();
let selectionPaletteData=null,selectionRecordData=null,menuPaletteData=null,staticPaletteData=null,optionsData=null,loadMenuData=null,lordMenuData=null,strategyMenuData=null;
function image(path){if(images.has(path))return images.get(path);const result=new Image();result.src='assets/'+path;images.set(path,result);return result;}
function loadAll(){
  const assets=['wasm_sft_screen_indices.png','wasm_panda_screen_indices.png','wasm_title_screen_indices.png','title_intro_frames_wasm_indices.png','title_intro_glyphs_wasm_indices.png','selection_background_indices.png','selection_portraits_normal_indices.png','selection_portraits_alternate_indices.png','selection_cursor_indices.png','selection_marker_indices.png','selection_confirm_indices.png'];
  for(let i=0;i<6;i++)assets.push(`wasm_main_menu_${i}_indices.png`);
  for(let i=0;i<3;i++)assets.push(`wasm_options_base_${i}_indices.png`,`wasm_options_records_${i}_indices.png`);
  for(let i=0;i<10;i++)assets.push(`wasm_load_menu_${i}_indices.png`);
  for(let i=0;i<4;i++)assets.push(`wasm_lord_menu_${i}_indices.png`);
  for(let i=0;i<6;i++)assets.push(`wasm_strategy_menu_${i}_indices.png`);
  const loads=assets.map(path=>new Promise(resolve=>{const asset=image(path);if(asset.complete)resolve();else asset.onload=asset.onerror=resolve;}));
  loads.push(fetch('assets/selection_palette.json').then(response=>response.json()).then(data=>{selectionPaletteData=data;}));
  loads.push(fetch('assets/wasm_main_menu_palette.json').then(response=>response.json()).then(data=>{menuPaletteData=data;}));
  loads.push(fetch('assets/wasm_static_palettes.json').then(response=>response.json()).then(data=>{staticPaletteData=data;}));
  loads.push(fetch('assets/selection_records.json').then(response=>response.json()).then(data=>{selectionRecordData=data;}));
  loads.push(fetch('assets/title_intro.json').then(response=>response.json()).then(data=>{titleIntroData=data;}));
  loads.push(fetch('assets/wasm_options.json').then(response=>response.json()).then(data=>{optionsData=data;}));
  loads.push(fetch('assets/wasm_load_menu.json').then(response=>response.json()).then(data=>{loadMenuData=data;}));
  loads.push(fetch('assets/wasm_lord_menu.json').then(response=>response.json()).then(data=>{lordMenuData=data;}));
  loads.push(fetch('assets/wasm_strategy_menu.json').then(response=>response.json()).then(data=>{strategyMenuData=data;}));
  loads.push(fetch('assets/dos_g40_pcm.json').then(response=>response.json()).then(data=>{dosPcmAvailable=new Set(data);}));
  return Promise.all(loads);
}

const SCENE_STARTUP=0,SCENE_STORY=1,SCENE_TITLE=2,SCENE_MENU=4,SCENE_SELECTION=5,SCENE_BATTLE=6,SCENE_TERMINAL=7,SCENE_OPTIONS=8,SCENE_LOAD=9,SCENE_LORD=10,SCENE_STRATEGY=11,SCENE_BONUS=12,SCENE_POST_BATTLE=13,SCENE_HIGH_SCORE=14;
let scene=SCENE_STARTUP,sceneFrame=0,menuDisplayed=5,logicalMode=0,menuStarted=false,introStarted=false,storyStarted=false,waitStarted=false;
let p1=0,p2=0,keys1=0,keys2=0,lastKeys1=0,lastKeys2=0,touch1=0,touch2=0,last=0,acc=0,presentationAcc=0;
let bootBiosSeed=0,battlePrepared=0,battleFlowBegun=0;
const saveStorageKey='sango_fighter2.dos-save-v1';let saveGeneration=0;
function restoreSave(){try{const encoded=localStorage.getItem(saveStorageKey);if(!encoded)return false;const binary=atob(encoded),size=Module._sango_web_save_image_size();if(binary.length!==size)return false;const heap=Module.sangoHeapU8(),pointer=Module._sango_web_save_image_pointer()>>>0;for(let i=0;i<size;i++)heap[pointer+i]=binary.charCodeAt(i);const ok=Module._sango_web_save_import()!==0;saveGeneration=Module._sango_web_save_generation();return ok;}catch(_){return false;}}
function persistSave(){const generation=Module._sango_web_save_generation();if(generation===saveGeneration)return false;const heap=Module.sangoHeapU8(),pointer=Module._sango_web_save_image_pointer()>>>0,size=Module._sango_web_save_image_size();let binary='';for(let start=0;start<size;start+=512)binary+=String.fromCharCode(...heap.subarray(pointer+start,pointer+Math.min(size,start+512)));try{localStorage.setItem(saveStorageKey,btoa(binary));saveGeneration=generation;return true;}catch(_){return false;}}
const bit1={KeyQ:10,KeyA:2,KeyZ:6,KeyX:4,KeyC:5,KeyD:1,KeyE:9,KeyW:8,Tab:16,ShiftLeft:32};
const bit2={Numpad7:10,Numpad4:2,Numpad1:6,Numpad2:4,Numpad3:5,Numpad6:1,Numpad9:9,Numpad8:8,Enter:16,NumpadEnter:16,ShiftRight:32};
let dosAudioContext=null,bonusAudioRead=0,dosAudioStarted=0,dosAudioErrors=0;const dosAudioBuffers=new Map();
function unlockDosAudio(){const AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AudioContextClass)return null;if(!dosAudioContext)dosAudioContext=new AudioContextClass();if(dosAudioContext.state==='suspended')dosAudioContext.resume();return dosAudioContext;}
function dosPcmBuffer(bank,record){const key=`${bank}:${record}`,stem=`dos_g40_${String(bank).padStart(2,'0')}_${String(record).padStart(2,'0')}`;if(!dosPcmAvailable.has(stem))return Promise.resolve(null);if(!dosAudioBuffers.has(key)){dosAudioBuffers.set(key,fetch(`assets/${stem}.wav`).then(response=>{if(!response.ok)throw new Error(`missing original DOS PCM ${stem}.wav`);return response.arrayBuffer();}).then(data=>unlockDosAudio().decodeAudioData(data)).catch(error=>{dosAudioErrors++;console.error(error);return null;}));}return dosAudioBuffers.get(key);}
function playDosPcm(bank,request){const context=unlockDosAudio(),record=request&63;if(!context)return;dosPcmBuffer(bank,record).then(buffer=>{if(!buffer)return;const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);source.start();dosAudioStarted++;});}
function pumpBonusAudio(){const count=Module._sango_web_bonus_state(19)>>>0;if(count<bonusAudioRead)bonusAudioRead=0;while(bonusAudioRead<count){const request=Module._sango_web_bonus_audio_event(bonusAudioRead,0),bank=Module._sango_web_bonus_audio_event(bonusAudioRead,1);playDosPcm(bank,request);bonusAudioRead++;}}
addEventListener('keydown',event=>{unlockDosAudio();if(event.code==='Escape'){globalThis.Module?._sango_web_battle_runtime_key_set?.(1,1);event.preventDefault();}else if(bit1[event.code]){keys1|=bit1[event.code];event.preventDefault();}else if(bit2[event.code]){keys2|=bit2[event.code];event.preventDefault();}});
addEventListener('keyup',event=>{if(event.code==='Escape'){globalThis.Module?._sango_web_battle_runtime_key_set?.(1,0);event.preventDefault();}else if(bit1[event.code]){keys1&=~bit1[event.code];event.preventDefault();}else if(bit2[event.code]){keys2&=~bit2[event.code];event.preventDefault();}});
const virtualPointers=new Map();
function updateVirtual(){touch1=touch2=0;for(const value of virtualPointers.values()){if(value.player===0)touch1|=value.bits;else touch2|=value.bits;}}
document.querySelectorAll('.key[data-bit]').forEach(element=>{const player=+element.dataset.player,bits=+element.dataset.bit;const down=event=>{unlockDosAudio();virtualPointers.set(event.pointerId,{player,bits,element});element.classList.add('pressed');element.setPointerCapture?.(event.pointerId);updateVirtual();event.preventDefault();},up=event=>{const held=virtualPointers.get(event.pointerId);if(held)held.element.classList.remove('pressed');virtualPointers.delete(event.pointerId);updateVirtual();event.preventDefault();};element.addEventListener('pointerdown',down);element.addEventListener('pointerup',up);element.addEventListener('pointercancel',up);element.addEventListener('lostpointercapture',up);});
function resolution(width,height){if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;canvas.style.aspectRatio=`${width}/${height}`;ctx.imageSmoothingEnabled=false;}}
function drawBlack(){ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);}
const fadeCanvas=document.createElement('canvas');const fadeCtx=fadeCanvas.getContext('2d',{alpha:false});let fadeKey='';
function drawIndexedFade(path,width,height,palette,direction,remaining,total){const key=[path,direction,remaining].join(',');if(key!==fadeKey){if(fadeCanvas.width!==width||fadeCanvas.height!==height){fadeCanvas.width=width;fadeCanvas.height=height;}const source=sourceIndexAtlas(path,width,height),pixels=fadeCtx.createImageData(width,height),rgba=pixels.data,step=direction===1?remaining:(direction===2?total-remaining:0);for(let at=0;at<source.length;at++){const colour=source[at]*3,out=at*4;rgba[out]=selectionDacComponent(palette[colour],0,step,total);rgba[out+1]=selectionDacComponent(palette[colour+1],0,step,total);rgba[out+2]=selectionDacComponent(palette[colour+2],0,step,total);rgba[out+3]=255;}fadeCtx.putImageData(pixels,0,0);fadeKey=key;}drawBlack();ctx.drawImage(fadeCanvas,0,0);}

function drawStartup(elapsed,presentationTicks){
  if(!introStarted){Module._sango_web_intro_begin();introStarted=true;}
  const done=Module._sango_web_intro_tick(Math.max(0,Math.round(elapsed*1000)),presentationTicks);
  const sft=Module._sango_web_intro_state(1)===1,path=sft?'wasm_sft_screen_indices.png':'wasm_panda_screen_indices.png',width=sft?320:640,height=sft?200:480,palette=sft?staticPaletteData.sft:staticPaletteData.panda;resolution(width,height);
  drawIndexedFade(path,width,height,palette,Module._sango_web_intro_state(3),Module._sango_web_intro_state(2),40);
  if(done){scene=SCENE_STORY;sceneFrame=0;}
}
const titleStoryCanvas=document.createElement('canvas');titleStoryCanvas.width=640;titleStoryCanvas.height=480;
const titleStoryCtx=titleStoryCanvas.getContext('2d',{alpha:false});titleStoryCtx.imageSmoothingEnabled=false;
let titleGlyphMap=null;
let titleStoryKey='';
function titleGlyphs(){
  if(titleGlyphMap)return titleGlyphMap;
  titleGlyphMap=new Map();
  for(const glyph of titleIntroData.glyphs)titleGlyphMap.set(`${glyph.wide}:${glyph.character}`,glyph);
  return titleGlyphMap;
}
function drawStory(elapsed,presentationTicks){
  resolution(640,480);
  if(!storyStarted){Module._sango_web_title_story_begin();storyStarted=true;}
  const packed=(keys1|touch1)|((keys2|touch2)<<8);
  const done=Module._sango_web_title_story_tick(Math.max(0,Math.round(elapsed*1000)),packed,presentationTicks);
  const storyScene=Module._sango_web_title_story_state(1),storyFrame=Module._sango_web_title_story_state(2),direction=Module._sango_web_title_story_state(4),remaining=Module._sango_web_title_story_state(3),glyphCount=Module._sango_web_title_story_state(6),key=[storyScene,storyFrame,direction,remaining,glyphCount].join(',');
  if(key!==titleStoryKey){const atlas=sourceIndexAtlas('title_intro_frames_wasm_indices.png',3840,2400),buffer=new Uint8Array(640*480);for(let y=0;y<480;y++){const start=(storyScene*480+y)*3840+storyFrame*640;buffer.set(atlas.subarray(start,start+640),y*640);}const glyphImage=image('title_intro_glyphs_wasm_indices.png'),glyphSource=sourceIndexAtlas('title_intro_glyphs_wasm_indices.png',glyphImage.naturalWidth,glyphImage.naturalHeight),glyphMap=titleGlyphs();for(let index=0;index<glyphCount;index++){const character=Module._sango_web_title_story_glyph(index,0),x=Module._sango_web_title_story_glyph(index,1),y=Module._sango_web_title_story_glyph(index,2),wide=Module._sango_web_title_story_glyph(index,3),glyph=glyphMap.get(`${wide}:${character}`);if(!glyph)continue;for(let gy=0;gy<15;gy++)for(let gx=0;gx<glyph.width;gx++){const value=glyphSource[(glyph.y+gy)*glyphImage.naturalWidth+glyph.x+gx],dx=x+gx,dy=y+gy;if(value!==0&&dx>=0&&dx<640&&dy>=0&&dy<480)buffer[dy*640+dx]=value;}}const pixels=titleStoryCtx.createImageData(640,480),rgba=pixels.data,palette=titleIntroData.palette6,step=direction===1?remaining:(direction===2?20-remaining:0);for(let at=0;at<buffer.length;at++){const colour=buffer[at]*3,out=at*4;rgba[out]=selectionDacComponent(palette[colour],0,step,20);rgba[out+1]=selectionDacComponent(palette[colour+1],0,step,20);rgba[out+2]=selectionDacComponent(palette[colour+2],0,step,20);rgba[out+3]=255;}titleStoryCtx.putImageData(pixels,0,0);titleStoryKey=key;}
  drawBlack();ctx.drawImage(titleStoryCanvas,0,0);
  if(done){scene=SCENE_TITLE;sceneFrame=0;}
}
function drawTitle(presentationTicks){
  resolution(640,480);
  if(!waitStarted){Module._sango_web_wait_screen_begin();waitStarted=true;}
  const done=Module._sango_web_wait_screen_tick((keys1|touch1)|((keys2|touch2)<<8),presentationTicks);
  drawIndexedFade('wasm_title_screen_indices.png',640,480,staticPaletteData.title,Module._sango_web_wait_screen_state(2),Module._sango_web_wait_screen_state(1),40);
  if(done){scene=SCENE_MENU;sceneFrame=0;menuDisplayed=5;waitStarted=false;}
}

function beginMenu(){
  if(menuStarted)return;
  Module._sango_web_menu_begin(keys1|touch1,keys2|touch2);
  menuStarted=true;
}
const menuCanvas=document.createElement('canvas');menuCanvas.width=640;menuCanvas.height=480;const menuCtx=menuCanvas.getContext('2d',{alpha:false});let menuKey='';
function rebuildMenu(displayed,phase,remaining){const source=sourceIndexAtlas(`wasm_main_menu_${displayed}_indices.png`,640,480),pixels=menuCtx.createImageData(640,480),rgba=pixels.data,palette=menuPaletteData.dac6,step=phase===3?40-remaining:0;for(let at=0;at<source.length;at++){const colour=source[at]*3,out=at*4;rgba[out]=selectionDacComponent(palette[colour],0,step,40);rgba[out+1]=selectionDacComponent(palette[colour+1],0,step,40);rgba[out+2]=selectionDacComponent(palette[colour+2],0,step,40);rgba[out+3]=255;}menuCtx.putImageData(pixels,0,0);}
function drawMenu(presentationTicks){
  resolution(640,480);
  beginMenu();
  const done=Module._sango_web_menu_tick(keys1|touch1,keys2|touch2,presentationTicks);
  menuDisplayed=Module._sango_web_menu_displayed();
  const phase=Module._sango_web_menu_debug(8),remaining=Module._sango_web_menu_debug(9),key=`${menuDisplayed},${phase},${remaining}`;if(key!==menuKey){rebuildMenu(menuDisplayed,phase,remaining);menuKey=key;}ctx.drawImage(menuCanvas,0,0);
  if(done){
    const result=Module._sango_web_menu_result();
    logicalMode=Module._sango_web_dispatch_main_mode(result,bootBiosSeed);
    menuStarted=false;
    if(logicalMode===0x0353||logicalMode===0x0447){p1=0;p2=0;scene=SCENE_SELECTION;sceneFrame=0;}
    else if(logicalMode===0x06f1&&Module._sango_web_exit_begin()){scene=SCENE_TERMINAL;sceneFrame=0;}
    else if(logicalMode===0x04d7&&Module._sango_web_options_begin(keys1|touch1,keys2|touch2)){scene=SCENE_OPTIONS;sceneFrame=0;}
    else if(logicalMode===0x0494&&Module._sango_web_load_begin(keys1|touch1,keys2|touch2)){scene=SCENE_LOAD;sceneFrame=0;}
    else if(logicalMode===0x02f6&&Module._sango_web_lord_begin(keys1|touch1,keys2|touch2)){scene=SCENE_LORD;sceneFrame=0;}
  }
}
function selection(elapsed,presentationTicks){
  /* A099/A1FA/A336 now run in the C99 reconstruction.  Arcade mode really
     displays both sides together, but only P1 is human-controlled: 4854h
     enables the recovered automatic P2 route and confirmation sequence. */
  const done=Module._sango_web_selection_tick(keys1|touch1,keys2|touch2,Math.max(0,Math.round(elapsed*1000)),presentationTicks);
  p1=Module._sango_web_selection_value(0);
  p2=Module._sango_web_selection_value(1);
  if(done){
    if(Module._sango_web_selection_next_target()===0x2bf1){battlePrepared=Module._sango_web_battle_match_begin();battleFlowBegun=battlePrepared===4?Module._sango_web_battle_flow_begin():0;if(battlePrepared===4&&battleFlowBegun){scene=SCENE_BATTLE;sceneFrame=0;acc=0;}}
  }
}
const selectionCanvas=document.createElement('canvas');selectionCanvas.width=320;selectionCanvas.height=200;
const selectionCtx=selectionCanvas.getContext('2d',{alpha:false});let selectionKey='';
const sourceIndexAtlases=new Map();
function sourceIndexAtlas(path,width,height){if(sourceIndexAtlases.has(path))return sourceIndexAtlases.get(path);const scratch=document.createElement('canvas'),scratchCtx=scratch.getContext('2d',{willReadFrequently:true});scratch.width=width;scratch.height=height;scratchCtx.drawImage(image(path),0,0);const rgba=scratchCtx.getImageData(0,0,width,height).data,result=new Uint8Array(width*height);for(let at=0;at<result.length;at++)result[at]=rgba[at*4];sourceIndexAtlases.set(path,result);return result;}
function selectionOverlay(destination,source,sourceWidth,sx,sy,width,height,dx,dy,flip){for(let y=0;y<height;y++)for(let x=0;x<width;x++){const value=source[(sy+y)*sourceWidth+sx+x];if(value===0)continue;const targetX=dx+(flip?width-1-x:x),targetY=dy+y;if(targetX>=0&&targetX<320&&targetY>=0&&targetY<200)destination[targetY*320+targetX]=value;}}
function selectionDacComponent(source6,target6,step,total=80){const value6=source6+Math.trunc((target6-source6)*step/total);return Math.floor((value6*255+31)/63);}
function rebuildSelection(){
  const descriptor1=Module._sango_web_selection_state(0),descriptor2=Module._sango_web_selection_state(1),active=Module._sango_web_selection_state(2),ready=Module._sango_web_selection_state(3),mode=Module._sango_web_selection_state(4),tick=Module._sango_web_selection_state(5),descriptors=[descriptor1,descriptor2];
  const background=sourceIndexAtlas('selection_background_indices.png',320,200),normal=sourceIndexAtlas('selection_portraits_normal_indices.png',3712,130),alternate=sourceIndexAtlas('selection_portraits_alternate_indices.png',3712,130),cursors=sourceIndexAtlas('selection_cursor_indices.png',2304,40),markers=sourceIndexAtlas('selection_marker_indices.png',66,36),confirms=sourceIndexAtlas('selection_confirm_indices.png',462,79),buffer=new Uint8Array(background),order=active!==0?[0,1]:[1,0];
  for(const side of order){const descriptor=descriptors[side],choice=descriptor&15,[width,height]=selectionRecordData.portrait_sizes[choice],source=(descriptor&0x8000)!==0?alternate:normal;selectionOverlay(buffer,source,3712,choice*232,0,width,height,side===0?0:320-width,200-height,side!==0);}
  for(let side=0;side<2;side++){const choice=descriptors[side]&15,[width,height]=selectionRecordData.cursor_sizes[choice];selectionOverlay(buffer,cursors,2304,choice*144,0,width,height,Math.floor((160-width)/2)+side*160,195-height,false);}
  for(let side=0;side<2;side++){const committed=(ready&(1<<side))!==0,live=(mode&(1<<side))!==0;if(!committed&&!(live&&(tick&1)!==0))continue;const choice=descriptors[side]&15,[width,height]=selectionRecordData.marker_sizes[side],x=(choice&7)*34+24,y=(side===0?0:3)+((choice&8)!==0?34:0);selectionOverlay(buffer,markers,66,side*33,0,width,height,x,y,false);}
  const finish=Module._sango_web_selection_state(8),confirmFrame=Module._sango_web_selection_state(9);if(finish>=1&&finish<=3){const [width,height]=selectionRecordData.confirm_sizes[confirmFrame],[x,y]=selectionRecordData.confirm_offsets[confirmFrame];selectionOverlay(buffer,confirms,462,confirmFrame*66,0,width,height,x,y,false);}
  const phase=Module._sango_web_selection_state(6),fadeIn=Module._sango_web_selection_state(7),fadeOut=Module._sango_web_selection_state(11),pixels=selectionCtx.createImageData(320,200),rgba=pixels.data,palette=selectionPaletteData.dac6;for(let at=0;at<buffer.length;at++){const colour=buffer[at]*3,out=at*4,step=phase===1?fadeIn:(finish===3?80-fadeOut:0),target=finish===3?63:0;rgba[out]=selectionDacComponent(palette[colour],target,step);rgba[out+1]=selectionDacComponent(palette[colour+1],target,step);rgba[out+2]=selectionDacComponent(palette[colour+2],target,step);rgba[out+3]=255;}selectionCtx.putImageData(pixels,0,0);
}
function drawSelection(){resolution(320,200);const key=[Module._sango_web_selection_state(0),Module._sango_web_selection_state(1),Module._sango_web_selection_state(2),Module._sango_web_selection_state(3),Module._sango_web_selection_state(4),Module._sango_web_selection_state(5)&1,Module._sango_web_selection_state(6),Module._sango_web_selection_state(7),Module._sango_web_selection_state(8),Module._sango_web_selection_state(9),Module._sango_web_selection_state(11)].join(',');if(key!==selectionKey){rebuildSelection();selectionKey=key;}drawBlack();ctx.drawImage(selectionCanvas,0,0);}
const battleRawCanvas=document.createElement('canvas');battleRawCanvas.width=320;battleRawCanvas.height=200;const battleRawCtx=battleRawCanvas.getContext('2d',{alpha:false});
function battleRawTick(elapsed){const packed=(keys1|touch1)|((keys2|touch2)<<8),phase=Module._sango_web_battle_flow_tick(Math.max(0,Math.round(elapsed*1000)),packed);if(phase===7&&logicalMode===0x0447){scene=SCENE_MENU;sceneFrame=0;menuStarted=false;menuDisplayed=5;}else if(phase===7&&logicalMode===0x0353){const next=Module._sango_web_elimination_after_battle();if(next===1){scene=SCENE_SELECTION;sceneFrame=0;selectionKey='';}else if(next===3&&Module._sango_web_bonus_begin()){bonusAudioRead=0;scene=SCENE_BONUS;sceneFrame=0;}else if(next===4&&Module._sango_web_post_battle_begin()){scene=SCENE_POST_BATTLE;sceneFrame=0;}}return phase;}
function bonusRawTick(elapsed){const packed=(keys1|touch1)|((keys2|touch2)<<8),done=Module._sango_web_bonus_tick(Math.max(0,Math.round(elapsed*1000)),packed);pumpBonusAudio();if(done){scene=SCENE_SELECTION;sceneFrame=0;selectionKey='';}return done;}
function postBattleRawTick(elapsed){const packed=(keys1|touch1)|((keys2|touch2)<<8),done=Module._sango_web_post_battle_tick(Math.max(0,Math.round(elapsed*1000)),packed);if(done){if(Module._sango_web_post_battle_state(2)!==0&&Module._sango_web_high_score_begin()){scene=SCENE_HIGH_SCORE;sceneFrame=0;}else if(Module._sango_web_post_battle_state(8)===1){scene=SCENE_SELECTION;sceneFrame=0;selectionKey='';}}return done;}
function highScoreRawTick(elapsed){const packed=(keys1|touch1)|((keys2|touch2)<<8),done=Module._sango_web_high_score_tick(Math.max(0,Math.round(elapsed*1000)),packed);if(done){scene=SCENE_MENU;sceneFrame=0;menuStarted=false;menuDisplayed=5;}return done;}
function drawBattleRaw(){resolution(320,200);const heap=Module.sangoHeapU8(),framePointer=Module._sango_web_battle_framebuffer_pointer()>>>0,palettePointer=Module._sango_web_battle_palette_pointer()>>>0,frame=heap.subarray(framePointer,framePointer+64000),palette=heap.subarray(palettePointer,palettePointer+768),pixels=battleRawCtx.createImageData(320,200),rgba=pixels.data;for(let at=0;at<64000;at++){const colour=frame[at]*3,out=at*4;rgba[out]=Math.floor((palette[colour]*255+31)/63);rgba[out+1]=Math.floor((palette[colour+1]*255+31)/63);rgba[out+2]=Math.floor((palette[colour+2]*255+31)/63);rgba[out+3]=255;}battleRawCtx.putImageData(pixels,0,0);drawBlack();ctx.drawImage(battleRawCanvas,0,0);}
const optionsCanvas=document.createElement('canvas');optionsCanvas.width=640;optionsCanvas.height=480;const optionsCtx=optionsCanvas.getContext('2d',{alpha:false});let optionsKey='';
function optionsOverlay(buffer,atlas,item,x,y){const size=optionsData.record_sizes[item-1],sx=(item-1)*optionsData.record_stride;for(let row=0;row<size[1];row++)for(let column=0;column<size[0];column++){const value=atlas[row*(optionsData.record_stride*27)+sx+column],dx=x+column,dy=y+row;if(value!==0&&dx>=0&&dx<640&&dy>=0&&dy<480)buffer[dy*640+dx]=value;}}
function rebuildOptions(){const language=Math.min(2,Module._sango_web_options_state(7)),phase=Module._sango_web_options_state(0),selection=Module._sango_web_options_state(1),cursor=Module._sango_web_options_state(2)&1,category=Module._sango_web_options_state(3),base=sourceIndexAtlas(`wasm_options_base_${language}_indices.png`,640,480),atlas=sourceIndexAtlas(`wasm_options_records_${language}_indices.png`,optionsData.record_stride*27,optionsData.record_height),buffer=new Uint8Array(base),values=[];for(let i=0;i<6;i++)values.push(Module._sango_web_options_state(16+i));if(phase===1){for(let i=0;i<6;i++)optionsOverlay(buffer,atlas,optionsData.option_items[i][values[i]],0x16b,0x31+i*0x30);optionsOverlay(buffer,atlas,optionsData.main_cursor_items[cursor],0x8e,0x31+category*0x30);}else if(phase===2){for(let value=0;value<optionsData.option_counts[category];value++)optionsOverlay(buffer,atlas,optionsData.option_items[category][value],0x16b,0x31+category*0x30+value*0x30);optionsOverlay(buffer,atlas,optionsData.submenu_cursor_items[cursor],0x16b,0x31+category*0x30+selection*0x30);}else if(phase===3){const controls=[Module._sango_web_options_state(8)&1,Module._sango_web_options_state(9)&1],positions=optionsData.control_positions;optionsOverlay(buffer,atlas,optionsData.control_label_items[0][controls[0]],positions[0][0],positions[0][1]);optionsOverlay(buffer,atlas,optionsData.control_label_items[1][controls[0]^1],positions[1][0],positions[1][1]);optionsOverlay(buffer,atlas,optionsData.control_label_items[2][controls[1]],positions[2][0],positions[2][1]);optionsOverlay(buffer,atlas,optionsData.control_label_items[3][controls[1]^1],positions[3][0],positions[3][1]);const position=[0,2,1,3][selection&3],xy=positions[position];optionsOverlay(buffer,atlas,optionsData.control_cursor_items[cursor],xy[0],xy[1]);}const pixels=optionsCtx.createImageData(640,480),rgba=pixels.data,palette=optionsData.palettes[language];for(let at=0;at<buffer.length;at++){const colour=buffer[at]*3,out=at*4;rgba[out]=Math.floor((palette[colour]*255+31)/63);rgba[out+1]=Math.floor((palette[colour+1]*255+31)/63);rgba[out+2]=Math.floor((palette[colour+2]*255+31)/63);rgba[out+3]=255;}optionsCtx.putImageData(pixels,0,0);}
function options(elapsed){const done=Module._sango_web_options_tick(Math.max(0,Math.round(elapsed*1000)),keys1|touch1,keys2|touch2),key=[...Array(15).keys()].map(i=>Module._sango_web_options_state(i)).concat([...Array(6).keys()].map(i=>Module._sango_web_options_state(16+i))).join(',');if(key!==optionsKey){rebuildOptions();optionsKey=key;}resolution(640,480);drawBlack();ctx.drawImage(optionsCanvas,0,0);if(done){scene=SCENE_MENU;sceneFrame=0;menuStarted=false;menuDisplayed=5;}}
const loadCanvas=document.createElement('canvas');loadCanvas.width=640;loadCanvas.height=480;const loadCtx=loadCanvas.getContext('2d',{alpha:false});let loadKey='';
function rebuildLoad(){const selection=Module._sango_web_load_state(1),base=sourceIndexAtlas(`wasm_load_menu_${selection}_indices.png`,640,480),buffer=new Uint8Array(base),heap=Module.sangoHeapU8(),overlayPointer=Module._sango_web_load_overlay_pointer()>>>0,maskPointer=Module._sango_web_load_overlay_mask_pointer()>>>0,overlay=heap.subarray(overlayPointer,overlayPointer+640*480),mask=heap.subarray(maskPointer,maskPointer+640*480);for(let at=0;at<buffer.length;at++)if(mask[at])buffer[at]=overlay[at];const pixels=loadCtx.createImageData(640,480),rgba=pixels.data,palette=loadMenuData.palette;for(let at=0;at<buffer.length;at++){const colour=buffer[at]*3,out=at*4;rgba[out]=Math.floor((palette[colour]*255+31)/63);rgba[out+1]=Math.floor((palette[colour+1]*255+31)/63);rgba[out+2]=Math.floor((palette[colour+2]*255+31)/63);rgba[out+3]=255;}loadCtx.putImageData(pixels,0,0);}
function loadMenu(elapsed){const done=Module._sango_web_load_tick(Math.max(0,Math.round(elapsed*1000)),keys1|touch1,keys2|touch2),key=[...Array(7).keys()].map(i=>Module._sango_web_load_state(i)).join(',');if(key!==loadKey){rebuildLoad();loadKey=key;}resolution(640,480);drawBlack();ctx.drawImage(loadCanvas,0,0);if(done){const target=Module._sango_web_load_state(6);if(target===0x02f6&&Module._sango_web_strategy_resume_loaded()){scene=SCENE_STRATEGY;sceneFrame=0;strategyKey='';}else{scene=SCENE_MENU;sceneFrame=0;menuStarted=false;menuDisplayed=5;}}}
const lordCanvas=document.createElement('canvas');lordCanvas.width=640;lordCanvas.height=480;const lordCtx=lordCanvas.getContext('2d',{alpha:false});let lordKey='';
function rebuildLord(){const selection=Module._sango_web_lord_state(2),source=sourceIndexAtlas(`wasm_lord_menu_${selection}_indices.png`,640,480),pixels=lordCtx.createImageData(640,480),rgba=pixels.data,palette=lordMenuData.palette;for(let at=0;at<source.length;at++){const colour=source[at]*3,out=at*4;rgba[out]=Math.floor((palette[colour]*255+31)/63);rgba[out+1]=Math.floor((palette[colour+1]*255+31)/63);rgba[out+2]=Math.floor((palette[colour+2]*255+31)/63);rgba[out+3]=255;}lordCtx.putImageData(pixels,0,0);}
function lordMenu(){const done=Module._sango_web_lord_tick(keys1|touch1,keys2|touch2);const key=[...Array(9).keys()].map(i=>Module._sango_web_lord_state(i)).join(',');if(key!==lordKey){rebuildLord();lordKey=key;}resolution(640,480);drawBlack();ctx.drawImage(lordCanvas,0,0);if(done&&Module._sango_web_lord_state(4)===0x5085&&Module._sango_web_strategy_begin(Module._sango_web_lord_state(3),keys1|touch1,keys2|touch2)){scene=SCENE_STRATEGY;sceneFrame=0;}}
const strategyCanvas=document.createElement('canvas');strategyCanvas.width=640;strategyCanvas.height=480;const strategyCtx=strategyCanvas.getContext('2d',{alpha:false});let strategyKey='';
function rebuildStrategy(){const selection=Module._sango_web_strategy_state(1),source=sourceIndexAtlas(`wasm_strategy_menu_${selection}_indices.png`,640,480),buffer=new Uint8Array(source),heap=Module.sangoHeapU8(),overlayPointer=Module._sango_web_strategy_overlay_pointer()>>>0,maskPointer=Module._sango_web_strategy_overlay_mask_pointer()>>>0,overlay=heap.subarray(overlayPointer,overlayPointer+640*480),mask=heap.subarray(maskPointer,maskPointer+640*480);for(let at=0;at<buffer.length;at++)if(mask[at])buffer[at]=overlay[at];const pixels=strategyCtx.createImageData(640,480),rgba=pixels.data,palette=strategyMenuData.palette,phase=Module._sango_web_strategy_state(15),remaining=Module._sango_web_strategy_state(25),recordRemaining=Module._sango_web_strategy_state(35),fadeStep=phase===5?40-remaining:(phase===6?40:(phase===7?remaining:(phase===11?40-recordRemaining:0)));for(let at=0;at<buffer.length;at++){const colour=buffer[at]*3,out=at*4;rgba[out]=selectionDacComponent(palette[colour],0,fadeStep,40);rgba[out+1]=selectionDacComponent(palette[colour+1],0,fadeStep,40);rgba[out+2]=selectionDacComponent(palette[colour+2],0,fadeStep,40);rgba[out+3]=255;}strategyCtx.putImageData(pixels,0,0);}
function strategyMenu(elapsed,presentationTicks){const done=Module._sango_web_strategy_tick(keys1|touch1,keys2|touch2,Math.max(0,Math.round(elapsed*1000)),presentationTicks);persistSave();const key=[...Array(154).keys()].map(i=>Module._sango_web_strategy_state(i)).join(',');if(key!==strategyKey){rebuildStrategy();strategyKey=key;}resolution(640,480);drawBlack();ctx.drawImage(strategyCanvas,0,0);if(done===2){scene=SCENE_MENU;sceneFrame=0;menuStarted=false;menuDisplayed=0;}}
function frame(time){const now1=keys1|touch1,now2=keys2|touch2,elapsed=Math.min(100,time-last);let presentationTicks=0;presentationAcc+=elapsed;while(presentationAcc>=1000/59.922){sceneFrame++;presentationTicks++;presentationAcc-=1000/59.922;}if(scene===SCENE_STARTUP)drawStartup(elapsed,presentationTicks);else if(scene===SCENE_STORY)drawStory(elapsed,presentationTicks);else if(scene===SCENE_TITLE)drawTitle(presentationTicks);else if(scene===SCENE_MENU)drawMenu(presentationTicks);else if(scene===SCENE_SELECTION){selection(elapsed,presentationTicks);drawSelection();}else if(scene===SCENE_BATTLE){battleRawTick(elapsed);drawBattleRaw();}else if(scene===SCENE_BONUS){bonusRawTick(elapsed);drawBattleRaw();}else if(scene===SCENE_POST_BATTLE){postBattleRawTick(elapsed);drawBattleRaw();}else if(scene===SCENE_HIGH_SCORE){highScoreRawTick(elapsed);drawBattleRaw();}else if(scene===SCENE_TERMINAL){resolution(320,200);drawBlack();}else if(scene===SCENE_OPTIONS)options(elapsed);else if(scene===SCENE_LOAD)loadMenu(elapsed);else if(scene===SCENE_LORD)lordMenu();else if(scene===SCENE_STRATEGY)strategyMenu(elapsed,presentationTicks);else{drawBlack();}lastKeys1=now1;lastKeys2=now2;last=time;requestAnimationFrame(frame);}
window.Sango={boot:async()=>{await loadAll();restoreSave();const now=new Date(),seconds=now.getHours()*3600+now.getMinutes()*60+now.getSeconds()+now.getMilliseconds()/1000;bootBiosSeed=Math.floor(seconds*1193182/65536)&255;last=performance.now();requestAnimationFrame(frame);},scene:()=>scene,storyState:field=>Module._sango_web_title_story_state(field),menuDisplayed:()=>menuDisplayed,input:player=>player===0?(keys1|touch1):(keys2|touch2),selection:()=>[p1,p2],battleStart:()=>[battlePrepared,battleFlowBegun],audioPump:pumpBonusAudio,audioState:()=>({queued:bonusAudioRead,started:dosAudioStarted,errors:dosAudioErrors,buffers:dosAudioBuffers.size}),persistSave,restoreSave};
})();
