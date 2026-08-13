// 測試用載入器：把瀏覽器腳本 poker.js 載入 Node 的 vm 沙箱執行，
// 以最小 DOM stub 取代 document，讓純函式與流程邏輯可以在無瀏覽器環境下測試。
// 不改動 poker.js 本身的結構。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const POKER_SRC = fs.readFileSync(path.join(__dirname, '..', 'poker.js'), 'utf8');

// 假 DOM 元素：只提供 poker.js 會碰到的屬性與方法，全部為無害的空操作
function makeElement() {
    return {
        textContent: '',
        innerHTML: '',
        className: '',
        value: '',
        disabled: false,
        style: {},
        dataset: {},
        classList: {
            add() {}, remove() {},
            toggle() {}, contains() { return false; },
        },
        addEventListener() {},
        scrollIntoView() {},
        focus() {},
    };
}

// 建立一個全新的 poker.js 執行環境（每個測試各自呼叫，避免全域狀態互相污染）
function loadPoker() {
    const sandbox = {
        document: {
            addEventListener() {},          // DOMContentLoaded 不觸發，初始化交由測試自行控制
            getElementById: () => makeElement(),
            querySelector: () => makeElement(),
            querySelectorAll: () => [],
        },
        setTimeout() {},                    // 計算用的 setTimeout 在測試中不執行
        console,
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(POKER_SRC, ctx, { filename: 'poker.js' });
    return {
        // 取得沙箱內的變數或函式
        get: (name) => vm.runInContext(name, ctx),
        // 以 JSON 可序列化的值覆寫沙箱內的全域狀態變數
        set: (name, value) => vm.runInContext(`${name} = ${JSON.stringify(value)}`, ctx),
        // 在沙箱內執行任意程式碼（例如呼叫流程函式）
        run: (code) => vm.runInContext(code, ctx),
        // 呼叫沙箱內的函式並回傳結果
        call: (name, ...args) => vm.runInContext(name, ctx)(...args),
    };
}

// 跨 realm 的陣列/物件無法直接用 deepStrictEqual（原型不同），先轉成純資料
function plain(x) {
    return JSON.parse(JSON.stringify(x));
}

module.exports = { loadPoker, plain };
