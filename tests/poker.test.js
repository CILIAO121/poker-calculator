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
        // 2 人桌（HU）：BTN 即小盲。翻牌前我 limp 補到 1 BB，翻牌圈雙方都沒下注 → 底池停在 2 BB
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 'check', 'check', 'check'),
            opps: [
                { pos: 'BB', stages: stages('check', 'call', 'check', 'check') },
            ],
        });
        // 盲注 10+20=30 + 我補足 10 → 40，翻牌圈不再增加
        assert.strictEqual(p.call('calcPot').finalPot, 40);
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
        // 2 人桌（HU）：我 BTN 加注輸入 5（低於 BB 20）→ 以 20 計、扣掉小盲 10；BB 跟注補 0 → 40
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages(5, null, null, null),
            opps: [
                { pos: 'BB', stages: stages('call', null, null, null) },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 40);
    });

    test('翻牌後加注與跟注都計入底池', () => {
        const p = loadPoker();
        // 2 人桌（HU）：翻牌前我 limp 補足到 1 BB → 40；翻牌圈我下 100、BB 跟 100 → 240
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', 100, 'check', 'check'),
            opps: [
                { pos: 'BB', stages: stages('check', 'call', 'check', 'check') },
            ],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 240);
    });

    test('Heads-up：BTN 即小盲，limp 底池為 2 BB、加注跟注雙方投入相等', () => {
        const p = loadPoker();
        // limp：雙方各投入 20 → 40（修正前會多算半個大盲成 50）
        setupPot(p, {
            bb: 20, myPos: 'BTN',
            my: stages('call', null, null, null),
            opps: [{ pos: 'BB', stages: stages('check', null, null, null) }],
        });
        assert.strictEqual(p.call('calcPot').finalPot, 40);
        // 加注 60 + 跟注：雙方各投入 60 → 120
        const p2 = loadPoker();
        setupPot(p2, {
            bb: 20, myPos: 'BTN',
            my: stages(60, null, null, null),
            opps: [{ pos: 'BB', stages: stages('call', null, null, null) }],
        });
        assert.strictEqual(p2.call('calcPot').finalPot, 120);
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

// ============================================================
// 合法行動規則（依撲克規則限制可用行動）
// ============================================================
describe('合法行動規則', () => {
    // 3 人桌：我 BTN、對手1 SB、對手2 BB，全員初始為「尚未行動」
    // 翻牌前順序：我(BTN) → 對手1(SB) → 對手2(BB)；翻牌後：對手1(SB) → 對手2(BB) → 我(BTN)
    function setupLegal() {
        const p = loadPoker();
        p.set('bigBlind', 20);
        p.set('myPosition', 'BTN');
        p.set('liveStep', 2);
        p.set('userStages', stages(null, null, null, null));
        p.set('opponents', [
            { id: 1, position: 'SB', rangeKey: 'auto', stages: stages(null, null, null, null) },
            { id: 2, position: 'BB', rangeKey: 'auto', stages: stages(null, null, null, null) },
        ]);
        p.run('startFlow()');
        return p;
    }
    // 走完翻牌前（全 limp），進入等待 Flop 公牌的狀態後開啟下一輪
    function advanceToFlop(p) {
        p.run("onUserAction(0,'call')");
        p.run("onOppAction(1,0,'call')");
        p.run("onOppAction(2,0,'check')");
        p.run('onContinueRound()');
    }

    test('翻牌前非大盲位面對盲注：不能過牌、可以跟注（limp）', () => {
        const p = setupLegal();
        const la = plain(p.call('legalActions', 'user'));
        assert.deepStrictEqual(la, { fold: true, check: false, call: true, raise: true });
        p.run("onUserAction(0,'check')");   // 點過牌應被擋下
        assert.strictEqual(plain(p.get('userStages'))[0].action, null);
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
    });

    test('翻牌前無人加注輪到大盲：不能跟注（沒有注可跟）、可以過牌', () => {
        const p = setupLegal();
        p.run("onUserAction(0,'call')");
        p.run("onOppAction(1,0,'call')");   // SB 補半盲 → 輪到 BB
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
        p.run("onOppAction(2,0,'call')");   // BB 點跟注應被擋下
        assert.strictEqual(plain(p.get('opponents'))[1].stages[0].action, null);
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
        p.run("onOppAction(2,0,'check')");  // 過牌可行 → 翻牌前結束、等待公牌
        assert.strictEqual(p.get('flowPendingCommunity'), 'flop');
    });

    test('翻牌前面對加注：不能過牌、可以跟注', () => {
        const p = setupLegal();
        p.run("onUserAction(0,'raise')");
        p.run("numpadPress('6'); numpadPress('0'); numpadConfirm()"); // 我加注 60
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1');
        p.run("onOppAction(1,0,'check')");  // 面對加注點過牌應被擋下
        assert.strictEqual(plain(p.get('opponents'))[0].stages[0].action, null);
        p.run("onOppAction(1,0,'call')");   // 跟注可行
        assert.strictEqual(plain(p.get('opponents'))[0].stages[0].action, 'call');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
    });

    test('翻牌後本回合無人下注：首位行動者不能跟注（回報問題回歸）', () => {
        const p = setupLegal();
        advanceToFlop(p);
        assert.strictEqual(p.get('flowStage'), 1);
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1', '翻牌後由 SB 先行動');
        p.run("onOppAction(1,1,'call')");   // 沒有注可跟，應被擋下
        assert.strictEqual(plain(p.get('opponents'))[0].stages[1].action, null);
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1');
        p.run("onOppAction(1,1,'check')");  // 過牌可行
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-2');
    });

    test('翻牌後有人下注：不能過牌、可以跟注', () => {
        const p = setupLegal();
        advanceToFlop(p);
        p.run("onOppAction(1,1,'check')");  // SB 過牌 → 輪到 BB
        p.run("onOppAction(2,1,'raise')");
        p.run("numpadPress('6'); numpadPress('0'); numpadConfirm()"); // BB 下注 60 → 輪到我
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
        p.run("onUserAction(1,'check')");   // 面對下注點過牌應被擋下
        assert.strictEqual(plain(p.get('userStages'))[1].action, null);
        p.run("onUserAction(1,'call')");    // 跟注可行 → SB 被重新排入
        assert.strictEqual(plain(p.get('userStages'))[1].action, 'call');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1');
    });

    test('自己的加注不算「面對下注」，別人的加注才算', () => {
        const p = setupLegal();
        p.run('flowStage=1');
        p.run("userStages[1]={action:'raise',amount:'60'}");
        // 對加注者本人：本回合沒有「別人的」注 → 仍可過牌、不能跟注
        assert.deepStrictEqual(plain(p.call('legalActions', 'user')),
            { fold: true, check: true, call: false, raise: true });
        // 對其他人：面對我的下注 → 不能過牌、可以跟注
        assert.deepStrictEqual(plain(p.call('legalActions', 'opp-1')),
            { fold: true, check: false, call: true, raise: true });
    });

    test('多次 re-raise 後，最早的加注者輪回時仍面對下注', () => {
        const p = setupLegal();
        p.run("onUserAction(0,'raise')");
        p.run("numpadPress('4'); numpadPress('0'); numpadConfirm()");   // 我加注 40
        p.run("onOppAction(1,0,'raise')");
        p.run("numpadPress('9'); numpadPress('9'); numpadConfirm()");   // 對手1 re-raise 99
        p.run("onOppAction(2,0,'fold')");                               // 對手2 棄牌 → 輪回我
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
        // 我面對對手1 的 re-raise：不能過牌、可以跟注或再加注
        assert.deepStrictEqual(plain(p.call('legalActions', 'user')),
            { fold: true, check: false, call: true, raise: true });
    });

    test('加注者被 re-raise 後棄牌（action 被覆寫），後手仍判定面對下注', () => {
        // 4 人桌：對手3(CO) 先加注 → 我 re-raise → 對手3 輪回棄牌 → 檢查再後面的人
        const p = loadPoker();
        p.set('bigBlind', 20);
        p.set('myPosition', 'BTN');
        p.set('liveStep', 2);
        p.set('userStages', stages(null, null, null, null));
        p.set('opponents', [
            { id: 1, position: 'SB', rangeKey: 'auto', stages: stages(null, null, null, null) },
            { id: 2, position: 'BB', rangeKey: 'auto', stages: stages(null, null, null, null) },
            { id: 3, position: 'CO', rangeKey: 'auto', stages: stages(null, null, null, null) },
        ]);
        p.run('startFlow()');
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-3', '4 人桌翻牌前由 CO 先行動');
        p.run("onOppAction(3,0,'raise')");
        p.run("numpadPress('4'); numpadPress('0'); numpadConfirm()");   // CO 加注 40
        p.run("onUserAction(0,'call')");                                // 我跟注
        p.run("onOppAction(1,0,'raise')");
        p.run("numpadPress('9'); numpadPress('9'); numpadConfirm()");   // SB re-raise 99
        p.run("onOppAction(2,0,'fold')");                               // BB 棄牌
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-3');
        p.run("onOppAction(3,0,'fold')");   // CO 棄牌：自己的 raise 被覆寫成 fold
        // 輪回我：SB 的 re-raise 仍在 → 仍判定面對下注
        assert.strictEqual(p.get('flowCurrentKey'), 'user');
        assert.deepStrictEqual(plain(p.call('legalActions', 'user')),
            { fold: true, check: false, call: true, raise: true });
    });
});

// ============================================================
// Heads-up（2 人桌）流程與 DOM 副作用
// ============================================================
describe('Heads-up 流程與 DOM 副作用', () => {
    // 2 人桌：我 BTN（即小盲）、對手1 BB
    function setupHU() {
        const p = loadPoker();
        p.set('bigBlind', 20);
        p.set('myPosition', 'BTN');
        p.set('liveStep', 2);
        p.set('userStages', stages(null, null, null, null));
        p.set('opponents', [
            { id: 1, position: 'BB', rangeKey: 'auto', stages: stages(null, null, null, null) },
        ]);
        p.run('startFlow()');
        return p;
    }

    test('HU 翻牌前由 BTN 先行動且不能過牌；BB 無人加注不能跟注', () => {
        const p = setupHU();
        assert.strictEqual(p.get('flowCurrentKey'), 'user', 'HU 翻牌前 BTN（小盲）先行動');
        assert.deepStrictEqual(plain(p.call('legalActions', 'user')),
            { fold: true, check: false, call: true, raise: true });
        p.run("onUserAction(0,'call')");    // 我 limp
        assert.deepStrictEqual(plain(p.call('legalActions', 'opp-1')),
            { fold: true, check: true, call: false, raise: true });
    });

    test('HU 翻牌後由 BB 先行動（修正前錯誤地由 BTN 先動）', () => {
        const p = setupHU();
        p.run("onUserAction(0,'call')");
        p.run("onOppAction(1,0,'check')");  // 翻牌前結束 → 等待公牌
        p.run('onContinueRound()');
        assert.strictEqual(p.get('flowStage'), 1);
        assert.strictEqual(p.get('flowCurrentKey'), 'opp-1', 'HU 翻牌後 BB 先行動');
    });

    test('按鈕可用性：只有當前行動者的合法行動可點，其他人整排變灰', () => {
        const p = setupHU();
        // 輪到我（BTN）：跟注/加注/棄牌可點、過牌變灰
        assert.strictEqual(p.el('uact-0-call').disabled, false);
        assert.strictEqual(p.el('uact-0-raise').disabled, false);
        assert.strictEqual(p.el('uact-0-fold').disabled, false);
        assert.strictEqual(p.el('uact-0-check').disabled, true);
        // 沒輪到的對手整排變灰
        ['fold', 'check', 'call', 'raise'].forEach(a =>
            assert.strictEqual(p.el(`oact-1-0-${a}`).disabled, true, `對手的 ${a} 應變灰`));
        // 我行動後輪到對手：換對手的合法行動可點、我整排變灰
        p.run("onUserAction(0,'call')");
        assert.strictEqual(p.el('oact-1-0-check').disabled, false);
        assert.strictEqual(p.el('oact-1-0-call').disabled, true);
        assert.strictEqual(p.el('uact-0-call').disabled, true);
    });

    test('階段推進後，上一階段的按鈕不殘留可點狀態', () => {
        const p = setupHU();
        p.run("onUserAction(0,'call')");
        p.run("onOppAction(1,0,'check')");
        p.run('onContinueRound()');         // 進入 Flop，BB 先行動
        // 上一階段（翻牌前）與非當前行動者全部變灰，只有 BB 的 Flop 合法行動可點
        assert.strictEqual(p.el('uact-0-call').disabled, true, '翻牌前的按鈕應變灰');
        assert.strictEqual(p.el('oact-1-1-check').disabled, false);
        assert.strictEqual(p.el('oact-1-1-call').disabled, true, '無人下注不能跟注');
    });

    test('數字鍵盤拒絕時面板內提示顯示原因、輸入後恢復', () => {
        const p = setupHU();
        p.run("onUserAction(0,'raise')");
        p.run("numpadPress('5'); numpadConfirm()");  // 5 < BB 20 → 拒絕
        assert.match(p.el('numpad-hint').textContent, /不得低於 1 BB/);
        assert.strictEqual(p.el('numpad-display').classList.contains('numpad-error'), true);
        p.run("numpadPress('0')");                   // 繼續輸入 → 提示清空
        assert.strictEqual(p.el('numpad-hint').textContent, '');
        assert.strictEqual(p.el('numpad-display').classList.contains('numpad-error'), false);
    });

    test('牌局中按「重置」後流程狀態歸零，新牌局可正常啟動（M1 回歸）', () => {
        const p = setupHU();
        p.run("onUserAction(0,'call')");    // 牌局進行中
        p.run('resetAll()');
        assert.strictEqual(p.get('flowStage'), -1, '流程應回到未開始');
        assert.strictEqual(p.get('flowCurrentKey'), null);
        assert.strictEqual(p.get('flowFolded').size, 0);
        assert.strictEqual(p.get('flowPendingCommunity'), null);
        // selectCard 只在 flowStage===-1 時啟動流程——重置後必須能重新啟動
        p.run('startFlow()');
        assert.strictEqual(p.get('flowStage'), 0);
    });

    test('設定頁按「計算勝率」被擋下並顯示提示（位置組合尚未定型）', () => {
        const p = loadPoker();
        p.set('liveStep', 1);
        p.set('liveCards', [0, 5]);
        p.run('calculate()');
        assert.match(p.el('error-msg').textContent, /下一步/, '應提示先進入牌局');
        assert.notStrictEqual(p.el('calculate-btn').textContent, '計算中...', '不應進入計算');
    });

    test('重置時開著的數字鍵盤與選牌面板會一併關閉', () => {
        const p = setupHU();
        p.run("onUserAction(0,'raise')");   // 開啟數字鍵盤
        assert.strictEqual(p.el('numpad-overlay').classList.contains('open'), true);
        p.run('newHand()');
        assert.strictEqual(p.el('numpad-overlay').classList.contains('open'), false, '鍵盤應關閉');
        assert.strictEqual(p.run('numpadTarget===null'), true);
        p.run("openPicker('live',0,0)");    // 開啟選牌面板
        assert.strictEqual(p.el('card-picker').classList.contains('open'), true);
        p.run('resetAll()');
        assert.strictEqual(p.el('card-picker').classList.contains('open'), false, '選牌面板應關閉');
        assert.strictEqual(p.run('pickerTarget===null'), true);
    });

    test('設定頁變更人數時流程狀態歸零，避免隊列殘留指向已移除的對手', () => {
        const p = setupHU();
        p.run("onUserAction(0,'call')");    // 牌局進行中（流程指向對手1）
        p.run('onSetupPlayers(4)');          // 改成 4 人桌
        assert.strictEqual(p.get('flowStage'), -1, '變更人數應重置流程');
        assert.strictEqual(p.get('flowCurrentKey'), null);
        assert.strictEqual(plain(p.get('opponents')).length, 3);
    });

    test('設定頁變更自己的位置時流程狀態歸零（這手作廢）', () => {
        const p = setupHU();
        p.run("onUserAction(0,'call')");     // 牌局進行中
        p.run("onSetupPosition('BB')");      // 中途改位置
        assert.strictEqual(p.get('flowStage'), -1, '變更位置應重置流程');
        assert.strictEqual(p.get('myPosition'), 'BB');
        // 點同一個位置不應誤殺牌局
        const p2 = setupHU();
        p2.run("onUserAction(0,'call')");
        p2.run("onSetupPosition('BTN')");    // 位置未變
        assert.strictEqual(p2.get('flowStage'), 0, '相同位置不應重置流程');
    });

    test('新的一手：位置依莊家鈕順時針移動輪轉（SB→BTN、BTN→CO、BB→SB）', () => {
        // 6 人桌：桌序 [UTG, HJ, CO, BTN, SB, BB]
        const p = loadPoker();
        p.set('bigBlind', 20);
        p.set('liveStep', 2);
        p.set('opponents', [1, 2, 3, 4, 5].map(i => (
            { id: i, position: 'unknown', rangeKey: 'auto', stages: stages(null, null, null, null) }
        )));
        const next = (pos) => { p.set('myPosition', pos); p.run('rotatePosition()'); return p.get('myPosition'); };
        assert.strictEqual(next('SB'), 'BTN', '這手 SB → 下一手 BTN');
        assert.strictEqual(next('BTN'), 'CO', '這手 BTN → 下一手 CO');
        assert.strictEqual(next('BB'), 'SB', '這手 BB → 下一手 SB');
        assert.strictEqual(next('UTG'), 'BB', '這手 UTG → 下一手 BB（繞一圈）');
    });

    test('新的一手：Heads-up 位置在 BTN 與 BB 之間交替，且對手位置同步重排', () => {
        const p = setupHU();
        p.set('myPosition', 'BTN');
        p.run('rotatePosition()');
        assert.strictEqual(p.get('myPosition'), 'BB');
        assert.strictEqual(plain(p.get('opponents'))[0].position, 'BTN', '對手位置應同步輪轉');
        p.run('rotatePosition()');
        assert.strictEqual(p.get('myPosition'), 'BTN');
        assert.strictEqual(plain(p.get('opponents'))[0].position, 'BB');
    });

    test('自動捲動：輪到自己時捲動一次，同回合內重繪不重複捲動', () => {
        const p = setupHU();
        assert.strictEqual(p.el('flow-user').scrollCount, 1, '開局輪到我先捲動一次');
        p.run('updateFlowHighlight()');     // 同回合內重繪（例如改公牌）
        p.run('updateFlowHighlight()');
        assert.strictEqual(p.el('flow-user').scrollCount, 1, '重繪不應重複捲動');
        p.run("onUserAction(0,'call')");    // 輪到對手 → 對手捲動
        assert.strictEqual(p.el('flow-opp-1').scrollCount, 1);
        assert.strictEqual(p.el('flow-user').scrollCount, 1);
    });
});

// ============================================================
// 蒙地卡羅計算：種子化亂數與範圍解析（重構回歸測試）
// ============================================================
describe('蒙地卡羅計算：種子化亂數與範圍解析', () => {

    test('setRandomSeed：同種子序列完全重現、不同種子不同、傳 null 恢復 Math.random', () => {
        const p = loadPoker();
        const draw5 = () => plain(p.run('[randomFn(),randomFn(),randomFn(),randomFn(),randomFn()]'));
        p.call('setRandomSeed', 42);
        const seq1 = draw5();
        p.call('setRandomSeed', 42);
        assert.deepStrictEqual(draw5(), seq1, '同種子必須產生完全相同的序列');
        seq1.forEach(v => assert.ok(v >= 0 && v < 1, '亂數值須落在 [0,1)'));
        p.call('setRandomSeed', 7);
        assert.notDeepStrictEqual(draw5(), seq1, '不同種子應產生不同序列');
        p.call('setRandomSeed', null);
        assert.strictEqual(p.run('randomFn === Math.random'), true, '傳 null 應恢復預設 Math.random');
    });

    test('resolveOpponentRange：手動範圍原樣回傳，auto 依翻牌前加注倍數與位置推測', () => {
        const p = loadPoker();   // 沙箱內 bigBlind 預設 20
        const r = (rangeKey, pf) => p.call('resolveOpponentRange',
            { id: 1, position: 'BTN', rangeKey, stages: stages(pf, null, null, null) });
        assert.strictEqual(r('premium', null), 'premium', '手動指定的範圍不看行動');
        assert.strictEqual(r('auto', 50), 'wide', 'auto + 2.5x BB 開牌 → 依 BTN 位置為 wide');
        assert.strictEqual(r('auto', 400), 'premium', 'auto + 超過 15x BB → premium');
        assert.strictEqual(r('auto', 'call'), 'random', 'auto + limp（跟注）→ random');
        assert.strictEqual(r('auto', null), 'random', 'auto + 尚未行動 → random');
        assert.strictEqual(p.call('resolveOpponentRange',
            { id: 1, position: 'BTN', rangeKey: 'auto', stages: [{ action: 'raise', amount: 'abc' }] }),
            'random', 'auto + 加注但金額無效 → random');
    });

    test('固定種子下 AA 對一位隨機範圍對手的翻牌前勝率落在理論區間，且結果可重現', () => {
        const p = loadPoker();
        const myHand = [C(12, 0), C(12, 1)];   // A♠ A♥
        const opps = [{ id: 1, position: 'BB', rangeKey: 'random', stages: stages(null, null, null, null) }];
        p.call('setRandomSeed', 12345);
        const res = plain(p.call('calculateEquityLive', myHand, opps, [], 4000));
        assert.ok(res.method.includes('蒙地卡羅') && res.method.includes('翻牌前'),
            `method 應標註翻牌前的蒙地卡羅模擬，實得「${res.method}」`);
        // AA 對任意兩張的理論勝率約 85%；4000 次模擬的 2 個標準誤約 ±1.1%
        assert.ok(res.equity > 83.5 && res.equity < 87, `AA 翻牌前勝率應約 85%，實得 ${res.equity}`);
        p.call('setRandomSeed', 12345);
        const res2 = plain(p.call('calculateEquityLive', myHand, opps, [], 4000));
        assert.deepStrictEqual(res2, res, '同種子重算必須得到完全相同的結果');
    });

    test('牌堆不足以發完所有對手與公牌時回傳「計算失敗（範圍衝突）」且不會卡死', () => {
        const p = loadPoker();
        // 24 位 random 範圍對手要抽 48 張，發完剩 2 張不足以補 5 張公牌，
        // 每次迭代都會被張數守衛擋下（totalRuns=0），驗證拒絕取樣不會落入死迴圈
        const opps = Array.from({ length: 24 }, (_, i) =>
            ({ id: i + 1, position: 'unknown', rangeKey: 'random', stages: stages(null, null, null, null) }));
        p.call('setRandomSeed', 1);
        const res = plain(p.call('calculateEquityLive', [C(12, 0), C(12, 1)], opps, [], 50));
        assert.deepStrictEqual(res, { win: 0, tie: 0, equity: 0, method: '計算失敗（範圍衝突）' });
    });
});
