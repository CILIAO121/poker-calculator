// ============================================================
// Constants
// ============================================================
const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
const SUITS = ['♠','♥','♦','♣'];
const SUIT_COLORS = ['black','red','red','black'];

const STAGE_NAMES = ['翻牌前', 'Flop', 'Turn', 'River'];
const POSITIONS   = ['UTG','UTG+1','MP','HJ','CO','BTN','SB','BB'];
// Positions used for each total player count (clockwise table order)
const POSITION_SETS = {
    2: ['BTN','BB'],
    3: ['BTN','SB','BB'],
    4: ['CO','BTN','SB','BB'],
    5: ['HJ','CO','BTN','SB','BB'],
    6: ['UTG','HJ','CO','BTN','SB','BB'],
    7: ['UTG','MP','HJ','CO','BTN','SB','BB'],
    8: ['UTG','UTG+1','MP','HJ','CO','BTN','SB','BB'],
};
const ACTION_OPTS = [
    { value:'fold',  label:'棄牌' },
    { value:'check', label:'過牌' },
    { value:'call',  label:'跟注' },
    { value:'raise', label:'加注' },
];

// Position → standard open range (affects range when xBB is in normal open territory)
const POSITION_OPEN_RANGE = {
    UTG:'strong', 'UTG+1':'strong', MP:'medium',
    HJ:'medium', CO:'medium', BTN:'wide', SB:'medium', BB:'wide', unknown:'medium'
};

// Pre-compute C(7,5)=21 index combos
const IDX_COMBOS_7_5 = (function(){
    const r=[];
    for(let a=0;a<3;a++) for(let b=a+1;b<4;b++) for(let c=b+1;c<5;c++)
    for(let d=c+1;d<6;d++) for(let e=d+1;e<7;e++) r.push([a,b,c,d,e]);
    return r;
})();

// ============================================================
// Card Utilities
// ============================================================
const cardRank = c => c >> 2;
const cardSuit = c => c & 3;
function fullDeck(){ const d=[]; for(let i=0;i<52;i++) d.push(i); return d; }

// 金額淨化：非數字、負數、Infinity 一律視為 0（所有使用者輸入的籌碼數都要先過這關）
function sanitizeAmount(v){
    const n=parseFloat(v);
    return Number.isFinite(n)&&n>0?n:0;
}
// 有效大盲注：底池計算與加注下限驗證共用同一個基準
function effectiveBB(){
    return sanitizeAmount(bigBlind)||20;
}

// ============================================================
// Hand Evaluation
// ============================================================
function evaluateHand5(cards){
    const r=cards.map(cardRank).sort((a,b)=>b-a);
    const s=cards.map(cardSuit);
    const isFlush=s.every(x=>x===s[0]);
    let isStraight=false, straightHigh=r[0];
    if(new Set(r).size===5){
        if(r[0]-r[4]===4){ isStraight=true; }
        else if(r[0]===12&&r[1]===3&&r[2]===2&&r[3]===1&&r[4]===0){ isStraight=true; straightHigh=3; }
    }
    const freq=new Array(13).fill(0);
    r.forEach(rank=>freq[rank]++);
    const groups=[];
    for(let rank=12;rank>=0;rank--) if(freq[rank]>0) groups.push([freq[rank],rank]);
    groups.sort((a,b)=>b[0]-a[0]||b[1]-a[1]);
    const sr=groups.map(g=>g[1]), ct=groups.map(g=>g[0]);
    if(isFlush&&isStraight)     return [8,straightHigh];
    if(ct[0]===4)               return [7,...sr];
    if(ct[0]===3&&ct[1]===2)    return [6,...sr];
    if(isFlush)                 return [5,...r];
    if(isStraight)              return [4,straightHigh];
    if(ct[0]===3)               return [3,...sr];
    if(ct[0]===2&&ct[1]===2)    return [2,...sr];
    if(ct[0]===2)               return [1,...sr];
    return                             [0,...r];
}
function compareScores(a,b){
    for(let i=0;i<Math.max(a.length,b.length);i++){
        const ai=i<a.length?a[i]:-1, bi=i<b.length?b[i]:-1;
        if(ai!==bi) return ai>bi?1:-1;
    }
    return 0;
}
function bestScore(allCards){
    const combos=allCards.length===7?IDX_COMBOS_7_5:(function(){
        const r=[],n=allCards.length;
        for(let a=0;a<n-4;a++) for(let b=a+1;b<n-3;b++) for(let c=b+1;c<n-2;c++)
        for(let d=c+1;d<n-1;d++) for(let e=d+1;e<n;e++) r.push([a,b,c,d,e]);
        return r;
    })();
    let best=null;
    for(const idx of combos){
        const score=evaluateHand5(idx.map(i=>allCards[i]));
        if(best===null||compareScores(score,best)>0) best=score;
    }
    return best;
}

// ============================================================
// Hand Range Definitions
// ============================================================
const RANGE_SPECS = {
    premium:[[12,12,'p'],[11,11,'p'],[10,10,'p'],[9,9,'p'],[8,8,'p'],[12,11,'b'],[12,10,'s']],
    strong: [[12,12,'p'],[11,11,'p'],[10,10,'p'],[9,9,'p'],[8,8,'p'],[7,7,'p'],[6,6,'p'],
             [12,11,'b'],[12,10,'b'],[12,9,'s'],[11,10,'b'],[11,9,'s'],[10,9,'s']],
    medium: [[12,12,'p'],[11,11,'p'],[10,10,'p'],[9,9,'p'],[8,8,'p'],[7,7,'p'],[6,6,'p'],[5,5,'p'],
             [12,11,'b'],[12,10,'b'],[12,9,'b'],[12,8,'s'],[11,10,'b'],[11,9,'b'],[11,8,'s'],[10,9,'b'],[9,8,'s'],[8,7,'s']],
    wide:   [[12,12,'p'],[11,11,'p'],[10,10,'p'],[9,9,'p'],[8,8,'p'],[7,7,'p'],[6,6,'p'],[5,5,'p'],[4,4,'p'],[3,3,'p'],
             [12,11,'b'],[12,10,'b'],[12,9,'b'],[12,8,'b'],[12,7,'s'],[12,6,'s'],[12,5,'s'],
             [11,10,'b'],[11,9,'b'],[11,8,'b'],[11,7,'s'],[10,9,'b'],[10,8,'s'],
             [9,8,'b'],[9,7,'s'],[8,7,'b'],[7,6,'s'],[6,5,'s'],[5,4,'s']]
};
function buildRangeCombos(specs){
    const c=[];
    for(const [r1,r2,type] of specs){
        if(type==='p'){ for(let s1=0;s1<4;s1++) for(let s2=s1+1;s2<4;s2++) c.push([r1*4+s1,r2*4+s2]); }
        if(type==='s'||type==='b'){ for(let s=0;s<4;s++) c.push([r1*4+s,r2*4+s]); }
        if(type==='o'||type==='b'){ for(let s1=0;s1<4;s1++) for(let s2=0;s2<4;s2++) if(s1!==s2) c.push([r1*4+s1,r2*4+s2]); }
    }
    return c;
}
const RANGE_COMBOS={};
for(const k of Object.keys(RANGE_SPECS)) RANGE_COMBOS[k]=buildRangeCombos(RANGE_SPECS[k]);

const RANGE_LABEL={ random:'隨機（任意）', wide:'廣泛（~30%）', medium:'中等（~15%）', strong:'強牌（~7%）', premium:'超強（~4%）' };
const RANGE_HANDS={ random:'任意兩張牌', wide:'AA-33 · AK-A7 · KQ-KT · QJ · JT · 98...', medium:'AA-55 · AK-ATs · AJ-AT · KQ-KJs · QJs · JTs · T9s', strong:'AA-99 · AKs/o · AQs/o · AJs · KQs/o · KJs · QJs', premium:'AA · KK · QQ · JJ · TT · AKs · AKo · AQs' };
const RANGE_COLOR={ random:'#888', wide:'#7ab8f5', medium:'#82d982', strong:'#f0c060', premium:'#ff8a65' };

function getOpponentRange(position, preflopBet, bb){
    const xBB=parseFloat(preflopBet)/parseFloat(bb);
    if(!xBB||xBB<=0||isNaN(xBB)) return 'random';
    if(xBB>15) return 'premium';
    if(xBB>8)  return 'strong';
    if(xBB>2)  return POSITION_OPEN_RANGE[position]||'medium';
    if(xBB>=1) return 'wide';
    return 'random';
}

// ============================================================
// Equity Calculation
// ============================================================
function pickRandom(arr,n){
    const a=arr.slice();
    for(let i=0;i<n;i++){ const j=i+Math.floor(Math.random()*(a.length-i)); const tmp=a[i];a[i]=a[j];a[j]=tmp; }
    return a.slice(0,n);
}
function runOnce(playerHands,board){
    const scores=playerHands.map(hand=>bestScore([...hand,...board]));
    let bestIdx=0;
    for(let i=1;i<scores.length;i++) if(compareScores(scores[i],scores[bestIdx])>0) bestIdx=i;
    const top=scores[bestIdx];
    const winners=scores.map(s=>compareScores(s,top)===0);
    return { winners, winCount:winners.filter(Boolean).length };
}

// 分析模式
function calculateEquityAnalysis(playerHands, communityCards, iterations=10000){
    const n=playerHands.length;
    const wins=new Array(n).fill(0), ties=new Array(n).fill(0);
    const usedSet=new Set();
    playerHands.forEach(h=>h.forEach(c=>usedSet.add(c)));
    communityCards.forEach(c=>usedSet.add(c));
    const remaining=fullDeck().filter(c=>!usedSet.has(c));
    const need=5-communityCards.length;
    let totalRuns=0, method='';
    if(need===0){
        const {winners,winCount}=runOnce(playerHands,communityCards);
        winners.forEach((w,i)=>{ if(w){ winCount===1?wins[i]++:ties[i]++; } });
        totalRuns=1; method='精確計算（河牌後）';
    } else if(need<=2){
        const combos=[];
        if(need===1){ remaining.forEach(c=>combos.push([c])); }
        else { for(let i=0;i<remaining.length;i++) for(let j=i+1;j<remaining.length;j++) combos.push([remaining[i],remaining[j]]); }
        for(const extra of combos){
            const board=[...communityCards,...extra];
            const {winners,winCount}=runOnce(playerHands,board);
            winners.forEach((w,i)=>{ if(w){ winCount===1?wins[i]++:ties[i]++; } });
            totalRuns++;
        }
        method=`精確計算（${totalRuns.toLocaleString()} 種組合）`;
    } else {
        for(let i=0;i<iterations;i++){
            const board=[...communityCards,...pickRandom(remaining,need)];
            const {winners,winCount}=runOnce(playerHands,board);
            winners.forEach((w,i)=>{ if(w){ winCount===1?wins[i]++:ties[i]++; } });
            totalRuns++;
        }
        method=`蒙地卡羅模擬（${iterations.toLocaleString()} 次）`;
    }
    return { method, results:Array.from({length:n},(_,i)=>({ win:wins[i]/totalRuns*100, tie:ties[i]/totalRuns*100, equity:(wins[i]+ties[i]*0.5)/totalRuns*100 })) };
}

// 實戰模式：對手依範圍隨機發牌
function calculateEquityLive(myHand, opponents, communityCards, iterations=10000){
    const usedBase=new Set([...myHand,...communityCards]);
    const need=5-communityCards.length;
    let wins=0, ties=0, totalRuns=0;
    for(let iter=0;iter<iterations;iter++){
        const usedNow=new Set(usedBase);
        const oppHands=[];
        let valid=true;
        for(const opp of opponents){
            const preflopAction=opp.stages[0].action;
            const preflopAmt=preflopAction==='raise'?sanitizeAmount(opp.stages[0].amount):0;
            const effectiveRange=opp.rangeKey==='auto'
                ? (preflopAction==='raise'&&preflopAmt>0
                    ? getOpponentRange(opp.position,preflopAmt,bigBlind)
                    : 'random')
                : opp.rangeKey;
            let hand;
            if(effectiveRange==='random'){
                const avail=fullDeck().filter(c=>!usedNow.has(c));
                if(avail.length<2){ valid=false; break; }
                hand=pickRandom(avail,2);
            } else {
                const validCombos=RANGE_COMBOS[effectiveRange].filter(([c1,c2])=>!usedNow.has(c1)&&!usedNow.has(c2));
                if(validCombos.length===0){ valid=false; break; }
                hand=validCombos[Math.floor(Math.random()*validCombos.length)];
            }
            hand.forEach(c=>usedNow.add(c));
            oppHands.push(hand);
        }
        if(!valid) continue;
        const avail=fullDeck().filter(c=>!usedNow.has(c));
        if(avail.length<need) continue;
        const board=[...communityCards,...pickRandom(avail,need)];
        const {winners,winCount}=runOnce([myHand,...oppHands],board);
        if(winners[0]){ winCount===1?wins++:ties++; }
        totalRuns++;
    }
    if(totalRuns===0) return { win:0, tie:0, equity:0, method:'計算失敗（範圍衝突）' };
    const stageMap={0:'河牌後',1:'轉牌後',2:'翻牌後',5:'翻牌前'};
    return { win:wins/totalRuns*100, tie:ties/totalRuns*100, equity:(wins+ties*0.5)/totalRuns*100, method:`蒙地卡羅模擬（${totalRuns.toLocaleString()} 次，${stageMap[need]||''}）` };
}

// 底池計算
// Preflop: SB/BB blinds are auto-added in the initial row.
// So for preflop bets we deduct the blind already counted to avoid double-counting.
function blindAmount(position, bb, headsUp){
    if(position==='BB') return bb;
    if(position==='SB') return bb/2;
    if(headsUp&&position==='BTN') return bb/2; // heads-up 的按鈕位就是小盲
    return 0;
}
function calcPot(){
    const bb=effectiveBB();
    const sb=bb/2;
    const headsUp=(1+opponents.length)===2;

    // Sum up blinds that are actually posted (only SB & BB positions)
    const myBlind=blindAmount(myPosition,bb,headsUp);
    const oppBlinds=opponents.reduce((sum,opp)=>sum+blindAmount(opp.position,bb,headsUp),0);
    // 保底 SB+BB 僅為防禦異常位置組合——正常 2~8 人桌經 autoFillPositions 後兩者必然相等
    const initialPot=Math.max(myBlind+oppBlinds, sb+bb);

    let pot=initialPot;
    const rows=[{ label:'初始盲注', myBet:myBlind||'—', oppBet:oppBlinds||'—', added:initialPot, total:pot }];

    for(let s=0;s<4;s++){
        // 本階段最大加注額（供跟注者對齊）。加注金額先淨化，且翻牌前的有效加注至少 1 BB
        const raiseAmt=v=>{ const a=sanitizeAmount(v); return s===0&&a>0?Math.max(a,bb):a; };
        const userRaiseAmt=userStages[s].action==='raise'?raiseAmt(userStages[s].amount):0;
        const oppRaiseMax=opponents.reduce((m,opp)=>opp.stages[s].action==='raise'?Math.max(m,raiseAmt(opp.stages[s].amount)):m,0);
        const stageMax=Math.max(userRaiseAmt,oppRaiseMax);

        // 各玩家投入：raise=加注額；call=跟到本階段最大加注額；fold/check/未行動=0
        // 翻牌前無人加注時，跟注（limp）至少投入 1 BB，之後再扣除已計入的盲注
        const callAmount=s===0?Math.max(stageMax,bb):stageMax;
        let rawMy=0;
        if(userStages[s].action==='raise') rawMy=userRaiseAmt;
        else if(userStages[s].action==='call') rawMy=callAmount;
        const myBet=s===0 ? Math.max(0, rawMy-myBlind) : rawMy;

        const oppBet=opponents.reduce((sum,opp)=>{
            const oppBlind=s===0?blindAmount(opp.position,bb,headsUp):0;
            let rawOpp=0;
            if(opp.stages[s].action==='raise') rawOpp=raiseAmt(opp.stages[s].amount);
            else if(opp.stages[s].action==='call') rawOpp=callAmount;
            return sum+Math.max(0,rawOpp-oppBlind);
        },0);

        const added=myBet+oppBet;
        pot+=added;
        rows.push({ label:STAGE_NAMES[s], myBet, oppBet, added, total:pot });
    }
    return { rows, finalPot:pot };
}

// ============================================================
// UI State
// ============================================================
let currentMode   = 'live';
let liveStep      = 1;   // 1=setup page, 2=main page
let liveCards     = [null,null];
let myPosition    = 'BTN';
let bigBlind      = 20;
// action 為 null 代表「尚未行動」：不計入底池、按鈕不高亮
let userStages    = [
    { action:null, amount:'' },
    { action:null, amount:'' },
    { action:null, amount:'' },
    { action:null, amount:'' },
];
let opponents     = [];
let oppIdCtr      = 0;
let players       = [];
let communityCards= [null,null,null,null,null];
let pickerTarget  = null;
let pickerSuit    = 0;
let pidCounter    = 0;

// ============================================================
// Numpad
// ============================================================
let numpadTarget=null; // {type:'user'|'opp', id, si, prevAction}
let numpadValue='';

// 鍵盤面板內的錯誤提示（#error-msg 會被 overlay 遮住，不能用 showError）
function setNumpadHint(msg){
    const h=document.getElementById('numpad-hint');
    if(h) h.textContent=msg||'';
    document.getElementById('numpad-display')?.classList.toggle('numpad-error',!!msg);
}
function openNumpad(type,id,si,prevAction=null){
    numpadTarget={type,id,si,prevAction};
    numpadValue='';
    setNumpadHint('');
    document.getElementById('numpad-display').textContent='0';
    document.getElementById('numpad-overlay').classList.add('open');
}
function closeNumpad(){
    document.getElementById('numpad-overlay')?.classList.remove('open');
    setNumpadHint('');
    numpadTarget=null; numpadValue='';
}
// 取消加注輸入：把該階段行動回退成開啟鍵盤前的狀態，不留下「加注但無金額」的半成品
function cancelNumpad(){
    if(numpadTarget){
        const {type,id,si,prevAction}=numpadTarget;
        if(type==='user'){
            userStages[si].action=prevAction;
            syncUserActionButtons(si);
        } else {
            const opp=opponents.find(o=>o.id===id);
            if(opp){
                opp.stages[si].action=prevAction;
                syncOppActionButtons(id,si);
                if(si===0) refreshOpponentRange(opp);
            }
        }
    }
    closeNumpad();
}
function numpadPress(d){
    if(numpadValue.length>=7) return;
    numpadValue+=d;
    setNumpadHint('');
    document.getElementById('numpad-display').textContent=parseInt(numpadValue)||'0';
}
function numpadBackspace(){
    numpadValue=numpadValue.slice(0,-1);
    setNumpadHint('');
    document.getElementById('numpad-display').textContent=parseInt(numpadValue)||'0';
}
function numpadConfirm(){
    if(!numpadTarget) return;
    const num=parseInt(numpadValue,10)||0;
    const minBet=effectiveBB();
    // 拒絕 0／空值與低於 1 BB 的加注；鍵盤保持開啟，讓使用者重新輸入或取消
    if(num<=0||num<minBet){ setNumpadHint(`加注不得低於 1 BB（${minBet} 籌碼）`); return; }
    const val=String(num);
    const {type,id,si}=numpadTarget;
    closeNumpad();
    if(type==='user'){
        userStages[si].amount=val;
        const el=document.getElementById(`uamt-${si}`); if(el) el.value=val;
        if(si===flowStage) handleFlowAction('user','raise');
    } else {
        const opp=opponents.find(o=>o.id===id);
        if(opp){
            opp.stages[si].amount=val;
            const el=document.getElementById(`oamt-${id}-${si}`); if(el) el.value=val;
            if(si===0) refreshOpponentRange(opp);
            if(si===flowStage&&opp.stages[si].action==='raise') handleFlowAction(`opp-${id}`,'raise');
        }
    }
}

// ============================================================
// Betting Flow
// ============================================================
let flowStage          = -1;   // -1=not started, 0-3=active stage, 4=done
let flowQueue          = [];   // actors yet to act this round [{key,type,id?}]
let flowActed          = [];   // actors who acted in current sub-round (reset on raise)
let flowFolded         = new Set(); // keys of folded players
let flowCurrentKey     = null;
let flowPendingCommunity = null; // null | 'flop' | 'turn' | 'river'
let lastScrolledKey    = null;   // 上次自動捲動的對象，避免同一人回合中重繪時畫面反覆跳動

function buildFlowOrder(stage){
    const all=[
        {key:'user', type:'user'},
        ...opponents.map(o=>({key:`opp-${o.id}`, type:'opp', id:o.id}))
    ];
    const total=all.length;
    const posSet=POSITION_SETS[Math.min(total,8)];
    if(!posSet) return all;
    const getPos=p=>p.type==='user'?myPosition:(opponents.find(o=>o.id===p.id)?.position||'unknown');
    let ordered;
    if(stage===0){
        // Preflop: start from player after BB
        const bbIdx=posSet.indexOf('BB');
        const start=(bbIdx+1)%posSet.length;
        ordered=[...posSet.slice(start),...posSet.slice(0,start)];
    } else {
        // Post-flop: SB first；heads-up 沒有 SB 位，依 HU 規則改由 BB 先行動
        let start=posSet.indexOf('SB');
        if(start<0) start=Math.max(posSet.indexOf('BB'),0);
        ordered=[...posSet.slice(start),...posSet.slice(0,start)];
    }
    return [...all].sort((a,b)=>{
        const ai=ordered.indexOf(getPos(a)), bi=ordered.indexOf(getPos(b));
        return (ai<0?99:ai)-(bi<0?99:bi);
    });
}

// 重置行動流程狀態——新的一手、重置按鈕、切回實戰模式三處共用，
// 避免殘留的 flowStage/flowCurrentKey 讓按鈕全灰、流程無法重新啟動
function resetFlowState(){
    flowStage=-1; flowQueue=[]; flowActed=[];
    flowFolded=new Set(); flowCurrentKey=null;
    flowPendingCommunity=null; lastScrolledKey=null;
    // 重置時若數字鍵盤或選牌面板還開著，一併關閉，避免殘留的目標指向新牌局
    closeNumpad();
    closePicker();
}

function startFlow(){
    flowStage=0; flowFolded=new Set(); flowPendingCommunity=null;
    startStageFlow();
}

function startStageFlow(){
    flowActed=[];
    const order=buildFlowOrder(flowStage);
    flowQueue=order.filter(p=>!flowFolded.has(p.key));
    if(flowQueue.length===0){ nextFlowStage(); return; }
    flowCurrentKey=flowQueue[0].key;
    updateFlowHighlight();
}

function handleFlowAction(key, action){
    if(flowCurrentKey!==key||flowStage<0||flowStage>=4) return;
    const actor=flowQueue.shift();
    if(action==='fold'){
        flowFolded.add(key);
    } else {
        flowActed.push(actor);
        if(action==='raise'){
            // Re-queue everyone who acted before this raise
            const toReact=flowActed.slice(0,-1).filter(p=>!flowFolded.has(p.key));
            flowQueue.push(...toReact);
            flowActed=[actor]; // reset sub-round; only raiser is "settled"
        }
    }
    if(flowQueue.length===0){
        nextFlowStage();
    } else {
        flowCurrentKey=flowQueue[0].key;
        updateFlowHighlight();
    }
}

function nextFlowStage(){
    const done=flowStage;
    flowStage++;
    if(flowStage>=4){
        flowStage=4; flowCurrentKey=null;
        updateFlowHighlight();
        doCalculateLive(); // Feature 1: auto-calculate when all actions done
        return;
    }
    const COMMUNITY_NEEDED={0:'flop',1:'turn',2:'river'};
    if(COMMUNITY_NEEDED[done]){
        flowPendingCommunity=COMMUNITY_NEEDED[done]; // Feature 3: wait for board cards
        flowCurrentKey=null;
        updateFlowHighlight();
        doCalculateLive(); // auto-calculate at each stage transition
    } else {
        startStageFlow();
    }
}
function onContinueRound(){
    flowPendingCommunity=null;
    startStageFlow();
}

// 判斷 key 玩家「本子回合是否面對別人的下注」——排除自己的加注
// （自己加注後被 re-raise 輪回來時，面對的是別人那筆更大的注）
function stageFacingRaise(key){
    const s=flowStage;
    if(key!=='user' && userStages[s].action==='raise') return true;
    return opponents.some(o=>`opp-${o.id}`!==key && o.stages[s].action==='raise');
}
// 當前流程狀態下，key 玩家的合法行動集合（棄牌依規則任何時候都合法）
function legalActions(key){
    const facingRaise=stageFacingRaise(key);
    if(flowStage===0){
        // 翻牌前：盲注恆為有效注──非大盲位不能過牌；大盲位無人加注時沒有注可跟
        if(facingRaise) return {fold:true,check:false,call:true,raise:true};
        const pos=key==='user'?myPosition:(opponents.find(o=>`opp-${o.id}`===key)?.position);
        return pos==='BB'
            ? {fold:true,check:true,call:false,raise:true}
            : {fold:true,check:false,call:true,raise:true};
    }
    // 翻牌後：沒人下注不能跟注；有人下注不能過牌
    return facingRaise
        ? {fold:true,check:false,call:true,raise:true}
        : {fold:true,check:true,call:false,raise:true};
}

function updateFlowHighlight(){
    // User block
    const ub=document.getElementById('flow-user');
    if(ub){
        ub.classList.toggle('flow-active', flowCurrentKey==='user');
        ub.classList.toggle('flow-folded', flowFolded.has('user'));
        ub.classList.toggle('flow-waiting', flowCurrentKey!==null&&flowCurrentKey!=='user'&&!flowFolded.has('user'));
        if(flowCurrentKey==='user'&&flowCurrentKey!==lastScrolledKey){
            ub.scrollIntoView({behavior:'smooth',block:'center'});
        }
    }
    // Opponents
    opponents.forEach(opp=>{
        const key=`opp-${opp.id}`;
        const el=document.getElementById(`flow-opp-${opp.id}`);
        if(el){
            el.classList.toggle('flow-active', flowCurrentKey===key);
            el.classList.toggle('flow-folded', flowFolded.has(key));
            el.classList.toggle('flow-waiting', flowCurrentKey!==null&&flowCurrentKey!==key&&!flowFolded.has(key));
            if(flowCurrentKey===key&&flowCurrentKey!==lastScrolledKey){
                el.scrollIntoView({behavior:'smooth',block:'center'});
            }
        }
    });
    lastScrolledKey=flowCurrentKey;
    // 按鈕可用性同步：只有「當前行動者在當前階段的合法行動」可點，
    // 其餘（其他玩家的、其他階段的、流程未進行時的）一律 disabled 變灰
    const legal=(flowStage>=0&&flowStage<4&&flowCurrentKey)?legalActions(flowCurrentKey):null;
    const setBtns=(prefix,isCurrent)=>{
        for(let s=0;s<4;s++){
            ['fold','check','call','raise'].forEach(a=>{
                const btn=document.getElementById(`${prefix}-${s}-${a}`);
                if(btn) btn.disabled=!(legal&&isCurrent&&s===flowStage&&legal[a]);
            });
        }
    };
    setBtns('uact',flowCurrentKey==='user');
    opponents.forEach(o=>setBtns(`oact-${o.id}`,flowCurrentKey===`opp-${o.id}`));
    // Stage cell dimming
    for(let s=0;s<4;s++){
        const isActive=(flowStage===s);
        const isDim=(flowStage>=0&&flowStage<4&&!isActive);
        [document.getElementById(`ucell-${s}`),...opponents.map(o=>document.getElementById(`ocell-${o.id}-${s}`))].forEach(el=>{
            if(!el) return;
            el.classList.toggle('cell-active', isActive);
            el.classList.toggle('cell-dim', isDim);
        });
    }
    // Community highlight
    document.querySelector('.community-section')?.classList.toggle('community-active', !!flowPendingCommunity);
    // Indicator
    const ind=document.getElementById('flow-indicator');
    if(!ind) return;
    if(flowPendingCommunity){
        const LABELS={flop:'Flop（3 張）',turn:'Turn（1 張）',river:'River（1 張）'};
        ind.innerHTML=`<span>請選擇公牌 · ${LABELS[flowPendingCommunity]}</span><button class="btn-continue-round" onclick="onContinueRound()">繼續下一輪 →</button>`;
        ind.className='flow-indicator flow-community-pick';
        document.querySelector('.community-section')?.scrollIntoView({behavior:'smooth',block:'center'});
        return;
    }
    if(flowStage<0||flowStage>=4||!flowCurrentKey){
        if(flowStage<0 && liveStep===2){
            ind.textContent='請先選擇您的手牌 ↑';
            ind.className='flow-indicator';
        } else {
            ind.textContent=flowStage>=4?'✓ 行動結束，已自動計算勝率':'';
            ind.className='flow-indicator'+(flowStage>=4?' flow-done-label':'');
        }
        return;
    }
    const stageName=STAGE_NAMES[flowStage];
    let playerName;
    if(flowCurrentKey==='user'){
        playerName=`我（${myPosition}）`;
    } else {
        const id=parseInt(flowCurrentKey.replace('opp-',''));
        const idx=opponents.findIndex(o=>o.id===id);
        const pos=opponents[idx]?.position||'';
        playerName=`對手 ${idx+1}${pos?'（'+pos+'）':''}`;
    }
    ind.textContent=`${stageName} ▸ 輪到 ${playerName}`;
    ind.className='flow-indicator';
    // Auto-calculate whenever it becomes the user's turn
    if(flowCurrentKey==='user') doCalculateLive();
}

function getUsedCards(){
    const used=new Set();
    if(currentMode==='live'){ liveCards.forEach(c=>{ if(c!==null) used.add(c); }); }
    else { players.forEach(p=>p.cards.forEach(c=>{ if(c!==null) used.add(c); })); }
    communityCards.forEach(c=>{ if(c!==null) used.add(c); });
    return used;
}

// ============================================================
// Rendering
// ============================================================
function cardSlotHtml(card, onclick){
    if(card===null) return `<div class="card-slot empty" onclick="${onclick}"><span class="card-q">?</span></div>`;
    const rank=RANKS[cardRank(card)], suit=SUITS[cardSuit(card)], color=SUIT_COLORS[cardSuit(card)];
    return `<div class="card-slot filled ${color}" onclick="${onclick}">
        <div class="card-inner">
            <span class="card-rank-top">${rank}</span>
            <span class="card-suit-mid">${suit}</span>
            <span class="card-rank-bot">${rank}</span>
        </div></div>`;
}

function positionSelect(value, onchangeFn){
    return `<select class="pos-select" onchange="${onchangeFn}">
        <option value="unknown" ${value==='unknown'?'selected':''}>位置?</option>
        ${POSITIONS.map(p=>`<option value="${p}" ${value===p?'selected':''}>${p}</option>`).join('')}
    </select>`;
}

// ============================================================
// Setup Page (step 1)
// ============================================================
function renderLiveSetup(){
    const n=1+opponents.length;
    const posSet=POSITION_SETS[Math.min(n,8)]||POSITION_SETS[2];
    if(!posSet.includes(myPosition)) myPosition=posSet[posSet.length-1];
    const section=document.getElementById('live-section');
    section.innerHTML=`
        <div class="setup-page">
            <div class="setup-section">
                <div class="section-title">玩家人數（含自己）</div>
                <div class="setup-btns">
                    ${[2,3,4,5,6,7,8].map(k=>`
                        <button class="setup-btn${n===k?' setup-btn-active':''}" onclick="onSetupPlayers(${k})">${k}</button>
                    `).join('')}
                </div>
            </div>
            <div class="setup-section">
                <div class="section-title">我的位置</div>
                <div class="setup-btns">
                    ${posSet.map(pos=>`
                        <button class="setup-btn setup-btn-pos${myPosition===pos?' setup-btn-active':''}" onclick="onSetupPosition('${pos}')">${pos}</button>
                    `).join('')}
                </div>
            </div>
            <button class="btn-primary setup-next-btn" onclick="onSetupNext()">下一步 ▶</button>
        </div>
    `;
    document.getElementById('live-result').innerHTML='';
}
function onSetupPlayers(n){
    while(opponents.length>n-1) opponents.pop();
    while(opponents.length<n-1) addOpponent();
    autoFillPositions(); // 減少人數時也要重排位置，避免殘留該人數不存在的位置組合
    renderLiveSetup();
}
function onSetupPosition(pos){ myPosition=pos; renderLiveSetup(); }
function onSetupNext(){
    liveStep=2;
    autoFillPositions();
    renderLiveMode();
    // Don't startFlow yet — wait for hole cards to be selected
    setTimeout(()=>{
        document.querySelector('.my-cards')?.scrollIntoView({behavior:'smooth',block:'center'});
    },80);
}

// ============================================================
// Live Mode Main UI (step 2)
// ============================================================
function renderLiveMode(){
    if(liveStep===1){ renderLiveSetup(); return; }
    const section=document.getElementById('live-section');
    section.innerHTML=`
        <div class="setup-back-row">
            <button class="btn-back" onclick="onBackToSetup()">← 返回設定</button>
            <span class="setup-summary">${1+opponents.length} 人桌・我的位置：${myPosition}</span>
        </div>
        <div class="my-hand-row">
            <div class="my-hand-left">
                <div class="section-title">我的手牌</div>
                <div class="my-cards">
                    ${liveCards.map((card,ci)=>cardSlotHtml(card,`openPicker('live',0,${ci})`)).join('')}
                </div>
            </div>
        </div>

        <div id="flow-indicator" class="flow-indicator"></div>

        <div class="my-actions-block" id="flow-user">
            <div class="section-title">我的行動</div>
            <div class="stages-grid">
                ${STAGE_NAMES.map((name,si)=>{
                    const st=userStages[si];
                    const ACT_LABELS={fold:'棄牌',check:'過牌',call:'跟注',raise:'加注'};
                    return `<div class="stage-cell" id="ucell-${si}">
                        <div class="stage-label">${name}</div>
                        <div class="act-btns">
                            ${['fold','check','call','raise'].map(a=>
                                `<button id="uact-${si}-${a}" class="act-btn act-${a}${st.action===a?' act-active':''}"
                                    onclick="onUserAction(${si},'${a}')">${ACT_LABELS[a]}</button>`
                            ).join('')}
                        </div>
                        <input type="text" inputmode="none" readonly class="stage-amount${st.action==='raise'?'':' hidden'}" id="uamt-${si}"
                            value="${st.amount}" placeholder="金額"
                            onclick="onUserAmountClick(${si})">
                    </div>`;
                }).join('')}
            </div>
        </div>

        <div class="bb-row">
            <div class="section-title" style="display:inline-block;margin-right:10px">大盲注（BB）</div>
            <input id="bb-input" type="number" class="bet-input bb-inp" value="${bigBlind}" min="1" step="10" placeholder="20">
            <span class="bb-unit">籌碼</span>
        </div>

        <div class="opponents-header">
            <div class="section-title">對手分析</div>
            ${opponents.length<7?`<button class="btn-add-opp" onclick="addOpponent()">＋ 新增對手</button>`:''}
        </div>
        <div class="opponents-list">
            ${opponents.map((opp,idx)=>opponentRowHtml(opp,idx+1)).join('')}
        </div>
    `;
    // Event listeners
    const bbEl=document.getElementById('bb-input');
    if(bbEl) bbEl.addEventListener('input',e=>{ bigBlind=sanitizeAmount(e.target.value)||20; opponents.forEach(o=>refreshOpponentRange(o)); });

    document.getElementById('live-result').innerHTML='';
    updateFlowHighlight();
}

function opponentRowHtml(opp, idx){
    const pfAction=opp.stages[0].action;
    const pfAmt=pfAction==='raise'?sanitizeAmount(opp.stages[0].amount):0;
    const effectiveRange=opp.rangeKey==='auto'
        ? (pfAction==='raise'&&pfAmt>0 ? getOpponentRange(opp.position,pfAmt,bigBlind) : 'random')
        : opp.rangeKey;
    const xBB=pfAction==='raise'&&pfAmt>0&&parseFloat(bigBlind)>0
        ? (pfAmt/parseFloat(bigBlind)).toFixed(1)+'x BB'
        : {fold:'棄牌',check:'過牌',call:'跟注'}[pfAction]||'—';

    return `
    <div class="opponent-entry" id="flow-opp-${opp.id}">
        <div class="opp-top-row">
            <div class="opp-top-left">
                <span class="opp-label">對手 ${idx}</span>
                <span class="pos-badge">${opp.position||'?'}</span>
            </div>
            ${opponents.length>1?`<button class="btn-remove-opp" onclick="removeOpponent(${opp.id})" title="移除">✕</button>`:''}
        </div>
        <div class="stages-grid opp-stages">
            ${STAGE_NAMES.map((name,si)=>{
                const xbbLabel=si===0?` <span class="xbb-hint" id="xbb-${opp.id}">${xBB}</span>`:'';
                const curAct=opp.stages[si].action;
                const ACT_LABELS={fold:'棄牌',check:'過牌',call:'跟注',raise:'加注'};
                return `<div class="stage-cell" id="ocell-${opp.id}-${si}">
                    <div class="stage-label">${name}${xbbLabel}</div>
                    <div class="act-btns">
                        ${['fold','check','call','raise'].map(a=>
                            `<button id="oact-${opp.id}-${si}-${a}" class="act-btn act-${a}${curAct===a?' act-active':''}"
                                onclick="onOppAction(${opp.id},${si},'${a}')">${ACT_LABELS[a]}</button>`
                        ).join('')}
                    </div>
                    <input type="text" inputmode="none" readonly class="stage-amount${curAct==='raise'?'':' hidden'}" id="oamt-${opp.id}-${si}"
                        value="${opp.stages[si].amount}" placeholder="金額"
                        onclick="onOppAmountClick(${opp.id},${si})">
                </div>`;
            }).join('')}
        </div>
        <div class="opp-range-row">
            <select class="range-select" onchange="onRangeSelectChange(${opp.id},this.value)">
                <option value="auto"    ${opp.rangeKey==='auto'    ?'selected':''}>自動判斷</option>
                <option value="random"  ${opp.rangeKey==='random'  ?'selected':''}>隨機（任意）</option>
                <option value="wide"    ${opp.rangeKey==='wide'    ?'selected':''}>廣泛（~30%）</option>
                <option value="medium"  ${opp.rangeKey==='medium'  ?'selected':''}>中等（~15%）</option>
                <option value="strong"  ${opp.rangeKey==='strong'  ?'selected':''}>強牌（~7%）</option>
                <option value="premium" ${opp.rangeKey==='premium' ?'selected':''}>超強（~4%）</option>
            </select>
            <div class="range-badge" id="rbadge-${opp.id}" style="color:${RANGE_COLOR[effectiveRange]}">${RANGE_LABEL[effectiveRange]}</div>
        </div>
        <div class="range-hands-text" id="rhands-${opp.id}">${RANGE_HANDS[effectiveRange]}</div>
    </div>`;
}

function refreshOpponentRange(opp){
    const pfAction=opp.stages[0].action;
    const pfAmt=pfAction==='raise'?sanitizeAmount(opp.stages[0].amount):0;
    const effectiveRange=opp.rangeKey==='auto'
        ? (pfAction==='raise'&&pfAmt>0 ? getOpponentRange(opp.position,pfAmt,bigBlind) : 'random')
        : opp.rangeKey;
    const xBB=pfAction==='raise'&&pfAmt>0&&parseFloat(bigBlind)>0
        ? (pfAmt/parseFloat(bigBlind)).toFixed(1)+'x BB'
        : {fold:'棄牌',check:'過牌',call:'跟注'}[pfAction]||'—';
    const xbbEl=document.getElementById(`xbb-${opp.id}`);
    const badgeEl=document.getElementById(`rbadge-${opp.id}`);
    const handsEl=document.getElementById(`rhands-${opp.id}`);
    if(xbbEl) xbbEl.textContent=xBB;
    if(badgeEl){ badgeEl.textContent=RANGE_LABEL[effectiveRange]; badgeEl.style.color=RANGE_COLOR[effectiveRange]; }
    if(handsEl) handsEl.textContent=RANGE_HANDS[effectiveRange];
}

function renderPlayers(){
    const section=document.getElementById('players-section');
    section.innerHTML=players.map((player,idx)=>`
        <div class="player-row" id="prow-${player.id}">
            <div class="player-label">玩家 ${idx+1}</div>
            <div class="player-cards">
                ${player.cards.map((card,ci)=>cardSlotHtml(card,`openPicker('player',${player.id},${ci})`)).join('')}
            </div>
            <div class="player-result" id="result-${player.id}"></div>
            ${players.length>2
                ?`<button class="btn-remove" onclick="removePlayer(${player.id})" title="移除玩家">✕</button>`
                :'<div class="btn-remove-placeholder"></div>'}
        </div>
    `).join('');
    document.getElementById('add-player-btn').style.display=players.length>=6?'none':'';
}

function renderCommunity(){
    document.getElementById('community-cards').innerHTML=`
        <div class="card-group"><div class="card-group-label">Flop</div>
            <div class="card-group-slots">${[0,1,2].map(i=>cardSlotHtml(communityCards[i],`openPicker('community',0,${i})`)).join('')}</div></div>
        <div class="card-group"><div class="card-group-label">Turn</div>
            <div class="card-group-slots">${cardSlotHtml(communityCards[3],`openPicker('community',0,3)`)}</div></div>
        <div class="card-group"><div class="card-group-label">River</div>
            <div class="card-group-slots">${cardSlotHtml(communityCards[4],`openPicker('community',0,4)`)}</div></div>
    `;
}

function renderPickerRanks(){
    const used=getUsedCards();
    let currentCard=null;
    if(pickerTarget){
        const {type,id,index}=pickerTarget;
        if(type==='live')       currentCard=liveCards[index];
        else if(type==='player') currentCard=players.find(p=>p.id===id)?.cards[index]??null;
        else                    currentCard=communityCards[index];
    }
    document.getElementById('picker-ranks').innerHTML=RANKS.map((rank,r)=>{
        const card=r*4+pickerSuit;
        const isSelected=card===currentCard;
        const isUsed=used.has(card)&&!isSelected;
        return `<button class="rank-btn${isSelected?' selected':''}${isUsed?' used':''}"
                    ${isUsed?'disabled':''} onclick="selectCard(${card})">${rank}</button>`;
    }).join('');
}

function potTableHtml(rows, finalPot){
    return `
    <div class="pot-table-wrap">
        <div class="section-title" style="margin-bottom:10px">底池計算</div>
        <table class="pot-table">
            <thead>
                <tr><th>階段</th><th>我</th><th>對手合計</th><th>本輪投入</th><th>累計底池</th></tr>
            </thead>
            <tbody>
                ${rows.map((row,i)=>`
                <tr class="${i===0?'pot-row-blind':''}">
                    <td>${row.label}</td>
                    <td>${typeof row.myBet==='number'&&row.myBet>0?'+'+row.myBet:(i===0?'—':'-')}</td>
                    <td>${typeof row.oppBet==='number'&&row.oppBet>0?'+'+row.oppBet:(i===0?'—':'-')}</td>
                    <td>${typeof row.added==='number'&&row.added>0?'+'+row.added.toFixed(1):'-'}</td>
                    <td class="pot-total">${(+row.total).toFixed(1)}</td>
                </tr>`).join('')}
            </tbody>
        </table>
        <div class="pot-final">最終底池：<strong>${finalPot.toFixed(1)}</strong> 籌碼</div>
    </div>`;
}

// ============================================================
// Mode Switching
// ============================================================
function setMode(mode){
    currentMode=mode;
    if(mode==='live'){ liveStep=1; resetFlowState(); } // 切回實戰模式＝回設定頁，牌局進度一併重置
    document.querySelectorAll('.mode-tab').forEach(btn=>btn.classList.toggle('active',btn.dataset.mode===mode));
    document.getElementById('live-section-wrap').style.display=mode==='live'?'':'none';
    document.getElementById('analysis-section-wrap').style.display=mode==='analysis'?'':'none';
    clearResults();
    if(mode==='live') renderLiveMode();
}
function clearResults(){
    document.getElementById('results-footer').style.display='none';
    document.getElementById('error-msg').style.display='none';
    const lr=document.getElementById('live-result'); if(lr) lr.innerHTML='';
    document.querySelectorAll('.player-result').forEach(el=>el.innerHTML='');
}

// ============================================================
// Auto-fill positions
// ============================================================
function autoFillPositions(){
    const total=1+opponents.length;
    const order=POSITION_SETS[Math.min(total,8)];
    if(!order) return;
    // Ensure user's position exists in this player-count set; if not, find the closest
    let myIdx=order.indexOf(myPosition);
    if(myIdx===-1){
        for(const fb of ['BTN','CO','HJ','UTG','SB','BB','MP','UTG+1']){
            myIdx=order.indexOf(fb);
            if(myIdx!==-1){ myPosition=fb; break; }
        }
    }
    if(myIdx===-1) return;
    // Fill clockwise (next seat first: BB when user is SB, UTG when user is BB, etc.)
    for(let i=0;i<opponents.length;i++){
        const posIdx=(myIdx+1+i)%order.length;
        opponents[i].position=order[posIdx];
    }
}

// ============================================================
// Event Handlers
// ============================================================
function onMyPosition(val){ myPosition=val; autoFillPositions(); renderLiveMode(); }
function onBackToSetup(){ liveStep=1; renderLiveMode(); }
// 依 userStages/opponents 目前的狀態同步行動按鈕高亮與金額欄位顯示
function syncUserActionButtons(si){
    const val=userStages[si].action;
    ['fold','check','call','raise'].forEach(a=>{
        const btn=document.getElementById(`uact-${si}-${a}`);
        if(btn) btn.className=`act-btn act-${a}${val===a?' act-active':''}`;
    });
    const amtEl=document.getElementById(`uamt-${si}`);
    if(amtEl) amtEl.classList.toggle('hidden',val!=='raise');
}
function syncOppActionButtons(id,si){
    const opp=opponents.find(o=>o.id===id); if(!opp) return;
    const val=opp.stages[si].action;
    ['fold','check','call','raise'].forEach(a=>{
        const btn=document.getElementById(`oact-${id}-${si}-${a}`);
        if(btn) btn.className=`act-btn act-${a}${val===a?' act-active':''}`;
    });
    const amtEl=document.getElementById(`oamt-${id}-${si}`);
    if(amtEl) amtEl.classList.toggle('hidden',val!=='raise');
}
function onUserAction(si,val){
    // 嚴格依行動順序：僅在流程進行中、輪到自己、且點的是當前階段時才生效，
    // 其餘點擊一律忽略，避免畫面狀態與行動隊列／勝率計算不同步
    if(flowStage<0||flowStage>=4||si!==flowStage||flowCurrentKey!=='user') return;
    if(!legalActions('user')[val]) return; // 不合法行動（無注可跟／面對下注不能過牌）一律擋下
    const prev=userStages[si].action;
    userStages[si].action=val;
    syncUserActionButtons(si);
    if(val==='raise') openNumpad('user',0,si,prev);
    else handleFlowAction('user',val);
}
function onOppAction(id,si,val){
    // 嚴格依行動順序：僅在流程進行中、輪到該對手、且點的是當前階段時才生效，
    // 其餘點擊一律忽略，避免畫面狀態與行動隊列／勝率計算不同步
    if(flowStage<0||flowStage>=4||si!==flowStage||flowCurrentKey!==`opp-${id}`) return;
    if(!legalActions(`opp-${id}`)[val]) return; // 不合法行動（無注可跟／面對下注不能過牌）一律擋下
    const opp=opponents.find(o=>o.id===id); if(!opp) return;
    const prev=opp.stages[si].action;
    opp.stages[si].action=val;
    syncOppActionButtons(id,si);
    if(val==='raise') openNumpad('opp',id,si,prev);
    if(si===0) refreshOpponentRange(opp);
    if(val!=='raise') handleFlowAction(`opp-${id}`,val);
}
// 金額欄位為唯讀展示，點擊時（僅限輪到者的當前加注）重新開啟數字鍵盤修改金額——
// 所有金額輸入都收斂到數字鍵盤這一條路徑，共用同一套下限驗證
function onUserAmountClick(si){
    if(flowStage<0||flowStage>=4||si!==flowStage||flowCurrentKey!=='user') return;
    if(userStages[si].action!=='raise') return;
    openNumpad('user',0,si,'raise');
}
function onOppAmountClick(id,si){
    if(flowStage<0||flowStage>=4||si!==flowStage||flowCurrentKey!==`opp-${id}`) return;
    const opp=opponents.find(o=>o.id===id);
    if(!opp||opp.stages[si].action!=='raise') return;
    openNumpad('opp',id,si,'raise');
}
function onOppPosition(id,val){
    const opp=opponents.find(o=>o.id===id); if(!opp) return;
    opp.position=val; refreshOpponentRange(opp);
}
function onRangeSelectChange(id,val){
    const opp=opponents.find(o=>o.id===id); if(!opp) return;
    opp.rangeKey=val; refreshOpponentRange(opp);
}

function addOpponent(){
    if(opponents.length>=7) return;
    opponents.push({ id:++oppIdCtr, position:'unknown', rangeKey:'auto', stages:STAGE_NAMES.map(()=>({action:null,amount:''})) });
    autoFillPositions();
    renderLiveMode();
}
function removeOpponent(id){
    if(opponents.length<=1) return;
    opponents=opponents.filter(o=>o.id!==id);
    autoFillPositions();
    renderLiveMode();
}
function addPlayer(){
    if(players.length>=6) return;
    players.push({ id:++pidCounter, cards:[null,null] }); renderPlayers();
}
function removePlayer(id){
    if(players.length<=2) return;
    players=players.filter(p=>p.id!==id); renderPlayers();
}

function openPicker(type,id,index){
    pickerTarget={type,id,index}; pickerSuit=0;
    document.querySelectorAll('.suit-btn').forEach(b=>b.classList.toggle('active',parseInt(b.dataset.suit)===0));
    renderPickerRanks();
    document.getElementById('card-picker').classList.add('open');
}
function selectCard(card){
    const {type,id,index}=pickerTarget;
    if(type==='live')        liveCards[index]=card;
    else if(type==='player'){ const p=players.find(p=>p.id===id); if(p) p.cards[index]=card; }
    else                     communityCards[index]=card;
    closePicker();
    if(currentMode==='live') renderLiveMode(); else renderPlayers();
    renderCommunity();
    // After both hole cards selected: start flow then calculate
    if(currentMode==='live' && type==='live' && liveCards[0]!==null && liveCards[1]!==null){
        if(flowStage===-1) startFlow();
        doCalculateLive();
    }
    // Auto-calculate and auto-advance when community cards are complete
    if(currentMode==='live' && type==='community' && flowPendingCommunity){
        const NEEDED={flop:[0,1,2],turn:[3],river:[4]};
        const idxs=NEEDED[flowPendingCommunity];
        if(idxs && idxs.every(i=>communityCards[i]!==null)){
            doCalculateLive();
            onContinueRound();
        }
    }
}
function clearCard(){
    if(!pickerTarget) return;
    const {type,id,index}=pickerTarget;
    if(type==='live')        liveCards[index]=null;
    else if(type==='player'){ const p=players.find(p=>p.id===id); if(p) p.cards[index]=null; }
    else                     communityCards[index]=null;
    closePicker();
    if(currentMode==='live') renderLiveMode(); else renderPlayers();
    renderCommunity();
}
function closePicker(){
    document.getElementById('card-picker').classList.remove('open');
    pickerTarget=null;
}
function showError(msg){
    const el=document.getElementById('error-msg');
    el.textContent=msg; el.style.display='';
    setTimeout(()=>{ el.style.display='none'; },4000);
}
function validateCommunity(){
    const known=communityCards.filter(c=>c!==null);
    if(![0,3,4,5].includes(known.length)){ showError('公牌必須選擇 0、3、4 或 5 張！'); return null; }
    if(communityCards[3]!==null&&(communityCards[0]===null||communityCards[1]===null||communityCards[2]===null)){ showError('請先完整選擇翻牌（Flop）3 張！'); return null; }
    if(communityCards[4]!==null&&communityCards[3]===null){ showError('請先選擇轉牌（Turn）！'); return null; }
    return known;
}

function calculate(){
    document.getElementById('error-msg').style.display='none';
    // 設定頁的人數／位置尚未定型，不允許計算，避免用非法位置組合算出錯誤底池
    if(currentMode==='live'&&liveStep===1){ showError('請先完成設定，按「下一步」進入牌局！'); return; }
    if(currentMode==='live') doCalculateLive(); else doCalculateAnalysis();
}

function doCalculateLive(){
    if(liveCards[0]===null||liveCards[1]===null){ showError('請選擇您的兩張手牌！'); return; }
    const known=validateCommunity(); if(known===null) return;
    setCalculatingState(true);
    setTimeout(()=>{
        try {
            const activeOpponents=opponents.filter(o=>!flowFolded.has(`opp-${o.id}`));
            // If all opponents folded, win rate is 100%
            if(activeOpponents.length===0){
                updateWinBar(100);
                const el=document.getElementById('live-result');
                const {rows,finalPot}=calcPot();
                el.innerHTML=`<div class="live-result-box">
                    <div class="live-result-win">100<span class="live-result-pct">%</span></div>
                    <div class="live-result-label">勝率（所有對手棄牌）</div>
                    ${potTableHtml(rows, finalPot)}
                </div>`;
                setCalculatingState(false);
                return;
            }
            const {method,win,tie}=calculateEquityLive(liveCards,activeOpponents,known);
            updateWinBar(win);
            const {rows,finalPot}=calcPot();
            const el=document.getElementById('live-result');
            el.innerHTML=`
                <div class="live-result-box">
                    <div class="live-result-win">${win.toFixed(1)}<span class="live-result-pct">%</span></div>
                    <div class="live-result-label">勝率</div>
                    <div class="live-result-bar-wrap">
                        <div class="live-result-bar" style="width:${Math.max(win,1).toFixed(1)}%"></div>
                    </div>
                    <div class="live-result-sub">
                        <span>平局 ${tie.toFixed(1)}%</span>
                        <span>敗率 ${(100-win-tie).toFixed(1)}%</span>
                    </div>
                </div>
                ${potTableHtml(rows, finalPot)}`;
            document.getElementById('method-note').textContent=`計算方式：${method}`;
            document.getElementById('results-footer').style.display='';
        } catch(e){ showError('計算錯誤：'+e.message); }
        finally { setCalculatingState(false); }
    },10);
}

function doCalculateAnalysis(){
    if(players.length<2){ showError('請至少新增 2 位玩家！'); return; }
    for(const p of players) if(p.cards[0]===null||p.cards[1]===null){ showError('請為所有玩家各選擇兩張手牌！'); return; }
    const known=validateCommunity(); if(known===null) return;
    setCalculatingState(true);
    setTimeout(()=>{
        try {
            const {method,results}=calculateEquityAnalysis(players.map(p=>p.cards),known);
            players.forEach((player,idx)=>{
                const el=document.getElementById(`result-${player.id}`); if(!el) return;
                const r=results[idx];
                el.innerHTML=`
                    <div class="result-bar-wrap"><div class="result-bar" style="width:${Math.max(r.win,1).toFixed(1)}%"></div></div>
                    <div class="result-numbers">
                        <span class="result-win">勝率 <strong>${r.win.toFixed(1)}%</strong></span>
                        <span class="result-tie">平局 ${r.tie.toFixed(1)}%</span>
                    </div>`;
            });
            document.getElementById('method-note').textContent=`計算方式：${method}`;
            document.getElementById('results-footer').style.display='';
        } catch(e){ showError('計算錯誤：'+e.message); }
        finally { setCalculatingState(false); }
    },10);
}

function setCalculatingState(on){
    const btn=document.getElementById('calculate-btn');
    btn.textContent=on?'計算中...':'計算勝率';
    btn.disabled=on;
}

function updateWinBar(win){
    const el=document.getElementById('win-bar-pct'); if(!el) return;
    if(win===null){ el.textContent='—'; el.className=''; return; }
    el.textContent=win.toFixed(1)+'%';
    el.className=win>=60?'':'pct-warn'+(win<40?' pct-danger':'');
}
function rotatePosition(){
    const total=1+opponents.length;
    const order=POSITION_SETS[Math.min(total,8)];
    if(!order) return;
    const myIdx=order.indexOf(myPosition);
    if(myIdx===-1) return;
    myPosition=order[(myIdx+1)%order.length];
    autoFillPositions();
}
function newHand(){
    rotatePosition();
    liveStep=2;
    liveCards=[null,null];
    userStages=STAGE_NAMES.map(()=>({action:null,amount:''}));
    communityCards=[null,null,null,null,null];
    opponents.forEach(opp=>{ opp.stages=STAGE_NAMES.map(()=>({action:null,amount:''})); });
    resetFlowState();
    clearResults();
    updateWinBar(null);
    renderLiveMode();
    renderCommunity();
    setTimeout(()=>{ document.querySelector('.my-cards')?.scrollIntoView({behavior:'smooth',block:'center'}); },80);
}
function resetAll(){
    liveCards=[null,null]; myPosition='BTN'; bigBlind=20;
    userStages=STAGE_NAMES.map(()=>({action:null,amount:''}));
    opponents=[]; oppIdCtr=0;
    players=[]; communityCards=[null,null,null,null,null]; pidCounter=0;
    liveStep=1;
    resetFlowState();
    clearResults();
    addOpponent();
    if(currentMode==='analysis'){ addPlayer(); addPlayer(); renderPlayers(); }
    else renderLiveMode();
    renderCommunity();
}

// ============================================================
// Initialization
// ============================================================
document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('.mode-tab').forEach(btn=>btn.addEventListener('click',()=>setMode(btn.dataset.mode)));
    addOpponent();
    addPlayer(); addPlayer();
    renderCommunity();
    setMode('live');

    document.querySelectorAll('.suit-btn').forEach(btn=>{
        btn.addEventListener('click',()=>{
            pickerSuit=parseInt(btn.dataset.suit);
            document.querySelectorAll('.suit-btn').forEach(b=>b.classList.toggle('active',b===btn));
            renderPickerRanks();
        });
    });
    document.getElementById('calculate-btn').addEventListener('click',calculate);
    document.getElementById('add-player-btn').addEventListener('click',addPlayer);
    document.getElementById('reset-btn-top').addEventListener('click',resetAll);
    document.querySelector('.btn-clear').addEventListener('click',clearCard);
    document.querySelector('.btn-cancel').addEventListener('click',closePicker);
    document.getElementById('card-picker').addEventListener('click',e=>{ if(e.target.id==='card-picker') closePicker(); });
    document.getElementById('numpad-overlay').addEventListener('click',e=>{ if(e.target.id==='numpad-overlay') cancelNumpad(); });
    document.addEventListener('keydown',e=>{
        if(!document.getElementById('numpad-overlay').classList.contains('open')) return;
        if(e.key>='0'&&e.key<='9') numpadPress(e.key);
        else if(e.key==='Backspace') numpadBackspace();
        else if(e.key==='Enter') numpadConfirm();
        else if(e.key==='Escape') cancelNumpad();
    });
});
