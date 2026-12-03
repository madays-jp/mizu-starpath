import {KEY,BY_ID,LINES,normalize,jstDay,completed,nearCells,transact,practiceAdvance,fresh} from './engine.mjs?v=3';
const $=id=>document.getElementById(id);
const screens={title:$('title-screen'),draw:$('draw-screen'),result:$('result-screen'),card:$('card-screen')};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const SOUND_KEY=KEY+'-muted';
let practice=false,practiceState=null,practiceCount=0;
let view='title',snapshot=null,lastResult=null,busy=false,animationToken=0,drawTimer=null,viewDate='',shareObject='',prepared=null,audioContext=null,muted=false;
try{muted=localStorage.getItem(SOUND_KEY)==='1'}catch{}
function updateSound(){const text=muted?'♪ オフ':'♪ オン';$('sound').textContent=text;$('sound').setAttribute('aria-label',muted?'効果音をオン':'効果音をオフ');$('sound').setAttribute('aria-pressed',String(muted))}
function audio(){
 if(muted)return;
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioContext??=new AC();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});}catch{}
}
function note(freq,when=.0,duration=.15,type='sine',vol=.09){
 const c=audioContext;if(!c||muted||c.state==='closed')return;
 const osc=c.createOscillator(),g=c.createGain(),t=c.currentTime+when;
 osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(Math.max(50,freq*.7),t+duration);
 g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.025);g.gain.exponentialRampToValueAtTime(.001,t+duration);
 osc.connect(g).connect(c.destination);osc.start(t);osc.stop(t+duration+.015);
}
function warning(text=''){$('notice').hidden=!text;$('notice').textContent=text}
function fromStorage(day=jstDay()){
 try{return normalize(JSON.parse(localStorage.getItem(KEY)??'null'),day)}catch{return null}
}
function prettyDay(day){const [,m,d]=day.split('-');return Number(m)+'月'+Number(d)+'日'}
function prettyMonth(month){const [y,m]=month.split('-');return y+'年 '+Number(m)+'月'}
function show(next,focus=true){
 view=next;document.body.dataset.screen=next;document.body.dataset.mode=practice?'practice':'daily';
 const theme=document.querySelector('meta[name="theme-color"]');if(theme)theme.content=next==='title'?'#182746':'#fff4d9';
 for(const [k,e] of Object.entries(screens))e.hidden=k!==next;
 $('home').hidden=next==='title';$('brand').hidden=next!=='title';
 if(next==='title')renderTitle();
 if(next==='card')renderCard();
 const heading=screens[next].querySelector('h1,h2');
 if(focus&&heading){window.scrollTo({top:0,behavior:'instant'});heading.focus({preventScroll:true})}
}
function renderTitle(){
 const day=jstDay();viewDate=day;snapshot=fromStorage(day);
 const hasToday=snapshot?.today?.day===day;
 $('title-date').textContent=prettyDay(day)+' の 福あつめ';
 $('draw').textContent=hasToday?'きょうの 運勢を見る':'きょうの おみくじを引く';
 $('title-note').textContent=hasToday?'きょうは引いたよ。カードを見てみよう。':'1日1回。おやすみの日があっても大丈夫。';
}
const MINA_NORMAL='art/mina-card.png',MINA_HAPPY='art/mina-card-happy.png';
for(const s of [MINA_NORMAL,MINA_HAPPY]){const i=new Image();i.src=s}
function setCardMina(happy){
 const img=document.querySelector('.card-mina');if(!img)return;
 const src=happy?MINA_HAPPY:MINA_NORMAL;
 if(img.getAttribute('src')!==src)img.src=src;
 img.classList.toggle('happy',happy);
}
function renderCard(){
 const day=jstDay();viewDate=day;
 snapshot=practice?(practiceState?.month===day.slice(0,7)?practiceState:fresh(day.slice(0,7))):fromStorage(day);
 $('share-card').hidden=practice;$('practice-reset').hidden=!practice;
 $('card-fine').textContent=practice?'おためし専用。今日の記録には入りません。':'ひいた記録は、このブラウザに保存されます。';
 const grid=$('grid'),count=$('card-count');grid.replaceChildren();count.replaceChildren();
 if(!snapshot){$('card-date').textContent=prettyMonth(day.slice(0,7));$('card-tip').textContent='保存したカードを読めなかったよ。';$('share-card').disabled=true;setCardMina(false);return}
 $('share-card').disabled=false;
 const {month,card,filled,today}=snapshot,bingo=completed(filled),near=nearCells(filled),reaches=LINES.filter(l=>l.filter(i=>!filled[i]).length===1).length;
 setCardMina(bingo.length>0);
 $('card-date').textContent=practice?'おためしカード｜'+practiceCount+'回 引いたよ':prettyMonth(month);
 for(const t of [Object.keys(filled).length+' / 25マス',bingo.length+' ビンゴ',reaches+' リーチ']){const b=document.createElement('b');b.textContent=t;count.appendChild(b)}
 const winners=new Set(bingo.flatMap(i=>LINES[i]));
 card.forEach((id,i)=>{
  const f=BY_ID[id],isFilled=!!filled[i],cell=document.createElement('div');
  cell.className='cell';cell.setAttribute('role','listitem');
  cell.setAttribute('aria-label',(1+Math.floor(i/5))+'行 '+(1+i%5)+'列 '+f.name+(isFilled?' 押印ずみ':near.has(i)?' リーチ':' まだ'));
  cell.style.setProperty('--cell',f.color);cell.dataset.filled=String(isFilled);
  if(winners.has(i))cell.dataset.finish='true';
  if(today?.cell===i&&today.day===day)cell.dataset.new='true';
  const label=document.createElement('span');label.textContent=f.name;cell.appendChild(label);
  if(isFilled||near.has(i)){const marker=document.createElement('span');marker.setAttribute('aria-hidden','true');marker.className=isFilled?'mark':'near';marker.textContent=isFilled?'✓':'リーチ';cell.appendChild(marker)}
  grid.appendChild(cell);
 });
 $('card-tip').textContent=near.size?'点線はリーチ！ あと1マスでビンゴ。':'おみくじと同じマスがひとつ埋まるよ。';
 $('card-draw').textContent=practice?'もう一回 引く':today?.day===day?'きょうの 運勢を見る':'きょうの おみくじを引く';
}
function showResult(result,celebrate){
 lastResult=result;const f=BY_ID[result.id];
 $('result-date').textContent=practice?'おためし｜'+practiceCount+'回目':prettyDay(result.day)+' の 運勢';
 $('result-again').textContent=practice?'もう一回 引く':'おためしで 何回でも引く';
 $('result-again').className=practice?'primary large trial-button':'secondary large paper-button trial-button';
 $('result-card').textContent=practice?'おためしカードを見る':'ビンゴカードを見る';
 $('result-card').className=practice?'secondary large paper-button':'primary large';
 $('fortune-name').textContent=f.name;$('fortune-name').style.color=f.color;
 $('stamp-result').textContent=result.cell===null?f.name+' のマスは コンプリート！':f.name+' のマスに スタンプ！';
 $('speaker').textContent=f.who+' より';$('family-message').textContent=f.comment;
 $('lucky').textContent='✦ ラッキーアイテム：'+f.lucky;
 const t=$('triumph');
 t.hidden=!result.full&&!result.added;
 t.dataset.full=String(result.full);
 t.textContent=result.full?'✦ 25マス ぜんぶクリア！ ✦':result.added>1?'✦ '+result.added+'ライン ビンゴ！ ✦':'✦ ビンゴ！ ✦';
 if(celebrate){
  if(result.added||result.full){(result.full?[523,659,784,1047,1319,1568,2093]:[523,659,784,1047]).forEach((p,i)=>note(p,i*.084,.26,'triangle',.08));}
  else{note(740,0,.16,'triangle',.06);note(990,.08,.19,'triangle',.055);}
 }
 show('result');
}
function settleAnimation(){
 animationToken++;clearTimeout(drawTimer);drawTimer=null;
 $('shake-scene').classList.remove('wiggle');busy=false;
 $('draw').disabled=false;$('card-draw').disabled=false;
}
function finish(){
 if(view!=='draw'||!lastResult)return;
 const r=lastResult;settleAnimation();showResult(r,true);
}
async function drawOrReview(wantsPractice=false){
 if(busy)return;
 const token=++animationToken;
 busy=true;warning();audio();$('draw').disabled=true;$('card-draw').disabled=true;
 try{
  const fn=()=>transact(localStorage,jstDay());
  const day=jstDay();
  const step=wantsPractice?practiceAdvance(practiceState,day):
     navigator.locks?.request?await navigator.locks.request(KEY+':draw',fn):fn();
  if(token!==animationToken)return;
  practice=wantsPractice;
  if(practice){practiceState=step.state;practiceCount++;}
  $('draw-label').textContent=practice?'おためし｜'+practiceCount+'回目':'きょうの おみくじ';
  if(step.kind==='clock'){settleAnimation();warning('時計がもどっているよ。日付をたしかめてね。');return}
  snapshot=step.state;lastResult=step.result;
  if(step.kind==='old'){settleAnimation();showResult(step.result,false);return}
  $('shake-scene').classList.add('wiggle');
  show('draw');
  if(!reduce.matches){[320,370,320,400].forEach((x,i)=>note(x,i*.18,.09,'triangle',.06));}
  drawTimer=setTimeout(()=>{if(token===animationToken)finish()},reduce.matches?480:1370);
 }catch{
  settleAnimation();
  warning('結果を保存できなかったよ。ブラウザの保存を確認して、もういちど。');
 }
}
function goHome(){settleAnimation();practice=false;warning();show('title')}
$('home').addEventListener('click',goHome);$('result-home').addEventListener('click',goHome);
$('draw').addEventListener('click',()=>drawOrReview(false));
$('card-draw').addEventListener('click',()=>drawOrReview(practice));
for(const id of ['practice-start','result-again'])$(id).addEventListener('click',()=>drawOrReview(true));
$('open-card').addEventListener('click',()=>{practice=false;warning();show('card')});
$('result-card').addEventListener('click',()=>{warning();show('card')});
$('practice-reset').addEventListener('click',()=>{if(practice&&!busy){practiceState=fresh(jstDay().slice(0,7));practiceCount=0;renderCard();}});
$('skip').addEventListener('click',finish);
$('sound').addEventListener('click',()=>{muted=!muted;try{localStorage.setItem(SOUND_KEY,muted?'1':'0')}catch{}updateSound();if(!muted){audio();note(650,0,.15,'triangle',.04)}});
function refresh(force=false){if(document.hidden||busy||(!force&&viewDate===jstDay()))return;if(view==='title')renderTitle();if(view==='card')renderCard()}
document.addEventListener('visibilitychange',()=>refresh(true));
window.addEventListener('focus',()=>refresh(true));window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)refresh(true)});
setInterval(refresh,15000);
const full=$('fullscreen');
function syncFullscreen(){
 const entered=!!document.fullscreenElement;
 full.hidden=!(document.fullscreenEnabled&&document.documentElement.requestFullscreen);
 full.setAttribute('aria-pressed',String(entered));
 full.setAttribute('aria-label',entered?'全画面をもどす':'全画面にする');
 full.textContent=entered?'⛶ もどす':'⛶ 全画面';
}
document.addEventListener('fullscreenchange',syncFullscreen);
full.addEventListener('click',async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();warning();}
 catch{warning('このブラウザでは全画面に切り替えられないよ。');}
 syncFullscreen();
});
syncFullscreen();
updateSound();show('title',false);

function makeGraphic(state,day){
 const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1100;
 const c=canvas.getContext('2d'),wins=new Set(completed(state.filled).flatMap(i=>LINES[i]));
 const grad=c.createLinearGradient(0,0,0,1100);
 grad.addColorStop(0,'#273958');grad.addColorStop(.54,'#414564');grad.addColorStop(1,'#283c56');
 c.fillStyle=grad;c.fillRect(0,0,900,1100);
 const box=(x,y,w,h,r,fill,stroke)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke()}};
 const txt=(t,x,y,size,color,weight=900)=>{c.fillStyle=color;c.font=weight+' '+size+'px "Noto Sans CJK JP","Arial",sans-serif';c.textBaseline='middle';c.textAlign='center';c.fillText(t,x,y)};
 box(28,26,844,1048,39,'#fff7df','#efbb79');
 txt('✦ ミズー一家 ✦',450,79,27,'#905065');txt('おみくじビンゴ',450,139,60,'#2b3c57');
 txt(prettyMonth(state.month)+' の福あつめ',450,200,32,'#586279');
 state.card.forEach((id,i)=>{
  const x=81+(i%5)*149,y=246+Math.floor(i/5)*126,done=!!state.filled[i];
  box(x,y,140,117,14,wins.has(i)?'#f2cf76':done?'#ffe6a8':'#fffbee',done?'#ca9e5e':'#d9c4a0');
  txt(BY_ID[id].name,x+70,y+(done?43:57),32,BY_ID[id].color);
  if(done)txt('✓',x+70,y+85,34,'#aa384b');
 });
 box(104,895,692,72,18,'#eee0bc','#ddbe8b');
 const result=state.today?.day===day?state.today:null;
 txt(result?'きょうの運勢：'+BY_ID[result.id].name:'きょうは まだ引いていないよ',450,933,32,'#5e3b56');
 txt(Object.keys(state.filled).length+' / 25マス　　'+completed(state.filled).length+' ビンゴ',450,1011,28,'#344a62');
 return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('image')),'image/png'));
}
$('share-card').addEventListener('click',async()=>{
 if(busy||practice)return;const e=$('share-card');e.disabled=true;warning();
 try{
  const day=jstDay(),current=fromStorage(day);if(!current)throw Error('save');
  const png=await makeGraphic(current,day);if(view!=='card')return;
  if(shareObject)URL.revokeObjectURL(shareObject);
  shareObject=URL.createObjectURL(png);prepared=new File([png],'mizu-bingo-'+current.month+'.png',{type:'image/png'});
  $('share-image').src=shareObject;$('save-image').href=shareObject;$('save-image').download=prepared.name;
  $('native-share').hidden=!(navigator.canShare?.({files:[prepared]}));
  $('share-dialog').showModal();
 }catch{warning('画像をつくれなかったよ。もういちど ためしてね。')}finally{e.disabled=false}
});
$('native-share').addEventListener('click',async()=>{if(!prepared)return;try{await navigator.share({files:[prepared]})}catch(e){if(e.name!=='AbortError')warning('共有できなかったよ。「画像を保存」から使えるよ。')}});
$('close-share').addEventListener('click',()=>$('share-dialog').close());
