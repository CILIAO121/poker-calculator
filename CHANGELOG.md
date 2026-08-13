# Changelog

| 版本 | 日期 | 變更說明 |
|------|------|----------|
| v1.0 | 2026-08-13 | 初始版本：建立 PRD.md，記錄德州撲克勝率計算器現有功能（實戰模式兩頁式流程、定位式翻牌前範圍推測、Betting flow 狀態機、自動計算勝率、數字鍵盤 overlay、固定勝率條與新的一手位置輪轉、底池計算表、分析模式精確計算、手機 UI 最佳化）與技術規格 |
| v1.1 | 2026-08-13 | 修正兩個 bug：(1) 底池計算 `calcPot` 在翻牌前無人加注時，跟注（limp）被算成 0 導致 limped pot 嚴重低估，改為至少投入 1 BB（SB limp 只補足半盲、BB 不重複計）；(2) 行動按鈕未檢查行動順序，非輪到者點擊會造成畫面與勝率計算不同步，改為僅在「流程進行中＋輪到該玩家＋當前階段」時生效，其餘一律忽略。衍生變更：新增「未行動」狀態（`Stage.action` 允許 `null`，我與對手預設全部改為未行動，不計入底池、按鈕不高亮）；新增 `sanitizeAmount()` 金額淨化與 `effectiveBB()` 共用基準，加注下限驗證為 1 BB；數字鍵盤改版（新增全寬「取消」鍵與面板內錯誤提示 `#numpad-hint`，拒絕時保持開啟、取消時回退行動狀態，面板加上 safe-area 內距與溢出捲動）；加注金額欄位改為唯讀展示、點擊重開數字鍵盤，移除行內輸入與 Enter 確認路徑（`onUserAmount`／`onOppAmount`／`onUserRaiseConfirm`／`onOppRaiseConfirm`）；對手加注確認後範圍徽章與 xBB 提示即時更新。新增單元測試 `tests/load-poker.js`＋`tests/poker.test.js`（50 個測試全數通過，`node --test "tests/*.test.js"`，零外部套件）。PRD 新增「已知限制」與「測試」章節 |
