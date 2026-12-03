export const KEY='mizu-omikuji-dot-v1';
const raw=[
 ['daikichi','大吉',12,2,'#b83d36','ミズー','やった！ きょうの福を、みんなにもおすそわけ。','星のキーホルダー'],
 ['chukichi','中吉',16,3,'#a35427','ママ','いい日になりそう。あったかいお茶で、ひとやすみ。','温かいお茶'],
 ['shokichi','小吉',16,3,'#916624','ミーナ','ちょっといいことって、気づくとうれしいんだよな。','ポケットのあめ'],
 ['kichi','吉',18,4,'#426f46','パパ','いつも通りが、案外いちばんいいんだよ。','青いタオル'],
 ['hankichi','半吉',10,3,'#216e69','ミズー','半分あつまった！ あとはじぶんで見つけよう。','予備の電池'],
 ['suekichi','末吉',12,3,'#55599e','ママ','ゆっくりでいいよ。夕方にいいことがあるかも。','帰り道の夕日'],
 ['sueshokichi','末小吉',6,2,'#775084','ミーナ','小さな吉、見つけた！ それもビンゴには大事だ。','なくした靴下の片方'],
 ['kyo','凶',7,3,'#405e84','パパ','凶だって、マスが埋まったらこっちの勝ち！','傘（念のため）'],
 ['daikyo','大凶',3,2,'#354468','ミズー','レアなのが出た！ ぼく、ビンゴに近づいたよ。','あったかい布団']
];
export const FORTUNES=Object.freeze(raw.map(([id,name,weight,count,color,who,comment,lucky])=>Object.freeze({id,name,weight,count,color,who,comment,lucky})));
export const BY_ID=Object.freeze(Object.fromEntries(FORTUNES.map(f=>[f.id,f])));
export const LINES=Object.freeze([...Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r*5+c)),...Array.from({length:5},(_,c)=>Array.from({length:5},(_,r)=>r*5+c)),[0,6,12,18,24],[4,8,12,16,20]].map(Object.freeze));
export function jstDay(ms=Date.now()){return new Date(ms+324e5).toISOString().slice(0,10)}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(x){return ()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^x>>>15,1|x);t=(t+Math.imul(t^t>>>7,61|t))^t;return ((t^t>>>14)>>>0)/4294967296}}
function pick(roll){for(const f of FORTUNES){roll-=f.weight;if(roll<0)return f.id}return FORTUNES.at(-1).id}
export function fortuneId(day){return pick(rng(hash('today-'+day))()*100)}
export function monthlyCard(month){const r=rng(hash('card-'+month)),a=FORTUNES.flatMap(f=>Array(f.count).fill(f.id));for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function completed(filled){return LINES.flatMap((l,i)=>l.every(c=>!!filled[c])?[i]:[])}
export function nearCells(filled){return new Set(LINES.flatMap(l=>{const a=l.filter(c=>!filled[c]);return a.length===1?a:[]}))}
export function fresh(month){return {v:1,month,card:monthlyCard(month),filled:{},today:null}}
export function normalize(stored,day){
 const month=day.slice(0,7);
 if(stored==null)return fresh(month);
 if(stored.v!==1||typeof stored.month!=='string'||!/^\d{4}-\d{2}$/.test(stored.month)||!Array.isArray(stored.card)||stored.card.length!==25||stored.card.some(v=>!Object.hasOwn(BY_ID,v))||!stored.filled||Array.isArray(stored.filled))throw Error('bad save');
 if(Object.entries(stored.filled).some(([i,d])=>!/^(?:[0-9]|1[0-9]|2[0-4])$/.test(i)||typeof d!=='string'||!d.startsWith(stored.month+'-')))throw Error('bad stamps');
 if(stored.today&&(!Object.hasOwn(BY_ID,stored.today.id)||typeof stored.today.day!=='string'||!stored.today.day.startsWith(stored.month+'-')||
   !(stored.today.cell===null||(Number.isInteger(stored.today.cell)&&stored.filled[stored.today.cell]===stored.today.day&&stored.card[stored.today.cell]===stored.today.id))||!Number.isInteger(stored.today.added)))throw Error('bad result');
 // A clock rollback never clears a newer card or issues another draw.
 return stored.month<month?fresh(month):stored;
}
export function chooseCell(card,filled,id,day){
 const open=card.flatMap((v,i)=>v===id&&!filled[i]?[i]:[]);
 if(!open.length)return null;
 const score=i=>LINES.reduce((sum,line)=>sum+(line.includes(i)?line.filter(x=>!!filled[x]).length**2:0),0);
 const best=Math.max(...open.map(score)), ties=open.filter(x=>score(x)===best);
 return ties[Math.floor(rng(hash('stamp-'+day+'-'+id))()*ties.length)];
}
export function advance(state,day,id=fortuneId(day)){
 if(state.month>day.slice(0,7)||state.today?.day>day)return {state,kind:'clock'};
 if(state.today?.day===day)return {state,kind:'old',result:state.today};
 return stamp(state,day,id);
}
// A practice session works on a caller-owned in-memory copy, with no storage side effects.
export function practiceAdvance(state,day,roll=Math.random()){
 const month=day.slice(0,7),base=state?.month===month?state:fresh(month);
 if(!Number.isFinite(roll)||roll<0||roll>=1)throw Error('bad practice roll');
 return stamp(base,day,pick(roll*100));
}
function stamp(state,day,id){
 if(!Object.hasOwn(BY_ID,id))throw Error('unknown fortune');
 const cell=chooseCell(state.card,state.filled,id,day), before=completed(state.filled).length,filled={...state.filled};
 if(cell!==null)filled[cell]=day;
 const result={day,id,cell,added:completed(filled).length-before,full:Object.keys(filled).length===25};
 return {kind:'new',state:{...state,filled,today:result},result};
}
export function transact(storage,day){
 const state=normalize(JSON.parse(storage.getItem(KEY)??'null'),day),step=advance(state,day);
 if(step.kind==='new')storage.setItem(KEY,JSON.stringify(step.state));
 return step;
}
