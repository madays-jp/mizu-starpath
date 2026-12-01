"use strict";
(() => {
 const routes=[
  {name:"🌷 花の小道",zone:"花の小道｜1つ配達",art:"map-terrain-1.webp",rows:["...#.","S#A..","...#a",".....","#...."],par:8},
  {name:"🌉 川の橋",zone:"川の橋｜2つ配達",art:"map-terrain-2.webp",rows:["A..#b",".#...","S.#B.","...#.","a...#"],par:20},
  {name:"⛰ 丘の集落",zone:"丘の集落｜2つ配達",art:"map-terrain-3.webp",rows:["b..#a",".#...","B#A#.","...#S","#...."],par:19}
 ];
 const saveKey="truckDeliveryBestV1", combos={A:"きいろ",B:"ピンク",a:"きいろ",b:"ピンク"};
 let progress={};try{progress=JSON.parse(localStorage.getItem(saveKey))||{};}catch{}
 let selected=0,current=null,returnStage=1,spots=[],truck=null,badge=null,lastFocus=null;
 const coords=i=>[11+19.5*(i%5),10+20*Math.floor(i/5)];
 const near=(a,b)=>Math.abs(a%5-b%5)+Math.abs(Math.floor(a/5)-Math.floor(b/5))===1;
 function renderRoutes(){
  $("deliveryRoutes").innerHTML=routes.map((r,i)=>`<button type="button" class="delivery-route" data-route="${i}" aria-pressed="${i===selected}">${r.name}${progress[i]!=null?" ✓":""}</button>`).join("");
 }
 function renderBoard(reset=false){
  const map=routes[selected],board=$("deliveryBoard"), cells=map.rows.join("");
  if(reset){
   board.style.setProperty("--delivery-art",`url("${map.art}")`);
   const paths=[];
   for(let a=0;a<25;a++)if(cells[a]!=="#")for(let b=a+1;b<25;b++)if(cells[b]!=="#"&&near(a,b)){
    const [x,y]=coords(a),[xx,yy]=coords(b);paths.push(`M${x} ${y} L${xx} ${yy}`);
   }
   const path=paths.join(" ");
   board.innerHTML=`<svg class="delivery-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" stroke="#37544785" stroke-width="22"/><path d="${path}" stroke="#f4d6a4" stroke-width="16"/><path d="${path}" stroke="#fff5df" stroke-width="1.7" stroke-dasharray="3 7"/></svg>`+
    [...cells].map((c,i)=>{if(c==="#")return "";const [x,y]=coords(i);return `<button type="button" class="delivery-spot" data-spot="${i}" style="left:${x}%;top:${y}%"></button>`;}).join("")+
    '<img class="delivery-truck" alt="" src="map-mizu-papa-passenger.webp"><span class="delivery-load" hidden aria-hidden="true">📦</span>';
   spots=[...board.querySelectorAll("button")];truck=board.querySelector("img");badge=board.querySelector(".delivery-load");
  }
  const [x,y]=coords(current.pos);
  truck.style.left=x+"%";truck.style.top=y+"%";truck.style.setProperty("--face",current.face);
  badge.hidden=!current.pack;badge.classList.toggle("pink",current.pack==="B");badge.style.left=x+"%";badge.style.top=y+"%";
  for(const b of spots){
   const i=Number(b.dataset.spot), c=cells[i], active=!current.done&&near(i,current.pos);
   b.disabled=!active;b.classList.toggle("can",active);
   const pending=!current.delivered.has(c.toUpperCase());
   const box=/^[AB]$/.test(c)&&pending&&current.pack!==c, house=/^[ab]$/.test(c);
   const tone=c.toLowerCase()==="b"?" b":"";
   b.innerHTML=box?`<span class="delivery-token${tone}">📦<span class="tag">${combos[c]}</span></span>`:house?`<span class="delivery-token home${tone}">${pending?"🏠":"✓"}<span class="tag">${combos[c]}</span></span>`:'<span class="delivery-dot"></span>';
   b.setAttribute("aria-label",box?combos[c]+"の荷物":house?combos[c]+"のお届け先":i===current.pos?"トラックのいるマス":`道 ${Math.floor(i/5)+1}行 ${i%5+1}列`);
  }
  $("deliveryCount").textContent=`配達 ${current.delivered.size} / ${current.goal}`;
  $("deliveryMoves").textContent=`${current.moves}手／目標 ${map.par}手`;
  $("deliveryNext").hidden=!current.done||selected===routes.length-1;
 }
 function startRoute(i){
  selected=i;const r=routes[i],cells=r.rows.join("");
  current={pos:cells.indexOf("S"),pack:null,delivered:new Set(),moves:0,face:-1,done:false,goal:(cells.match(/[AB]/g)||[]).length};
  $("deliveryZone").textContent=r.zone;
  $("deliveryStatus").textContent="光っている道をタップ。荷物を拾って同じ色のおうちへ！";
  renderRoutes();renderBoard(true);
 }
 function drive(i){
  if(!current||current.done||!near(i,current.pos))return;
  const c=routes[selected].rows.join("")[i];
  if(!c||c==="#")return;
  if(i%5!==current.pos%5)current.face=i%5>current.pos%5?-1:1;
  current.pos=i;current.moves++;
  let message=current.pack?`${combos[current.pack]}のおうちに向かおう。`:"荷物を拾おう！";
  let cue="move";
  if(/^[AB]$/.test(c)&&!current.delivered.has(c)){
   if(!current.pack){current.pack=c;message=`${combos[c]}の荷物を積んだよ！`;cue="pickup";}
   else if(current.pack!==c)message="荷物は1つずつ。先に積んだ荷物を届けよう！";
  }
  if(/^[ab]$/.test(c)&&current.pack===c.toUpperCase()){
   current.delivered.add(current.pack);current.pack=null;cue="deliver";
   message="お届け完了！ 次の荷物を取りに行こう。";
   if(current.delivered.size===current.goal){
    current.done=true;const best=Math.min(progress[selected]??Infinity,current.moves);
    progress[selected]=best;try{localStorage.setItem(saveKey,JSON.stringify(progress));}catch{}
    const firstToday=save.lastMini!==todayStr();
    if(firstToday){save.lastMini=todayStr();save.coins+=10;persist();renderEco();}
    const medal=current.moves<=routes[selected].par?" 🏅 目標達成！":"";
    message=`全てお届け！${medal}${firstToday?" 今日の初クリア 🪙 +10":""}`;renderRoutes();
   }
  }
  $("deliveryStatus").textContent=message;playUiCue(cue);renderBoard();
  if(lastFocus==="keyboard"){const next=spots.find(x=>!x.disabled);(next||$("deliveryReset")).focus();}
 }
 $("mapMiniBtn").addEventListener("click",()=>{
  returnStage=focusedMapStage;
  showScreen("delivery");
  if(!current)startRoute(0);else{renderRoutes();renderBoard();}
 });
 function leaveDelivery(){
  if(screenMode!=="delivery")return;
  showScreen("map",returnStage);
  $("mapMiniBtn").focus({preventScroll:true});
 }
 $("deliveryBack").addEventListener("click",leaveDelivery);
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&screenMode==="delivery"){e.preventDefault();leaveDelivery();}});
 $("deliveryRoutes").addEventListener("click",e=>{const b=e.target.closest(".delivery-route");if(b){const i=Number(b.dataset.route);if(i!==selected)startRoute(i);$("deliveryRoutes").children[i].focus();}});
 $("deliveryBoard").addEventListener("click",e=>{const b=e.target.closest(".delivery-spot");if(!b||b.disabled)return;lastFocus=e.detail===0?"keyboard":"pointer";drive(Number(b.dataset.spot));});
 $("deliveryReset").addEventListener("click",()=>startRoute(selected));
 $("deliveryNext").addEventListener("click",()=>startRoute(selected+1));
})();
