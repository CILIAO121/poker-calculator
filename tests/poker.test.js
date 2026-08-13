// poker.js 單元測試（node:test，零外部依賴）
// 執行：node --test tests/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const { loadPoker, plain } = require('./load-poker');

// 牌的編碼：card = rank*4 + suit（rank 0..12 對應 2..A；suit 0♠ 1♥ 2♦ 3♣）
const C = (rank, suit) => rank * 4 + suit;
// 點數索引速查：2=0 3=1 4=2 5=3 6=4 7=5 8=6 9=7 T=8 J=9 Q=10 K=11 A=12

// 建立四階段行動的簡寫：字串=行動名、null=尚未行動、數字=加注該金額
const stages = (...acts) => acts.map(a =>
    a === null || typeof a === 'string' ? { action: a, amount: '' } : { action: 'raise', amount: String(a) }
);

// ============================================================
// 牌型評估 evaluateHand5
// ============================================================
describe('evaluateHand5：牌型判定', () => {
    const p = loadPoker();
    const ev = (cards) => plain(p.call('evaluateHand5', cards));

    test('皇家同花順判定為同花順、以 A 為高牌', () => {
        assert.deepStrictEqual(ev([C(12,0), C(11,0), C(10,0), C(9,0), C(8,0)]), [8, 12]);
    });
    test('A-2-3-4-5 輪子順的高牌是 5（不是 A）', () => {
        assert.deepStrictEqual(ev([C(12,0), C(0,1), C(1,2), C(2,3), C(3,0)]), [4, 3]);
    });
    test('同花的 A-2-3-4-5 判定為同花順且高牌是 5', () => {
        assert.deepStrictEqual(ev([C(12,0), C(0,0), C(1,0), C(2,0), C(3,0)]), [8, 3]);
    });
    test('四條帶出四條點數與踢腳牌', () => {
        assert.deepStrictEqual(ev([C(7,0), C(7,1), C(7,2), C(7,3), C(12,0)]), [7, 7, 12]);
    });
    test('葫蘆以三條點數優先、對子其次', () => {
        assert.deepStrictEqual(ev([C(11,0), C(11,1), C(11,2), C(0,0), C(0,1)]), [6, 11, 0]);
    });
    test('同花帶出由大到小的全部點數', () => {
        assert.deepStrictEqual(ev([C(0,0), C(2,0), C(4,0), C(6,0), C(9,0)]), [5, 9, 6, 4, 2, 0]);
    });
    test('混花順子判定為順子', () => {
        assert.deepStrictEqual(ev([C(4,1), C(5,2), C(6,3), C(7,0), C(8,1)]), [4, 8]);
    });
    test('三條帶出兩張踢腳牌', () => {
        assert.deepStrictEqual(ev([C(3,0), C(3,1), C(3,2), C(12,0), C(11,0)]), [3, 3, 12, 11]);
    });
    test('兩對以大對優先並帶出踢腳牌', () => {
        assert.deepStrictEqual(ev([C(12,0), C(12,1), C(11,0), C(11,1), C(10,2)]), [2, 12, 11, 10]);
    });
    test('一對帶出三張踢腳牌', () => {
        assert.deepStrictEqual(ev([C(0,0), C(0,1), C(12,0), C(11,0), C(10,2)]), [1, 0, 12, 11, 10]);
    });
    test('高牌帶出全部點數', () => {
        assert.deepStrictEqual(ev([C(12,0), C(11,1), C(10,2), C(9,3), C(7,0)]), [0, 12, 11, 10, 9, 7]);
    });
});

describe('compareScores：牌力比較', () => {
    const p = loadPoker();
    test('葫蘆勝過同花', () => {
        assert.strictEqual(p.call('compareScores', [6, 11, 0], [5, 12, 10, 8, 6, 4]), 1);
    });
    test('同牌型比較踢腳牌', () => {
        assert.strictEqual(p.call('compareScores', [1, 0, 12, 11, 10], [1, 0, 12, 11, 9]), 1);
    });
    test('完全相同的牌力為平手', () => {
        assert.strictEqual(p.call('compareScores', [2, 12, 11, 10], [2, 12, 11, 10]), 0);
    });
});

describe('bestScore：七張選五', () => {
    const p = loadPoker();
    test('七張牌中找出皇家同花順', () => {
        const seven = [C(12,0), C(11,0), C(10,0), C(9,0), C(8,0), C(0,1), C(5,2)];
        assert.deepStrictEqual(plain(p.call('bestScore', seven)), [8, 12]);
    });
});

// ============================================================
// 金額淨化 sanitizeAmount
// ============================================================
describe('sanitizeAmount：金額淨化', () => {
    const p = loadPoker();
    const s = (v) => p.call('sanitizeAmount', v);
    test('空字串、null、非數字一律視為 0', () => {
        assert.strictEqual(s(''), 0);
        assert.strictEqual(s(null), 0);
        assert.strictEqual(s('abc'), 0);
    });
    test('負數與 0 視為 0', () => {
        assert.strictEqual(s('-1'), 0);
        assert.strictEqual(s('0'), 0);
    });
    test('Infinity（1e400）視為 0', () => {
        assert.strictEqual(s('1e400'), 0);
    });
    test('正常數字原樣通過，數字開頭的字串取數字部分', () => {
        assert.strictEqual(s('50'), 50);
        assert.strictEqual(s('50abc'), 50);
    });
});

// ============================================================
// 範圍推測 getOpponentRange
// ============================================================
describe('getOpponentRange：依加注倍數與位置推測範圍', () => {
    const p = loadPoker();
    const g = (pos, bet, bb) => p.call('getOpponentRange', pos, bet, bb);

    test('一般開牌倍數（2~8x）依位置決定：BTN 為 wide', () => {
        assert.strictEqual(g('BTN', 50, 20), 'wide');
    });
    test('一般開牌倍數（2~8x）依位置決定：UTG 為 strong', () => {
        assert.strictEqual(g('UTG', 60, 20), 'strong');
    });
    test('未知位置的一般開牌倍數視為 medium', () => {
        assert.strictEqual(g('unknown', 60, 20), 'medium');
    });
    test('超過 8 倍大盲視為 strong', () => {
        assert.strictEqual(g('BTN', 200, 20), 'strong');
    });
    test('超過 15 倍大盲視為 premium', () => {
        assert.strictEqual(g('BTN', 400, 20), 'premium');
    });
    test('1~2 倍大盲視為 wide', () => {
        assert.strictEqual(g('BTN', 30, 20), 'wide');
    });
    test('不足 1 倍大盲視為 random', () => {
        assert.strictEqual(g('BTN', 10, 20), 'random');
    });
    test('金額為 0 或無效時視為 random', () => {
        assert.strictEqual(g('BTN', 0, 20), 'random');
        assert.strictEqual(g('BTN', 'abc', 20), 'random');
    });
});

// ============================================================
// 底池計算 calcPot（Bug 1 回歸測試在此）
// ============================================================
describe('calcPot：底池計算', () => {
    function setupPot(p, { bb, myPos, my, opps }) {
        p.set('bigBlind', bb);
        p.set('myPosition', myPos);
        p.set('userStages', my);
        p.set('opponents', opps.map((o, i) => ({
            id: i + 1, position: o.pos, rangeKey: 'auto', stages: o.stages,
        })));
    }

    test('無人加注、全員 limp 時，每位跟注者投入 1 BB（Bug 1 回歸）', () => {
        const p = loadPoker();
        // 4 人桌全 limp：CO 跟、BTN（我）跟、SB 補半盲、BB 過牌 → 底池應為 4 BB = 80
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 'check', 'check', 'check'),
            opps: [
                { pos: 'SB', stages: stages('call', 'check', 'check', 'check') },
                { pos: 'BB', stages: stages('check', 'check', 'check', 'check') },
                { pos: 'CO', stages: stages('call', 'check', 'check', 'check') },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 80);
    });

    test('SB limp 只需補足半個大盲（Bug 1 回歸）', () => {
        const p = loadPoker();
        // 3 人桌全 limp → 底池應為 3 BB = 60（SB 只加 10）
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 'check', 'check', 'check'),
            opps: [
                { pos: 'SB', stages: stages('call', 'check', 'check', 'check') },
                { pos: 'BB', stages: stages('check', 'check', 'check', 'check') },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 60);
    });

    test('翻牌前有人加注時，跟注者跟到最大加注額並扣除已投入盲注', () => {
        const p = loadPoker();
        // 我 BTN 加注到 60，SB 棄牌，BB 跟注 → 盲注 30 + 我 60 + BB 補 40 = 130
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages(60, 'check', 'check', 'check'),
            opps: [
                { pos: 'SB', stages: stages('fold', 'fold', 'fold', 'fold') },
                { pos: 'BB', stages: stages('call', 'check', 'check', 'check') },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 130);
    });

    test('翻牌後無人下注時，跟注視同過牌、投入 0', () => {
        const p = loadPoker();
        // 2 人桌：翻牌前我 limp（+20），翻牌圈雙方都沒下注 → 底池停在 50
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 'check', 'check', 'check'),
            opps: [
                { pos: 'BB', stages: stages('check', 'call', 'check', 'check') },
            ],
        });
        // 初始盲注 max(20, 10+20)=30 + 我 limp 20 → 50，翻牌圈不再增加
        assert.strictEqual(p.call('calcPot').finalPot, 50);
    });

    test('尚未行動（action=null）不計入底池，開局只有盲注', () => {
        const p = loadPoker();
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages(null, null, null, null),
            opps: [
                { pos: 'SB', stages: stages(null, null, null, null) },
                { pos: 'BB', stages: stages(null, null, null, null) },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 30);
    });

    test('加注金額為負數或 Infinity 時視為 0，底池不受污染', () => {
        const p = loadPoker();
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: [{ action: 'raise', amount: '-50' }, { action: 'raise', amount: '1e400' },
                 { action: null, amount: '' }, { action: null, amount: '' }],
            opps: [
                { pos: 'BB', stages: stages(null, null, null, null) },
            ],
        });
        // 兩筆異常加注都計 0 → 底池只剩初始盲注 30
        assert.strictEqual(p.call('calcPot').finalPot, 30);
    });

    test('翻牌前低於 1 BB 的加注以 1 BB 計', () => {
        const p = loadPoker();
        // 我 BTN 加注輸入 5（低於 BB 20）→ 以 20 計；BB 跟注補 0 → 底池 30+20 = 50
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages(5, null, null, null),
            opps: [
                { pos: 'BB', stages: stages('call', null, null, null) },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 50);
    });

    test('翻牌後加注與跟注都計入底池', () => {
        const p = loadPoker();
        // 2 人桌：翻牌前我 limp（+20）→ 30+20=50；翻牌圈我下 100、BB 跟 100 → 250
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 100, 'check', 'check'),
            opps: [
                { pos: 'BB', stages: stages('check', 'call', 'check', 'check') },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 250);
    });
});

// ============================================================
// 行動流程（Bug 2 回歸測試在此）
// ============================================================
describe('行動流程：嚴格依順序輸入', () => {
    // 建立 3 人桌流程：我 BTN、對手1 SB、對手2 BB。
    // 翻牌前從 BB 下一位開始 → 行動順序為 我(BTN) → 對手1(SB) → 對手2(BB)
    function setupFlow() {
        const p = loadPoker();
        p.set('bigBlind', 20);
        p.set('myPosition', 'BTN');
        p.set('liveStep', 2);
        p.set('userStages', stages('check', 'check', 'check', 'check'));
        p.set('opponents', [
            { id: 1, position: 'SB', rangeKey: 'auto', stages: stages('check', 'check', 'check', 'check') },
            { id: 2, position: 'BB', rangeKey: 'auto', stages: stages('check', 'check', 'check', 'check') },
        ]);
        p.run('startFlow()');
        return p;
    }

    test('翻牌前從 BB 下一位（BTN）開始行動', () => {
        const p = setupFlow();
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
    });

    test('輪到自己時點行動會生效並推進到下一位', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'call')");
        assert.strictEqual(plain(p.get('userStages'))[0].action, 'call');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1');
    });

    test('非輪到的對手點「棄牌」應被忽略、不改變任何狀態（Bug 2 回歸）', () => {
        const p = setupFlow();
        // 現在輪到我，直接去點對手2（BB）的棄牌
        p.run("onOppAction(2,0,'fold')");
        assert.strictEqual(plain(p.get('opponents'))[1].stages[0].action, 'check', '行動不應被記錄');
        assert.strictEqual(p.get('flowFolded').size, 0, '不應加入棄牌集合');
        assert.strictEqual(p.get('flowCurrentKey'), 'user', '行動順序不應被推進');
    });

    test('非輪到的對手點其他行動（跟注）也應被忽略（Bug 2 回歸）', () => {
        const p = setupFlow();
        p.run("onOppAction(1,0,'call')");
        assert.strictEqual(plain(p.get('opponents'))[0].stages[0].action, 'check');
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
    });

    test('點擊非當前階段的行動格應被忽略（Bug 2 回歸）', () => {
        const p = setupFlow();
        // 現在是翻牌前（階段 0），去點自己 Flop（階段 1）的跟注
        p.run("onUserAction(1,'call')");
        assert.strictEqual(plain(p.get('userStages'))[1].action, 'check');
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
    });

    test('流程尚未開始（還沒選手牌）時，點行動應被忽略（Bug 2 回歸）', () => {
        const p = loadPoker();
        p.set('myPosition', 'BTN');
        p.set('userStages', stages('check', 'check', 'check', 'check'));
        p.set('opponents', [
            { id: 1, position: 'BB', rangeKey: 'auto', stages: stages('check', 'check', 'check', 'check') },
        ]);
        // 不呼叫 startFlow()，flowStage 仍為 -1
        p.run("onUserAction(0,'call')");
        assert.strictEqual(plain(p.get('userStages'))[0].action, 'check');
    });

    test('輪到對手時點棄牌會正確同步：加入棄牌集合並輪到下一位', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'call')");   // 我 → 輪到對手1
        p.run("onOppAction(1,0,'fold')");  // 對手1 棄牌
        assert.strictEqual(p.get('flowFolded').has('opp-1'), true);
        assert.strictEqual(plain(p.get('opponents'))[0].stages[0].action, 'fold');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
    });

    test('新開局時，我與對手的預設狀態都是「尚未行動」', () => {
        const p = loadPoker();
        p.run('addOpponent()');
        assert.deepStrictEqual(plain(p.get('userStages')).map(s => s.action), [null, null, null, null]);
        assert.deepStrictEqual(plain(p.get('opponents'))[0].stages.map(s => s.action), [null, null, null, null]);
    });

    test('取消數字鍵盤時，行動回退成開啟前的狀態（未行動）', () => {
        const p = setupFlow();
        p.set('userStages', stages(null, null, null, null)); // 尚未行動
        p.run("onUserAction(0,'raise')");   // 開啟數字鍵盤
        p.run('cancelNumpad()');            // 點外側／Esc 取消
        assert.strictEqual(plain(p.get('userStages'))[0].action, null, '行動應回退為未行動');
        assert.strictEqual(p.get('flowCurrentKey'), 'user', '仍輪到自己');
    });

    test('取消數字鍵盤時，回退到先前已確定的行動（re-raise 情境）', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'call')");    // 我跟注 → 輪到對手1
        p.run("onOppAction(1,0,'raise')");
        p.run("numpadPress('6'); numpadPress('0'); numpadConfirm()"); // 對手1 加注 60
        p.run("onOppAction(2,0,'fold')");   // 對手2 棄牌 → 重新輪到我
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
        p.run("onUserAction(0,'raise')");   // 我想 re-raise，又反悔取消
        p.run('cancelNumpad()');
        assert.strictEqual(plain(p.get('userStages'))[0].action, 'call', '應回退到先前的跟注');
        assert.strictEqual(p.get('flowCurrentKey'), 'user', '仍輪到自己');
    });

    test('數字鍵盤拒絕低於 1 BB 的加注，重新輸入合法金額後才推進', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'raise')");
        p.run("numpadPress('5'); numpadConfirm()");  // 5 < BB 20 → 拒絕
        assert.strictEqual(p.get('flowCurrentKey'), 'user', '不合法金額不應推進流程');
        assert.strictEqual(plain(p.get('userStages'))[0].amount, '', '不合法金額不應寫入');
        assert.strictEqual(p.run('numpadTarget!==null'), true, '拒絕後鍵盤應保持開啟');
        assert.strictEqual(plain(p.get('userStages'))[0].action, 'raise', '拒絕後行動維持加注（等重輸或取消）');
        p.run("numpadPress('0'); numpadConfirm()");  // 補成 50 → 通過
        assert.strictEqual(plain(p.get('userStages'))[0].amount, '50');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1', '合法金額確認後推進到下一位');
    });

    test('對手側取消數字鍵盤：行動回退、仍輪到該對手、範圍徽章不殘留', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'call')");    // 我跟注 → 輪到對手1
        p.run("onOppAction(1,0,'raise')");  // 對手1 點加注（開鍵盤）
        p.run('cancelNumpad()');            // 取消
        assert.strictEqual(plain(p.get('opponents'))[0].stages[0].action, 'check', '應回退為開啟前的狀態');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1', '仍輪到對手1');
        assert.strictEqual(p.run('numpadTarget===null'), true, '鍵盤已關閉');
    });

    test('唯讀金額欄位：非輪到者點擊不會開啟數字鍵盤', () => {
        const p = setupFlow();
        // 現在輪到我，點對手1 的金額欄位
        p.run('onOppAmountClick(1,0)');
        assert.strictEqual(p.run('numpadTarget===null'), true, '不應開啟鍵盤');
        // 輪到自己但行動不是加注時，點自己的金額欄位也不開
        p.run('onUserAmountClick(0)');
        assert.strictEqual(p.run('numpadTarget===null'), true, '非加注狀態不應開啟鍵盤');
    });

    test('唯讀金額欄位：re-raise 輪回自己時點擊可重開鍵盤修改金額', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'raise')");
        p.run("numpadPress('4'); numpadPress('0'); numpadConfirm()"); // 我加注 40 → 輪到對手1
        p.run("onOppAction(1,0,'raise')");
        p.run("numpadPress('9'); numpadPress('9'); numpadConfirm()"); // 對手1 re-raise 99 → 輪到對手2
        p.run("onOppAction(2,0,'fold')");   // 對手2 棄牌 → 重新輪到我
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
        p.run('onUserAmountClick(0)');      // 點自己的金額欄位
        assert.strictEqual(p.run('numpadTarget!==null'), true, '輪到自己且為加注時應可重開鍵盤');
        p.run("numpadPress('2'); numpadPress('0'); numpadPress('0'); numpadConfirm()"); // 改成 200
        assert.strictEqual(plain(p.get('userStages'))[0].amount, '200');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1', 're-raise 後輪回對手1');
    });

    test('有人加注後，先前已行動者要重新排入隊列', () => {
        const p = setupFlow();
        p.run("onUserAction(0,'call')");           // 我跟注 → 輪到對手1
        p.run("onOppAction(1,0,'raise')");          // 對手1 點加注（開啟數字鍵盤）
        p.run("numpadPress('6'); numpadPress('0'); numpadConfirm()"); // 輸入 60 確認
        // 對手1 加注後 → 輪到對手2，之後我要重新行動
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
        p.run("onOppAction(2,0,'fold')");           // 對手2 棄牌
        assert.strictEqual(p.get('flowCurrentKey'), 'user', '加注後我需要重新行動');
    });
});
