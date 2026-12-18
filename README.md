<h1 align="center">
  <img src="assets/logo-horizontal.svg" width="640" alt="廠商出貨訂單格式轉換工具 Vendor Shipping Order Format Converter">
</h1>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/JavaScript-原生-F7DF1E?logo=javascript&logoColor=F7DF1E" alt="原生 JavaScript">
  <img src="https://img.shields.io/badge/建置-免建置-006D63" alt="免建置">
  <img src="https://img.shields.io/badge/測試-node_----test-5FA04E?logo=nodedotjs&logoColor=white" alt="測試：node --test">
</p>

將電商平台的每日訂單出貨報表，轉成可直接貼進「大平台貼單」試算表的資料列。目前支援**東森購物**，輸出對應「東森」分頁的 A～AH 共 34 欄。

工具是純前端網頁，訂單資料只在瀏覽器內處理，不會上傳。

## 功能

- **匯入報表**可選擇或拖放東森 XLS，也相容 UTF-8 與 Big5 CSV。
- **依欄名對照**：來源欄位順序不影響結果，缺少必要欄位或欄名重複時會顯示錯誤。
- **核對提示**：標示贈品、組合包、來源規格、備註與配送需求，提醒人工確認。
- **線上編輯**：可切換「出貨欄位」與「完整欄位」，直接在預覽表格中修改。
- **編輯鎖定**：預設可編輯數量、備註、件數與訂單日期。工具列的「解鎖編輯」會開放出貨商品編號、顏色、款式、商品名稱、提貨人姓名、提貨人地址、提貨人日間電話、提貨人夜間電話、提貨人行動電話、訂單金額與對帳金額。日間及夜間電話在「完整欄位」編輯。D「顏色」與 E「款式」匯入時留白，可在「完整欄位」依作業需求填寫。重新上鎖會保留已修改的內容。
- 預覽依訂單編號分區，以交替底色區分訂單。同一訂單的商品與贈品可逐筆核對，輸出沿用匯入順序。
- 按「**放大表格**」展開預覽寬度，或切到「**滿版編輯**」讓表格佔滿分頁的可視範圍。按 Esc 或「退出滿版」返回。
- **亮暗主題**可在頂部工具列切換 Light 或 Dark，瀏覽器會記住選擇。
- **搜尋訂單**可輸入訂單編號、貨號或品名，結果會保留同一張訂單的所有明細。複製或下載仍會輸出整批。
- **複製或下載**可複製 A～AH 明細，或下載含表頭的 XLSX 活頁簿。
- **保護資料格式**：下載的訂單號碼、貨號與電話以文字儲存，數量與有效金額以數字儲存。複製到剪貼簿時，可能被試算表當成公式的文字會加上 `'`。

## 快速開始

可直接開啟[線上工具](https://vendor-orders.stack-base.com/)，也可以用瀏覽器開啟專案根目錄的 [index.html](./index.html)。兩種方式皆免安裝、免建置。

1. 選擇或拖入東森購物「訂單出貨報表」XLS，一次一個檔案。既有的 CSV 也可匯入。
2. 核對收件資料、貨號、數量、件數與贈品。AH「訂單日期」優先帶入「預計入庫日」，空白時帶入「出貨指示日」。可依需要補填或修改。
3. 按「複製 A～AH」，在「東森」分頁選取空白列的 A 欄貼上，也可以按「下載 xlsx」另存。

> [!IMPORTANT]
>
> - 貼上前，先確認目標貼單尚未登錄同一批訂單，以免重複貼單。
> - 將訂單編號、商品貨號、電話與對帳用品編號的目標欄位設為純文字，以免試算表移除前導零。
> - 資料只存在頁面記憶體中，關閉或重新整理頁面前，請先複製或下載結果。

### 匯入格式

正式報表使用中文表頭。XLS 依工作表順序尋找第一張含必要欄位的工作表，並在該表前 30 列辨識表頭。表頭需包含下列欄位：

`訂單號碼`、`訂單項次`、`銷售編號`、`商品名稱`、`廠商商品號碼`、`數量`、`售價`、`成本`、`客戶名稱`、`客戶電話`、`配送地址`

每筆明細的 `訂單號碼` 與 `訂單項次` 不可空白。工具也接受英文欄位代號表頭，以及中英文兩列表頭的參考檔。東森的「銷售報表」欄位不同，無法匯入。

「訂單編號」與「廠商料號」也可分別對應至「訂單號碼」與「廠商商品號碼」。出貨完成清單若缺少訂單項次、客戶名稱、電話或配送地址，請使用含這些欄位的報表進行貼單。

### 需要人工確認的欄位

| 欄位 | 原因 |
| --- | --- |
| 出貨商品編號、商品名稱 | 贈品可能換貨號或品名 |
| 數量 | 帶入報表的訂購數量。品名有單一組合規格時，顯示「整組撿貨」和「拆開撿貨」供核對。品名同時寫明每盒入數及每組盒數時，提示撿貨的盒數 |
| 件數 | 預設為 1，需依實際包裝調整 |
| 訂單金額 | 數量為 1 且售價為正整數時自動帶入，零元贈品可填 0。有非零小數或需確認數量時由操作人員核對 |
| 訂單日期 | 優先帶入「預計入庫日」，空白時帶入「出貨指示日」。辨識到的日期格式轉為 `YYYY/MM/DD`，兩欄皆空白時可手動補填 |

## 運作方式

```mermaid
flowchart LR
    A["訂單出貨報表 XLS / CSV"] --> B["解碼與解析"]
    B --> C{"表頭與明細<br/>是否有效？"}
    C -- 否 --> D["顯示錯誤"]
    C -- 是 --> E["依平台模板<br/>轉換欄位"]
    E --> F["預覽、核對與編輯"]
    F --> G["複製 TSV"]
    F --> H["下載 xlsx"]
    G --> I["貼到「東森」分頁"]
```

成功匯入新報表會取代目前批次，匯入失敗則保留原有資料，切換平台會清空批次：

```mermaid
stateDiagram-v2
    state "尚無資料" as Empty
    state "核對中" as Review
    [*] --> Empty
    Empty --> Review: 匯入成功
    Empty --> Empty: 匯入失敗
    Review --> Review: 編輯、匯入新批次或匯入失敗
    Review --> Empty: 切換平台
```

## 專案結構

```text
yijia-platform-orders/
├── index.html                  # 網頁入口
├── assets/
│   ├── logo.svg                # 網站 Logo 與 Favicon
│   ├── logo-horizontal.svg     # 橫式 Logo（README 使用）
│   ├── logo-vertical.svg       # 直式 Logo
│   ├── logo-square.svg         # 正方 Logo
│   ├── styles.css              # 介面樣式
│   └── vendor/                 # 本機 Excel 讀寫元件
├── src/
│   ├── app.js                  # 串接匯入、預覽、複製與下載
│   ├── core/
│   │   ├── csv.js              # CSV 解碼與解析
│   │   ├── order-converter.js  # 驗證報表並套用平台模板
│   │   ├── workbook.js         # 讀取 XLS 工作表
│   │   └── exporters.js        # 產生 TSV 與 XLSX
│   ├── platforms/
│   │   ├── index.js            # 平台註冊表
│   │   └── eastern.js          # 東森購物模板
│   └── ui/
│       └── preview-table.js    # 可編輯的預覽表格
├── tests/
│   ├── eastern.test.js         # 自動化測試
│   └── fixtures/eastern/       # 虛構測試資料
├── data/local/eastern/         # 本機真實報表（不納入版控）
└── ARCHITECTURE.md             # 架構與欄位規格
```

## 開發

### 執行測試

測試使用 Node.js 內建的測試執行器，不需安裝相依套件：

```bash
node --test
```

### 新增平台

1. 在 `src/platforms/` 建立平台模板，定義來源表頭、必要欄位、輸出欄位與轉換規則，可參考 [eastern.js](./src/platforms/eastern.js)。
2. 將模板註冊到 `PlatformOrders.platforms`。
3. 在 `index.html` 中，於 `src/platforms/index.js` 之後、`src/app.js` 之前載入新模板。
4. 在 `tests/` 補上測試，並只使用虛構資料。

### 部署到 GitHub Pages

將發布來源設為專案根目錄即可。資源皆以相對路徑載入，不需建置。

### 資料安全

真實報表含收件人個資，請放在 `data/local/`。`.gitignore` 已排除該目錄與 Excel、CSV、TSV 檔，僅保留 `tests/fixtures/` 內的 CSV 測試資料。

## 相關文件

完整的欄位對照、輸出規格與作業規則，請參閱 [ARCHITECTURE.md](./ARCHITECTURE.md)。
