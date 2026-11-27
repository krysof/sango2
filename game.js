(()=>{'use strict';
/* Keep the full-screen game surface at a fixed scale.  iOS Safari may still
   interpret a rapid second tap (or a two-finger gesture) as page zoom even
   with user-scalable=no and touch-action:none, so cancel the browser gesture
   events themselves.  Controls use Pointer Events and remain unaffected. */
const stopPageGesture=e=>{if(e.cancelable)e.preventDefault()};
const gestureOptions={capture:true,passive:false};
document.addEventListener('dblclick',stopPageGesture,gestureOptions);
for(const type of ['touchstart','touchmove','touchend','touchcancel',
                   'gesturestart','gesturechange','gestureend'])
  document.addEventListener(type,stopPageGesture,gestureOptions);
const canvas=document.getElementById('screen'),ctx=canvas.getContext('2d',{alpha:false});ctx.imageSmoothingEnabled=false;
const names=['guan','zhang_fei','zhao_yun','ma_chao','huang_zhong','xu_huang','xiahou_yuan','xiahou_dun','xu_chu','dian_wei','lu_bu','zhang_liao','gan_ning','taishi_ci','huang_gai','sun_ce'];
const projectiles={0:[144,64],1:[72,64],2:[56,48],3:[64,16],4:[104,56],8:[96,72],10:[48,72],11:[48,72],12:[104,32],15:[64,32]};
const images=new Map();function image(path){if(images.has(path))return images.get(path);const i=new Image;i.src='assets/'+path;images.set(path,i);return i}
function loadAll(){const a=['title_screen.png','roster_top.png','round_result.png','hud_portraits_p1.png','hud_portraits_p2.png'];for(let i=0;i<16;i++)a.push(`arena_${String(i).padStart(2,'0')}.png`,`fighter_${names[i]}.png`,`hud_template_${String(i).padStart(2,'0')}.png`,`select_left_${String(i).padStart(2,'0')}.png`,`select_right_${String(i).padStart(2,'0')}.png`);for(const k of Object.keys(projectiles))a.push(`special_projectile_${k}.png`);return Promise.all(a.map(p=>new Promise(r=>{const i=image(p);i.onload=i.onerror=r})))}
let scene=0,p1=0,p2=1,keys=0,lastKeys=0,touch=0,last=0,acc=0;
const bit={ArrowRight:1,ArrowLeft:2,ArrowDown:4,ArrowUp:8,KeyZ:16,KeyX:32,Enter:64,Space:64,KeyA:16,KeyS:32};
addEventListener('keydown',e=>{if(bit[e.code]){keys|=bit[e.code];e.preventDefault()}});addEventListener('keyup',e=>{if(bit[e.code]){keys&=~bit[e.code];e.preventDefault()}});
document.querySelectorAll('.key').forEach(el=>{const b=+el.dataset.bit;const on=e=>{touch|=b;e.preventDefault()},off=e=>{touch&=~b;e.preventDefault()};el.addEventListener('pointerdown',on);el.addEventListener('pointerup',off);el.addEventListener('pointercancel',off);el.addEventListener('pointerleave',off)});
function pressed(b){return ((keys|touch)&b)&&!(lastKeys&b)}
function selection(){if(pressed(2))p1=(p1+15)&15;if(pressed(1))p1=(p1+1)&15;if(pressed(4))p1=(p1+8)&15;if(pressed(8))p1=(p1+8)&15;if(p2===p1)p2=(p1+1)&15;if(pressed(16)||pressed(32)||pressed(64)){Module._sango_web_start(p1,p2,1);scene=2;acc=0}}
function drawSelection(){ctx.fillStyle='#000';ctx.fillRect(0,0,320,224);ctx.drawImage(image('roster_top.png'),0,0);ctx.drawImage(image(`select_left_${String(p1).padStart(2,'0')}.png`),0,56);ctx.drawImage(image(`select_right_${String(p2).padStart(2,'0')}.png`),80,64)}
function fval(p,n){return Module._sango_web_fighter_value(p,n)}function pval(p,n){return Module._sango_web_projectile_value(p,n)}
function drawFighter(p){const id=fval(p,7),frame=fval(p,5),w=fval(p,2),h=fval(p,3),left=fval(p,0)-Module._sango_web_camera(),top=fval(p,1),sheet=image(`fighter_${names[id]}.png`),dx=left-(208-w)/2,dy=top-(136-h),flip=!fval(p,6);ctx.save();if(flip){ctx.translate(dx+208,0);ctx.scale(-1,1);ctx.drawImage(sheet,frame*208,0,208,136,0,dy,208,136)}else ctx.drawImage(sheet,frame*208,0,208,136,dx,dy,208,136);ctx.restore()}
function drawProjectile(p){if(!pval(p,0))return;const id=fval(p,7),dim=projectiles[id];if(!dim)return;const [cw,ch]=dim,frame=pval(p,5),w=pval(p,3),h=pval(p,4),x=pval(p,1)-Module._sango_web_camera()-(cw-w)/2,y=pval(p,2)-(ch-h)/2,sheet=image(`special_projectile_${id}.png`),flip=!pval(p,6);ctx.save();if(flip){ctx.translate(x+cw,0);ctx.scale(-1,1);ctx.drawImage(sheet,frame*cw,0,cw,ch,0,y,cw,ch)}else ctx.drawImage(sheet,frame*cw,0,cw,ch,x,y,cw,ch);ctx.restore()}
function drawHud(){const h=image(`hud_template_${String(p2).padStart(2,'0')}.png`);ctx.drawImage(h,0,0);ctx.drawImage(image('hud_portraits_p1.png'),p1*40,0,40,40,0,0,40,40);ctx.drawImage(image('hud_portraits_p2.png'),p2*40,0,40,40,280,0,40,40);const hp1=Math.max(0,Math.min(100,fval(0,4))),hp2=Math.max(0,Math.min(100,fval(1,4))),pw1=Math.max(0,Math.min(100,fval(0,8))),pw2=Math.max(0,Math.min(100,fval(1,8)));ctx.fillStyle='#202060';ctx.fillRect(40,8,100,8);ctx.fillRect(180,8,100,8);ctx.fillStyle='#f5d638';ctx.fillRect(140-hp1,8,hp1,8);ctx.fillRect(180,8,hp2,8);ctx.fillStyle='#183868';ctx.fillRect(40,20,100,6);ctx.fillRect(180,20,100,6);ctx.fillStyle='#43c55b';ctx.fillRect(140-pw1,20,pw1,6);ctx.fillRect(180,20,pw2,6)}
function drawBattle(){ctx.fillStyle='#000';ctx.fillRect(0,0,320,224);ctx.drawImage(image(`arena_${String(p2).padStart(2,'0')}.png`),-Module._sango_web_camera(),40);drawFighter(0);drawFighter(1);drawProjectile(0);drawProjectile(1);drawHud()}
function frame(t){const now=keys|touch;if(scene===0){ctx.drawImage(image('title_screen.png'),0,0);if(pressed(16)||pressed(32)||pressed(64))scene=1}else if(scene===1){selection();drawSelection()}else{acc+=Math.min(100,t-last);const step=1000/26.482;while(acc>=step){Module._sango_web_tick(now,0);acc-=step}drawBattle()}lastKeys=now;last=t;requestAnimationFrame(frame)}
window.Sango={boot:async()=>{await loadAll();last=performance.now();requestAnimationFrame(frame)}};
})();
