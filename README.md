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

// CORSプリフライト（OPTIONS）対応
function doOptions(e) {
  return ContentService.createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleRequest(e) {
  try {
    const params = e.parameter || {};
    // postDataのcontentsをパース（Content-Typeなしで送られてきた場合も対応）
    let postData = {};
    if (e.postData && e.postData.contents) {
      try { postData = JSON.parse(e.postData.contents); } catch (_) {}
    }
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

  // 集計シートを自動更新
  updateSummarySheets(ss);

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

  // 集計シートを自動更新
  updateSummarySheets(ss);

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
      updateSummarySheets(ss);
      return { success: true };
    }
  }
  return { success: false, message: '該当データなし' };
}

// ============================================
// 集計シート自動生成（旅行後もスプレッドシートだけで全確認可能）
// ============================================

function updateSummarySheets(ss) {
  try {
    // データ読み込み
    const expenseSheet = ss.getSheetByName('支出データ');
    const rateSheet = ss.getSheetByName('為替レート');
    const settingsSheet = ss.getSheetByName('旅行設定');

    if (!expenseSheet) return;

    // 支出データ取得
    const expenses = [];
    if (expenseSheet.getLastRow() > 1) {
      const rows = expenseSheet.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (rows[i][0]) {
          expenses.push({
            id: rows[i][0],
            date: rows[i][1] ? Utilities.formatDate(new Date(rows[i][1]), 'Asia/Tokyo', 'yyyy-MM-dd') : '',
            city: rows[i][3] || '',
            category: rows[i][4] || '',
            payer: rows[i][5] || '',
            currency: rows[i][6] || 'JPY',
            amount: Number(rows[i][7]) || 0,
            targets: rows[i][8] ? rows[i][8].toString().split(',').map(s => s.trim()).filter(s => s) : [],
            memo: rows[i][9] || ''
          });
        }
      }
    }

    // 為替レート取得
    const rates = { JPY: 1 };
    if (rateSheet && rateSheet.getLastRow() > 1) {
      const rateRows = rateSheet.getDataRange().getValues();
      for (let i = 1; i < rateRows.length; i++) {
        if (rateRows[i][0]) rates[rateRows[i][0]] = Number(rateRows[i][1]) || 1;
      }
    }

    // メンバー取得
    let members = [];
    if (settingsSheet && settingsSheet.getLastRow() >= 1) {
      const sRows = settingsSheet.getDataRange().getValues();
      sRows.forEach(row => {
        if (row[0] === 'メンバー' && row[1]) {
          members = row[1].toString().split(',').map(s => s.trim()).filter(s => s);
        }
      });
    }
    if (members.length === 0) {
      // メンバーが未設定なら支出から収集
      expenses.forEach(e => { if (e.payer && !members.includes(e.payer)) members.push(e.payer); });
    }

    const updatedAt = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm');

    updateCategorySheet(ss, expenses, rates, updatedAt);
    updateMemberSheet(ss, expenses, rates, members, updatedAt);
    updateDailySheet(ss, expenses, rates, updatedAt);
    updateSettlementSheet(ss, expenses, rates, members, updatedAt);

  } catch (e) {
    console.error('集計シート更新エラー:', e);
  }
}

// ① カテゴリ別集計シート
function updateCategorySheet(ss, expenses, rates, updatedAt) {
  let sheet = ss.getSheetByName('📊カテゴリ別集計');
  if (!sheet) sheet = ss.insertSheet('📊カテゴリ別集計');
  sheet.clear();

  const categoryMap = {};
  expenses.forEach(e => {
    const cat = e.category || 'その他';
    if (!categoryMap[cat]) categoryMap[cat] = { count: 0, jpy: 0, currencies: {} };
    const jpy = e.amount * (rates[e.currency] || 1);
    categoryMap[cat].count++;
    categoryMap[cat].jpy += jpy;
    if (e.currency !== 'JPY') {
      if (!categoryMap[cat].currencies[e.currency]) categoryMap[cat].currencies[e.currency] = 0;
      categoryMap[cat].currencies[e.currency] += e.amount;
    }
  });

  const totalJPY = Object.values(categoryMap).reduce((s, v) => s + v.jpy, 0);

  sheet.getRange(1, 1).setValue(`📊 カテゴリ別集計（最終更新: ${updatedAt}）`);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);

  const headers = ['カテゴリ', '件数', '円換算合計（概算）', '割合(%)', '通貨別実費'];
  sheet.getRange(3, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(3, 1, 1, headers.length)
    .setBackground('#2196F3').setFontColor('#FFFFFF').setFontWeight('bold');

  const rows = Object.entries(categoryMap)
    .sort((a, b) => b[1].jpy - a[1].jpy)
    .map(([cat, v]) => {
      const currStr = Object.entries(v.currencies)
        .map(([c, a]) => `${Math.round(a).toLocaleString()} ${c}`)
        .join(' / ') || '—';
      return [cat, v.count, Math.round(v.jpy), totalJPY > 0 ? Math.round(v.jpy / totalJPY * 100) : 0, currStr];
    });

  rows.push(['', '', '', '', '']);
  rows.push(['合計', expenses.length, Math.round(totalJPY), 100, '—']);

  if (rows.length > 0) {
    sheet.getRange(4, 1, rows.length, headers.length).setValues(rows);
    // 合計行を太字に
    const lastRow = 4 + rows.length - 1;
    sheet.getRange(lastRow, 1, 1, headers.length).setFontWeight('bold').setBackground('#E3F2FD');
  }

  sheet.setColumnWidth(1, 120);
  sheet.setColumnWidth(3, 160);
  sheet.setColumnWidth(5, 220);
}

// ② メンバー別集計シート
function updateMemberSheet(ss, expenses, rates, members, updatedAt) {
  let sheet = ss.getSheetByName('👥メンバー別集計');
  if (!sheet) sheet = ss.insertSheet('👥メンバー別集計');
  sheet.clear();

  sheet.getRange(1, 1).setValue(`👥 メンバー別集計（最終更新: ${updatedAt}）`);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);

  const balances = {};
  members.forEach(m => balances[m] = { paid: 0, owed: 0, currencies: {} });

  expenses.forEach(e => {
    const jpy = e.amount * (rates[e.currency] || 1);
    const targets = e.targets.length > 0 ? e.targets : members;
    const perPerson = jpy / targets.length;

    if (balances[e.payer] !== undefined) {
      balances[e.payer].paid += jpy;
      if (e.currency !== 'JPY') {
        if (!balances[e.payer].currencies[e.currency]) balances[e.payer].currencies[e.currency] = 0;
        balances[e.payer].currencies[e.currency] += e.amount;
      }
    }
    targets.forEach(t => {
      if (balances[t] !== undefined) balances[t].owed += perPerson;
    });
  });

  const headers = ['メンバー', '支払合計（円換算）', '負担合計（円換算）', '立替/被立替（円）', '通貨別支払い'];
  sheet.getRange(3, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(3, 1, 1, headers.length)
    .setBackground('#4CAF50').setFontColor('#FFFFFF').setFontWeight('bold');

  const rows = members.map(m => {
    const b = balances[m] || { paid: 0, owed: 0, currencies: {} };
    const net = b.paid - b.owed;
    const currStr = Object.entries(b.currencies)
      .map(([c, a]) => `${Math.round(a).toLocaleString()} ${c}`)
      .join(' / ') || '—';
    return [m, Math.round(b.paid), Math.round(b.owed), Math.round(net), currStr];
  });

  if (rows.length > 0) {
    sheet.getRange(4, 1, rows.length, headers.length).setValues(rows);
    // プラス(立替)を緑、マイナスを赤に
    rows.forEach((row, i) => {
      const netCell = sheet.getRange(4 + i, 4);
      if (row[3] > 0) netCell.setFontColor('#2E7D32');
      else if (row[3] < 0) netCell.setFontColor('#C62828');
    });
  }

  sheet.setColumnWidth(1, 100);
  sheet.setColumnWidth(2, 160);
  sheet.setColumnWidth(3, 160);
  sheet.setColumnWidth(4, 160);
  sheet.setColumnWidth(5, 200);
}

// ③ 日別集計シート
function updateDailySheet(ss, expenses, rates, updatedAt) {
  let sheet = ss.getSheetByName('📅日別集計');
  if (!sheet) sheet = ss.insertSheet('📅日別集計');
  sheet.clear();

  sheet.getRange(1, 1).setValue(`📅 日別集計（最終更新: ${updatedAt}）`);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);

  const dailyMap = {};
  expenses.forEach(e => {
    const key = e.date || '日付なし';
    if (!dailyMap[key]) dailyMap[key] = { count: 0, jpy: 0, cities: new Set() };
    dailyMap[key].count++;
    dailyMap[key].jpy += e.amount * (rates[e.currency] || 1);
    if (e.city) dailyMap[key].cities.add(e.city);
  });

  const headers = ['日付', '都市', '件数', '円換算合計（概算）'];
  sheet.getRange(3, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(3, 1, 1, headers.length)
    .setBackground('#FF9800').setFontColor('#FFFFFF').setFontWeight('bold');

  const sortedKeys = Object.keys(dailyMap).sort((a, b) => {
    if (a === '日付なし') return 1;
    if (b === '日付なし') return -1;
    return a.localeCompare(b);
  });

  const rows = sortedKeys.map(k => {
    const v = dailyMap[k];
    return [k, [...v.cities].join('・') || '—', v.count, Math.round(v.jpy)];
  });

  const totalRow = ['合計', '—', rows.reduce((s, r) => s + r[2], 0), rows.reduce((s, r) => s + r[3], 0)];
  rows.push([]);
  rows.push(totalRow);

  if (rows.length > 0) {
    sheet.getRange(4, 1, rows.length, headers.length).setValues(rows);
    sheet.getRange(4 + rows.length - 1, 1, 1, headers.length)
      .setFontWeight('bold').setBackground('#FFF3E0');
  }

  sheet.setColumnWidth(1, 100);
  sheet.setColumnWidth(2, 160);
  sheet.setColumnWidth(4, 160);
}

// ④ 精算結果シート（最も重要 - 誰が誰にいくら払うか）
function updateSettlementSheet(ss, expenses, rates, members, updatedAt) {
  let sheet = ss.getSheetByName('💰精算結果');
  if (!sheet) sheet = ss.insertSheet('💰精算結果');
  sheet.clear();

  sheet.getRange(1, 1).setValue(`💰 精算結果（最終更新: ${updatedAt}）`);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);
  sheet.getRange(2, 1).setValue('※ 最小回数の送金で全員の精算が完了するよう自動計算しています');
  sheet.getRange(2, 1).setFontColor('#607D8B').setFontStyle('italic');

  // 各メンバーの円換算残高を計算
  const balances = {};
  members.forEach(m => balances[m] = 0);

  expenses.forEach(e => {
    const jpy = e.amount * (rates[e.currency] || 1);
    const targets = e.targets.length > 0 ? e.targets : members;
    const perPerson = jpy / targets.length;

    if (balances[e.payer] !== undefined) balances[e.payer] += jpy;
    targets.forEach(t => { if (balances[t] !== undefined) balances[t] -= perPerson; });
  });

  // 精算最小化アルゴリズム
  const creditors = [];
  const debtors = [];
  Object.entries(balances).forEach(([name, bal]) => {
    if (bal > 0.5) creditors.push({ name, amount: bal });
    else if (bal < -0.5) debtors.push({ name, amount: -bal });
  });
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const settlements = [];
  let ci = 0, di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const amount = Math.min(creditors[ci].amount, debtors[di].amount);
    if (amount > 0.5) {
      settlements.push({ from: debtors[di].name, to: creditors[ci].name, amount: Math.round(amount) });
    }
    creditors[ci].amount -= amount;
    debtors[di].amount -= amount;
    if (creditors[ci].amount < 0.5) ci++;
    if (debtors[di].amount < 0.5) di++;
  }

  // 精算結果を書き込み
  const headers = ['支払う人（送金者）', '受け取る人', '金額（円換算）', '備考'];
  sheet.getRange(4, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(4, 1, 1, headers.length)
    .setBackground('#E91E63').setFontColor('#FFFFFF').setFontWeight('bold');

  if (settlements.length > 0) {
    const rows = settlements.map((s, i) => [
      s.from,
      s.to,
      `¥${s.amount.toLocaleString()}`,
      `${s.from} → ${s.to} に ¥${s.amount.toLocaleString()} を送金`
    ]);
    sheet.getRange(5, 1, rows.length, headers.length).setValues(rows);

    // 交互に色付け
    rows.forEach((_, i) => {
      if (i % 2 === 0) sheet.getRange(5 + i, 1, 1, headers.length).setBackground('#FCE4EC');
    });
  } else {
    sheet.getRange(5, 1).setValue('精算不要です（全員の支払いがちょうど均等です）');
    sheet.getRange(5, 1).setFontColor('#4CAF50').setFontWeight('bold');
  }

  // メンバー別バランスも掲載
  const balRow = 6 + settlements.length + 1;
  sheet.getRange(balRow, 1).setValue('【メンバー別バランス】');
  sheet.getRange(balRow, 1).setFontWeight('bold').setFontSize(11);

  const balHeaders = ['メンバー', '収支（円換算）', '状態'];
  sheet.getRange(balRow + 1, 1, 1, 3).setValues([balHeaders]);
  sheet.getRange(balRow + 1, 1, 1, 3)
    .setBackground('#9C27B0').setFontColor('#FFFFFF').setFontWeight('bold');

  const balRows = members.map(m => {
    const b = balances[m] || 0;
    const status = b > 0.5 ? `+¥${Math.round(b).toLocaleString()}（立替中）`
                 : b < -0.5 ? `-¥${Math.round(-b).toLocaleString()}（支払い待ち）`
                 : '均等（精算不要）';
    return [m, `¥${Math.round(b).toLocaleString()}`, status];
  });

  sheet.getRange(balRow + 2, 1, balRows.length, 3).setValues(balRows);
  balRows.forEach((row, i) => {
    const cell = sheet.getRange(balRow + 2 + i, 2);
    const val = balances[members[i]] || 0;
    if (val > 0.5) cell.setFontColor('#2E7D32');
    else if (val < -0.5) cell.setFontColor('#C62828');
  });

  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(2, 130);
  sheet.setColumnWidth(3, 160);
  sheet.setColumnWidth(4, 280);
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

### 🔑 招待コード（アクセス制限）

本アプリは旅行ごとに「招待コード（GAS API URL）」でアクセス制限します。

| 役割 | 操作 |
|---|---|
| **管理者**（旅行を作る人） | GASデプロイURLを取得 → 「新しい旅行を作る」→ 設定 → URLをメンバーにLINEで送る |
| **参加者** | 受け取ったURLをコピー → アプリを開く → 「招待コードを入力」→ 参加 |

- 香港旅行のURLを知っていても、台湾旅行のデータは一切見えません
- 旅行終了後は参加者にURLを教えなければデータを守れます

---

### 🗺️ 初期設定（管理者）
1. サイトを開くと招待コード画面が表示されます
2. 「新しい旅行を作る（管理者）」をクリック
3. **旅行名**を入力（例：「韓国ソウル旅行 2026」）
4. **メンバー**を2名以上追加
5. **訪問都市**を追加
6. **使用通貨**を選択し、為替レートを設定
7. 「保存して始める」をクリック
8. ⚙️設定画面の「招待コードをコピー」でURLをコピーしてメンバーに送る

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
