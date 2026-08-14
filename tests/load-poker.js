// 測試用載入器：把瀏覽器腳本 poker.js 載入 Node 的 vm 沙箱執行，
// 以最小 DOM stub 取代 document，讓純函式與流程邏輯可以在無瀏覽器環境下測試。
// 不改動 poker.js 本身的結構。
// DOM stub 採 registry 設計：同一個 id / selector 永遠回傳同一個元素物件，
// 因此測試可以斷言 DOM 副作用（disabled、textContent、class、捲動次數）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const POKER_SRC = fs.readFileSync(path.join(__dirname, '..', 'poker.js'), 'utf8');

// 假 DOM 元素：提供 poker.js 會碰到的屬性與方法，class 有實際集合語意、捲動有計數
function makeElement() {
    const classes = new Set();
    const el = {
        textContent: '',
        innerHTML: '',
        value: '',
        disabled: false,
        style: {},
        dataset: {},
        scrollCount: 0, // scrollIntoView 被呼叫的次數（測自動捲動用）
        classList: {
            add: (c) => classes.add(c),
            remove: (c) => classes.delete(c),
            toggle: (c, force) => {
                const on = force === undefined ? !classes.has(c) : !!force;
                if (on) classes.add(c); else classes.delete(c);
                return on;
            },
            contains: (c) => classes.has(c),
        },
        addEventListener() {},
        scrollIntoView() { el.scrollCount++; },
        focus() {},
    };
    // className 以字串形式讀寫時，與 classList 共用同一個集合
    Object.defineProperty(el, 'className', {
        get: () => [...classes].join(' '),
        set: (v) => { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    });
    return el;
}

// 建立一個全新的 poker.js 執行環境（每個測試各自呼叫，避免全域狀態互相污染）
function loadPoker() {
    const byId = Object.create(null);      // 無原型字典，避免 id 撞到 Object.prototype 成員
    const bySelector = Object.create(null);
    const getById = (id) => byId[id] || (byId[id] = makeElement());
    const sandbox = {
        document: {
            addEventListener() {},          // DOMContentLoaded 不觸發，初始化交由測試自行控制
            getElementById: getById,
            querySelector: (sel) => bySelector[sel] || (bySelector[sel] = makeElement()),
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
        // 取得（或建立）id 對應的 stub 元素，供斷言 DOM 副作用
        el: getById,
    };
}

// 跨 realm 的陣列/物件無法直接用 deepStrictEqual（原型不同），先轉成純資料
function plain(x) {
    return JSON.parse(JSON.stringify(x));
}

module.exports = { loadPoker, plain };
