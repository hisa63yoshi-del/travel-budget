# ✈️ 旅行予算管理サイト

チーム旅行の支出記録・割り勘計算・精算を簡単に行えるWebアプリケーションです。

## 📁 ファイル構成

```
travel-budget/
├── index.html    # メインページ
├── style.css     # デザイン（レスポンシブ対応）
├── app.js        # メインロジック
├── config.js     # 設定ファイル（APIエンドポイント・通貨一覧など）
└── README.md     # このファイル
```

## 🚀 クイックスタート（ローカルで使う場合）

**データはブラウザのlocalStorageに保存されるため、Google スプレッドシート連携なしでもすぐに使えます。**

1. `travel-budget` フォルダ内の `index.html` をブラウザで開く
2. 旅行名・メンバー・訪問都市・使用通貨を設定
3. 支出を入力していく

---

## 1. Google スプレッドシートの作成・シート構成

### スプレッドシートを作成

1. [Google スプレッドシート](https://sheets.google.com) を開く
2. 「空白のスプレッドシート」を作成
3. スプレッドシート名を「旅行予算管理」に変更

### シート構成

以下の4つのシートを作成してください（シート名は正確に入力）：

#### シート1: `旅行設定`
| A | B |
|---|---|
| 旅行名 | （旅行名が入る） |
| メンバー | （カンマ区切り） |
| 都市 | （カンマ区切り） |

#### シート2: `支出データ`
| A | B | C | D | E | F | G | H | I | J | K |
|---|---|---|---|---|---|---|---|---|---|---|
| ID | 日付 | 時刻 | 都市 | カテゴリ | 支払者 | 通貨 | 金額 | 対象者 | メモ | 作成日時 |

#### シート3: `為替レート`
| A | B |
|---|---|
| 通貨コード | レート（円換算） |
| USD | 150 |
| EUR | 165 |

#### シート4: `レビュー`
| A | B | C | D |
|---|---|---|---|
| 種類 | メンバー | 内容 | 日時 |

---

## 2. Google Apps Script の設定手順

### ステップ1: Apps Script エディタを開く

1. 作成したスプレッドシートを開く
2. メニュー「拡張機能」→「Apps Script」をクリック

### ステップ2: コードを貼り付け

エディタに表示されるデフォルトコードを**すべて削除**し、以下のコードを貼り付けます：

```javascript
// ============================================
// 旅行予算管理 - Google Apps Script API
// ============================================

const SPREADSHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();

function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  try {
    const params = e.parameter || {};
    const postData = e.postData ? JSON.parse(e.postData.contents) : {};
    const action = params.action || postData.action || 'get';

    let result;

    switch (action) {
      case 'get':
        result = getAllData();
        break;
      case 'sync':
        result = syncData(postData);
        break;
      case 'addExpense':
        result = addExpense(postData);
        break;
      case 'deleteExpense':
        result = deleteExpense(postData.id);
        break;
      default:
        result = { error: 'Unknown action' };
    }

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getAllData() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // 旅行設定
  const settingsSheet = ss.getSheetByName('旅行設定');
  const trip = {};
  if (settingsSheet && settingsSheet.getLastRow() >= 1) {
    const data = settingsSheet.getDataRange().getValues();
    data.forEach(row => {
      if (row[0] === '旅行名') trip.name = row[1];
      if (row[0] === 'メンバー') trip.members = row[1].toString().split(',').map(s => s.trim());
      if (row[0] === '都市') trip.cities = row[1].toString().split(',').map(s => s.trim());
    });
  }

  // 支出データ
  const expenseSheet = ss.getSheetByName('支出データ');
  const expenses = [];
  if (expenseSheet && expenseSheet.getLastRow() > 1) {
    const data = expenseSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row[0]) {
        expenses.push({
          id: row[0],
          date: row[1] ? Utilities.formatDate(new Date(row[1]), 'Asia/Tokyo', 'yyyy-MM-dd') : '',
          time: row[2] || '',
          city: row[3] || '',
          category: row[4] || '',
          payer: row[5] || '',
          currency: row[6] || 'JPY',
          totalAmount: Number(row[7]) || 0,
          targets: row[8] ? row[8].toString().split(',').map(s => s.trim()) : [],
          memo: row[9] || '',
          mode: 'total',
          individualAmounts: {},
          createdAt: row[10] || ''
        });
      }
    }
  }

  // 為替レート
  const rateSheet = ss.getSheetByName('為替レート');
  const exchangeRates = {};
  if (rateSheet && rateSheet.getLastRow() > 1) {
    const data = rateSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0]) exchangeRates[data[i][0]] = Number(data[i][1]) || 0;
    }
  }

  return { trip, expenses, exchangeRates };
}

function syncData(postData) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // 旅行設定を更新
  if (postData.trip) {
    let settingsSheet = ss.getSheetByName('旅行設定');
    if (!settingsSheet) settingsSheet = ss.insertSheet('旅行設定');
    settingsSheet.clear();
    settingsSheet.getRange(1, 1, 3, 2).setValues([
      ['旅行名', postData.trip.name || ''],
      ['メンバー', (postData.trip.members || []).join(',')],
      ['都市', (postData.trip.cities || []).join(',')]
    ]);
  }

  // 支出データを更新
  if (postData.expenses) {
    let expenseSheet = ss.getSheetByName('支出データ');
    if (!expenseSheet) expenseSheet = ss.insertSheet('支出データ');
    expenseSheet.clear();

    const header = ['ID', '日付', '時刻', '都市', 'カテゴリ', '支払者', '通貨', '金額', '対象者', 'メモ', '作成日時'];
    expenseSheet.getRange(1, 1, 1, header.length).setValues([header]);

    if (postData.expenses.length > 0) {
      const rows = postData.expenses.map(e => [
        e.id, e.date || '', e.time || '', e.city || '',
        e.category || '', e.payer || '', e.currency || 'JPY',
        e.totalAmount || 0, (e.targets || []).join(','),
        e.memo || '', e.createdAt || ''
      ]);
      expenseSheet.getRange(2, 1, rows.length, header.length).setValues(rows);
    }
  }

  // 為替レートを更新
  if (postData.exchangeRates) {
    let rateSheet = ss.getSheetByName('為替レート');
    if (!rateSheet) rateSheet = ss.insertSheet('為替レート');
    rateSheet.clear();

    rateSheet.getRange(1, 1, 1, 2).setValues([['通貨コード', 'レート']]);
    const entries = Object.entries(postData.exchangeRates);
    if (entries.length > 0) {
      rateSheet.getRange(2, 1, entries.length, 2).setValues(entries);
    }
  }

  return { success: true, message: '同期完了' };
}

function addExpense(data) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName('支出データ');
  if (!sheet) {
    sheet = ss.insertSheet('支出データ');
    sheet.getRange(1, 1, 1, 11).setValues([['ID', '日付', '時刻', '都市', 'カテゴリ', '支払者', '通貨', '金額', '対象者', 'メモ', '作成日時']]);
  }

  sheet.appendRow([
    data.id, data.date || '', data.time || '', data.city || '',
    data.category || '', data.payer || '', data.currency || 'JPY',
    data.totalAmount || 0, (data.targets || []).join(','),
    data.memo || '', data.createdAt || new Date().toISOString()
  ]);

  return { success: true };
}

function deleteExpense(id) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName('支出データ');
  if (!sheet) return { success: false, message: 'シートが見つかりません' };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === id) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: false, message: '該当データなし' };
}
```

### ステップ3: デプロイ

1. 「デプロイ」→「新しいデプロイ」をクリック
2. 歯車アイコン →「ウェブアプリ」を選択
3. 以下を設定：
   - **説明**: 旅行予算管理API
   - **次のユーザーとして実行**: 自分
   - **アクセスできるユーザー**: 全員
4. 「デプロイ」をクリック
5. 表示されたURLをコピーする（`https://script.google.com/macros/s/xxxxx/exec`）

---

## 3. GitHub Pages へのデプロイ手順

### ステップ1: GitHub リポジトリを作成

1. [GitHub](https://github.com) にログイン
2. 「New repository」をクリック
3. リポジトリ名を入力（例: `travel-budget`）
4. 「Public」を選択して「Create repository」

### ステップ2: ファイルをアップロード

```bash
# ターミナルで travel-budget フォルダに移動
cd travel-budget

# Gitを初期化してプッシュ
git init
git add .
git commit -m "初回コミット: 旅行予算管理サイト"
git branch -M main
git remote add origin https://github.com/あなたのユーザー名/travel-budget.git
git push -u origin main
```

### ステップ3: GitHub Pages を有効化

1. リポジトリの「Settings」タブを開く
2. 左メニューの「Pages」をクリック
3. Source を「Deploy from a branch」に設定
4. Branch を「main」、フォルダを「/ (root)」に設定
5. 「Save」をクリック

数分後、以下のURLでアクセスできます：
```
https://あなたのユーザー名.github.io/travel-budget/
```

---

## 4. config.js の設定方法

`config.js` ファイルを開き、`API_ENDPOINT` の値を、Google Apps Script でデプロイ時に取得したURLに変更します。

```javascript
const CONFIG = {
  // ここにGASのデプロイURLを貼り付け
  API_ENDPOINT: 'https://script.google.com/macros/s/あなたのデプロイID/exec',
  // ...
};
```

> **注意**: API未設定の場合でも、localStorageを使ってブラウザ内にデータが保存されるため、ローカルでの利用には問題ありません。

---

## 5. 使い方ガイド

### 🗺️ 初期設定
1. サイトを開くと旅行設定画面が表示されます
2. **旅行名**を入力（例：「韓国ソウル旅行 2026」）
3. **メンバー**を2名以上追加
4. **訪問都市**を追加
5. **使用通貨**を選択し、為替レートを設定
6. 「保存して始める」をクリック

### 💳 支出の記録
1. 画面右下の「＋」ボタンをタップ
2. 日付・都市・カテゴリ・支払者を選択
3. 通貨と金額を入力
   - **まとめてモード**: 合計金額を入力→自動割り勘
   - **個別モード**: メンバーごとに異なる金額を入力
4. 割り勘対象のメンバーを選択
5. 必要に応じてメモを追加
6. 「保存」をタップ

### 📊 集計を見る
- 下部ナビの「集計」タブで確認
- メンバー別集計・日付別グラフ・カテゴリ別/都市別円グラフが見られます
- メンバーで絞り込み可能

### 💰 精算する
- 下部ナビの「精算」タブで確認
- 誰が誰にいくら払うかが自動計算されます
- 精算済みにチェックを入れて管理
- 「精算結果をコピー」でLINEなどに貼り付けOK

### 📝 レビューを残す
- 下部ナビの「レビュー」タブで記録
- 星評価・ハイライト・メンバーごとのコメント
- 写真URLを登録してギャラリー表示

### ⚙️ 設定変更
- ヘッダー右の歯車ボタンから旅行設定を変更できます
- 為替レートの変更は全支出データに即時反映されます

---

## ⚠️ 注意事項

- **データ保存**: ブラウザのlocalStorageを使用しているため、ブラウザのキャッシュを消すとデータが消えます。大切なデータはGoogle スプレッドシート連携を設定してください。
- **為替レート**: 手動入力です。変更時は全支出の円換算が再計算されます。
- **ブラウザ対応**: Chrome / Safari / Firefox / Edge の最新版を推奨
