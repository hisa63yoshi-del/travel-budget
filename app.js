// ============================================
// 旅行予算管理サイト - メインロジック
// ============================================

// --- 状態管理 ---
let state = {
  trip: null,         // { name, members[], cities[] }
  expenses: [],       // [{ id, date, time, city, category, payer, currency, mode, totalAmount, individualAmounts, targets[], memo, settled }]
  exchangeRates: {},  // { USD: 150.5, EUR: 165, ... }
  rateHistory: [],    // [{ currency, oldRate, newRate, timestamp }]
  reviews: {          // { rating, highlight, comments[], photos[] }
    rating: 0,
    highlight: '',
    comments: [],
    photos: []
  },
  settlements: {},    // { "id": true/false (settled) }
  itinerary: {        // { startDate, endDate, events: { "2026-03-24": [{time, text, id}] } }
    startDate: '',
    endDate: '',
    events: {}
  },
};

let editingExpenseId = null;
let chartDaily = null;
let chartCategory = null;
let chartCity = null;

// --- 招待コード管理 ---
const INVITE_CODE_KEY = 'travel_budget_invite_code';

function getApiEndpoint() {
  return localStorage.getItem(INVITE_CODE_KEY) || CONFIG.API_ENDPOINT;
}

function saveInviteCode(url) {
  localStorage.setItem(INVITE_CODE_KEY, url.trim());
}

function getInviteCode() {
  return localStorage.getItem(INVITE_CODE_KEY) || '';
}

function clearInviteCode() {
  localStorage.removeItem(INVITE_CODE_KEY);
}

// --- 初期化 ---
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  initUI();
});

// --- ストレージ ---
function saveState() {
  const keys = CONFIG.STORAGE_KEYS;
  localStorage.setItem(keys.TRIP_DATA, JSON.stringify(state.trip));
  localStorage.setItem(keys.EXPENSES, JSON.stringify(state.expenses));
  localStorage.setItem(keys.EXCHANGE_RATES, JSON.stringify(state.exchangeRates));
  localStorage.setItem(keys.RATE_HISTORY, JSON.stringify(state.rateHistory));
  localStorage.setItem(keys.REVIEWS, JSON.stringify(state.reviews));
  localStorage.setItem(keys.SETTLEMENTS, JSON.stringify(state.settlements));
  localStorage.setItem(keys.ITINERARY, JSON.stringify(state.itinerary));
}

function loadState() {
  const keys = CONFIG.STORAGE_KEYS;
  try {
    state.trip = JSON.parse(localStorage.getItem(keys.TRIP_DATA)) || null;
    state.expenses = JSON.parse(localStorage.getItem(keys.EXPENSES)) || [];
    state.exchangeRates = JSON.parse(localStorage.getItem(keys.EXCHANGE_RATES)) || {};
    state.rateHistory = JSON.parse(localStorage.getItem(keys.RATE_HISTORY)) || [];
    state.reviews = JSON.parse(localStorage.getItem(keys.REVIEWS)) || { rating: 0, highlight: '', comments: [], photos: [] };
    state.settlements = JSON.parse(localStorage.getItem(keys.SETTLEMENTS)) || {};
    state.itinerary = JSON.parse(localStorage.getItem(keys.ITINERARY)) || { startDate: '', endDate: '', events: {} };
  } catch (e) {
    console.error('データの読み込みに失敗:', e);
  }
}

// --- トースト通知 ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s';
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// --- ページ遷移 ---
function showPage(pageName) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const page = document.getElementById(`page-${pageName}`);
  if (page) page.classList.add('active');

  const nav = document.querySelector(`.nav-item[data-page="${pageName}"]`);
  if (nav) nav.classList.add('active');

  // ページ別の更新処理
  if (pageName === 'expenses') renderExpenses();
  if (pageName === 'dashboard') renderDashboard();
  if (pageName === 'settlement') renderSettlement();
  if (pageName === 'itinerary') renderItinerary();
  if (pageName === 'review') renderReviews();
}

// --- UI初期化 ---
function initUI() {
  // ナビゲーション
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!state.trip) {
        showToast('先に旅行を設定してください', 'error');
        return;
      }
      showPage(btn.dataset.page);
    });
  });

  // 設定ボタン
  document.getElementById('btn-settings').addEventListener('click', () => {
    showPage('setup');
    populateSetupForm();
    updateInviteCodeDisplay();
    // 既存の招待コードをGAS URL欄に反映
    const gasUrlInput = document.getElementById('setup-gas-url');
    if (gasUrlInput) gasUrlInput.value = getInviteCode();
  });

  // セットアップ
  initSetup();

  // 支出モーダル
  initExpenseModal();

  // レビュー
  initReview();

  // 招待コード画面
  initInviteScreen();

  // 初期表示
  const savedCode = getInviteCode();
  if (state.trip) {
    document.getElementById('header-trip-name').textContent = state.trip.name;
    showPage('expenses');
  } else if (savedCode) {
    // コードはあるがtrip未設定 → セットアップへ
    showPage('setup');
  } else {
    showPage('invite');
  }

  // 通貨グリッド初期化
  renderCurrencyGrid();
}

// ============================================
// セットアップ画面
// ============================================
function initSetup() {
  const btnAddMember = document.getElementById('btn-add-member');
  const btnAddCity = document.getElementById('btn-add-city');
  const memberInput = document.getElementById('member-input');
  const cityInput = document.getElementById('city-input');
  const btnSave = document.getElementById('btn-save-setup');

  // 仮データ用
  let setupMembers = state.trip ? [...state.trip.members] : [];
  let setupCities = state.trip ? [...state.trip.cities] : [];
  let setupCurrencies = state.trip ? Object.keys(state.exchangeRates) : [];

  // メンバー追加
  const addMember = () => {
    const name = memberInput.value.trim();
    if (!name) return;
    if (setupMembers.includes(name)) {
      showToast('同じ名前のメンバーがいます', 'error');
      return;
    }
    setupMembers.push(name);
    renderSetupTags('members-list', setupMembers, (i) => { setupMembers.splice(i, 1); renderSetupTags('members-list', setupMembers); });
    memberInput.value = '';
    memberInput.focus();
  };
  btnAddMember.addEventListener('click', addMember);
  memberInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addMember(); });

  // 都市追加
  const addCity = () => {
    const city = cityInput.value.trim();
    if (!city) return;
    if (setupCities.includes(city)) {
      showToast('同じ都市が登録済みです', 'error');
      return;
    }
    setupCities.push(city);
    renderSetupTags('cities-list', setupCities, (i) => { setupCities.splice(i, 1); renderSetupTags('cities-list', setupCities); });
    cityInput.value = '';
    cityInput.focus();
  };
  btnAddCity.addEventListener('click', addCity);
  cityInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addCity(); });

  // 通貨選択
  window._setupCurrencies = setupCurrencies;
  window._setupMembers = setupMembers;
  window._setupCities = setupCities;

  // 保存
  btnSave.addEventListener('click', () => {
    const tripName = document.getElementById('trip-name').value.trim();
    setupMembers = window._setupMembers;
    setupCities = window._setupCities;
    setupCurrencies = window._setupCurrencies;

    if (!tripName) { showToast('旅行名を入力してください', 'error'); return; }
    if (setupMembers.length < 1) { showToast('メンバーを1人以上追加してください', 'error'); return; }

    // 為替レート取得
    const rates = {};
    setupCurrencies.forEach(code => {
      if (code === 'JPY') {
        rates['JPY'] = 1;
      } else {
        const input = document.getElementById(`rate-${code}`);
        const val = input ? parseFloat(input.value) : 0;
        if (val > 0) rates[code] = val;
      }
    });

    // レート変更履歴
    setupCurrencies.forEach(code => {
      if (code !== 'JPY' && rates[code] && state.exchangeRates[code] && rates[code] !== state.exchangeRates[code]) {
        state.rateHistory.push({
          currency: code,
          oldRate: state.exchangeRates[code],
          newRate: rates[code],
          timestamp: new Date().toISOString()
        });
      }
    });

    state.trip = { name: tripName, members: setupMembers, cities: setupCities };
    state.exchangeRates = rates;
    saveState();

    // GAS URL が入力されていれば招待コードとして保存
    const gasUrlInput = document.getElementById('setup-gas-url');
    if (gasUrlInput && gasUrlInput.value.trim().startsWith('https://')) {
      saveInviteCode(gasUrlInput.value.trim());
    }

    document.getElementById('header-trip-name').textContent = tripName;
    updateInviteCodeDisplay();
    showToast('旅行設定を保存しました！', 'success');

    // 同期ステータスボックスを表示して同期
    const syncBox = document.getElementById('sync-status-box');
    const syncMsg = document.getElementById('sync-status-msg');
    if (syncBox) syncBox.classList.remove('hidden');
    if (syncMsg) syncMsg.textContent = '⏳ スプレッドシートに同期中...';

    syncToGoogleSheets().then(ok => {
      if (syncMsg) {
        syncMsg.textContent = ok
          ? '✅ 同期完了！招待コードをメンバーに共有できます'
          : '⚠️ 同期に失敗しました。GAS URLを確認して「今すぐ同期」を押してください';
      }
    });

    showPage('expenses');
  });

  // 既存データがある場合はフォームに反映
  if (state.trip) {
    populateSetupForm();
  }
}

function populateSetupForm() {
  if (!state.trip) return;
  document.getElementById('trip-name').value = state.trip.name;
  window._setupMembers = [...state.trip.members];
  window._setupCities = [...state.trip.cities];
  window._setupCurrencies = Object.keys(state.exchangeRates);

  renderSetupTags('members-list', window._setupMembers, (i) => {
    window._setupMembers.splice(i, 1);
    renderSetupTags('members-list', window._setupMembers);
  });
  renderSetupTags('cities-list', window._setupCities, (i) => {
    window._setupCities.splice(i, 1);
    renderSetupTags('cities-list', window._setupCities);
  });

  // 通貨チェック状態
  renderCurrencyGrid();
  setTimeout(() => {
    window._setupCurrencies.forEach(code => {
      const cb = document.querySelector(`#curr-${code}`);
      if (cb) {
        cb.checked = true;
        cb.closest('.currency-option').classList.add('selected');
      }
    });
    updateExchangeRateInputs();
  }, 50);
}

function renderSetupTags(containerId, items, onRemove) {
  const container = document.getElementById(containerId);
  container.innerHTML = items.map((item, i) =>
    `<span class="tag">${item}<button class="tag-remove" data-index="${i}">&times;</button></span>`
  ).join('');
  if (onRemove) {
    container.querySelectorAll('.tag-remove').forEach(btn => {
      btn.addEventListener('click', () => onRemove(parseInt(btn.dataset.index)));
    });
  }
}

// よく使う通貨（最初に表示）
const FEATURED_CURRENCIES = ['JPY', 'USD', 'EUR', 'KRW', 'TWD', 'CNY', 'HKD', 'THB', 'GBP', 'AUD'];

function renderCurrencyGrid() {
  const grid = document.getElementById('currencies-select');
  if (!window._setupCurrencies) window._setupCurrencies = [];
  if (!window._setupCurrencies.includes('JPY')) window._setupCurrencies.push('JPY');

  const selectedCodes = window._setupCurrencies;
  const featured = CONFIG.CURRENCIES.filter(c => FEATURED_CURRENCIES.includes(c.code));
  const others = CONFIG.CURRENCIES.filter(c => !FEATURED_CURRENCIES.includes(c.code));

  // 選択済みの通貨は「その他」に入っていても最初から表示する
  const alreadySelected = others.filter(c => selectedCodes.includes(c.code));
  const trueOthers = others.filter(c => !selectedCodes.includes(c.code));

  const makeCurrencyLabel = (c) =>
    `<label class="currency-option" for="curr-${c.code}">
      <input type="checkbox" id="curr-${c.code}" value="${c.code}"
        ${c.code === 'JPY' ? 'checked disabled' : (selectedCodes.includes(c.code) ? 'checked' : '')}>
      <span>${c.symbol} ${c.name}</span>
    </label>`;

  grid.innerHTML =
    featured.map(makeCurrencyLabel).join('') +
    alreadySelected.map(makeCurrencyLabel).join('') +
    `<div id="currency-more-section" class="hidden">${trueOthers.map(makeCurrencyLabel).join('')}</div>` +
    `<button type="button" id="btn-currency-more" class="btn-currency-more">▼ もっと見る（${trueOthers.length}通貨）</button>`;

  // 「もっと見る」ボタン
  const moreBtn = grid.querySelector('#btn-currency-more');
  const moreSection = grid.querySelector('#currency-more-section');
  moreBtn.addEventListener('click', () => {
    const isHidden = moreSection.classList.contains('hidden');
    moreSection.classList.toggle('hidden', !isHidden);
    moreBtn.textContent = isHidden
      ? `▲ 閉じる`
      : `▼ もっと見る（${trueOthers.length}通貨）`;
  });

  // 選択済みをハイライト
  grid.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    if (cb.checked) cb.closest('.currency-option').classList.add('selected');
    cb.addEventListener('change', () => {
      const option = cb.closest('.currency-option');
      if (cb.checked) {
        option.classList.add('selected');
        if (!window._setupCurrencies.includes(cb.value)) window._setupCurrencies.push(cb.value);
      } else {
        option.classList.remove('selected');
        window._setupCurrencies = window._setupCurrencies.filter(c => c !== cb.value);
      }
      updateExchangeRateInputs();
    });
  });
}

function updateExchangeRateInputs() {
  const section = document.getElementById('exchange-rates-section');
  const list = document.getElementById('exchange-rates-list');
  const currencies = window._setupCurrencies.filter(c => c !== 'JPY');

  if (currencies.length === 0) {
    section.classList.add('hidden');
    return;
  }

  section.classList.remove('hidden');
  list.innerHTML = currencies.map(code => {
    const curr = CONFIG.CURRENCIES.find(c => c.code === code);
    const rate = state.exchangeRates[code] || '';
    return `<div class="rate-item">
      <span class="rate-label">${curr ? curr.symbol : ''} ${code}</span>
      <span class="rate-unit">1${code} =</span>
      <input type="number" id="rate-${code}" value="${rate}" placeholder="0" min="0" step="any">
      <span class="rate-unit">円</span>
    </div>`;
  }).join('');
}

// ============================================
// 支出モーダル
// ============================================
function initExpenseModal() {
  const modal = document.getElementById('expense-modal');
  const btnAdd = document.getElementById('btn-add-expense');
  const btnClose = document.getElementById('btn-close-modal');
  const btnSave = document.getElementById('btn-save-expense');
  const btnDelete = document.getElementById('btn-delete-expense');
  const overlay = modal.querySelector('.modal-overlay');

  btnAdd.addEventListener('click', () => openExpenseModal());
  btnClose.addEventListener('click', () => closeExpenseModal());
  overlay.addEventListener('click', () => closeExpenseModal());

  // 入力モード切替
  document.getElementById('btn-mode-total').addEventListener('click', () => setInputMode('total'));
  document.getElementById('btn-mode-individual').addEventListener('click', () => setInputMode('individual'));

  // 日付なしチェック（ブラックアウト表示付き）
  document.getElementById('exp-no-date').addEventListener('change', (e) => {
    const isNoDate = e.target.checked;
    const dateInput = document.getElementById('exp-date');
    const timeInput = document.getElementById('exp-time');
    const dateWrapper = document.getElementById('date-field-wrapper');
    const timeWrapper = document.getElementById('time-field-wrapper');

    dateInput.disabled = isNoDate;
    timeInput.disabled = isNoDate;

    if (isNoDate) {
      dateInput.value = '';
      timeInput.value = '';
      dateWrapper.classList.add('date-fields-disabled');
      timeWrapper.classList.add('date-fields-disabled');
    } else {
      dateInput.value = new Date().toISOString().split('T')[0];
      dateWrapper.classList.remove('date-fields-disabled');
      timeWrapper.classList.remove('date-fields-disabled');
    }
  });

  // 金額入力時のJPY概算表示
  document.getElementById('exp-total-amount').addEventListener('input', updateJpyEstimate);
  document.getElementById('exp-currency').addEventListener('change', updateJpyEstimate);

  // 保存
  btnSave.addEventListener('click', saveExpense);

  // 削除
  btnDelete.addEventListener('click', () => {
    if (editingExpenseId && confirm('この支出を削除しますか？')) {
      state.expenses = state.expenses.filter(e => e.id !== editingExpenseId);
      saveState();
      closeExpenseModal();
      renderExpenses();
      showToast('支出を削除しました', 'info');
    }
  });
}

function openExpenseModal(expenseId = null) {
  const modal = document.getElementById('expense-modal');
  editingExpenseId = expenseId;

  // フォームを初期化
  populateModalSelects();

  if (expenseId) {
    const exp = state.expenses.find(e => e.id === expenseId);
    if (exp) {
      document.getElementById('modal-title').textContent = '支出を編集';
      document.getElementById('btn-delete-expense').classList.remove('hidden');
      fillExpenseForm(exp);
    }
  } else {
    document.getElementById('modal-title').textContent = '支出を追加';
    document.getElementById('btn-delete-expense').classList.add('hidden');
    resetExpenseForm();
  }

  modal.classList.remove('hidden');
}

function closeExpenseModal() {
  document.getElementById('expense-modal').classList.add('hidden');
  editingExpenseId = null;
}

function populateModalSelects() {
  if (!state.trip) return;

  // 都市
  const citySelect = document.getElementById('exp-city');
  citySelect.innerHTML = '<option value="">未選択</option>' +
    state.trip.cities.map(c => `<option value="${c}">${c}</option>`).join('');

  // カテゴリ
  const catSelect = document.getElementById('exp-category');
  catSelect.innerHTML = CONFIG.CATEGORIES.map(c =>
    `<option value="${c.id}">${c.icon} ${c.name}</option>`
  ).join('');

  // 支払者
  const payerSelect = document.getElementById('exp-payer');
  payerSelect.innerHTML = state.trip.members.map(m =>
    `<option value="${m}">${m}</option>`
  ).join('');

  // 通貨
  const currSelect = document.getElementById('exp-currency');
  const activeCurrencies = Object.keys(state.exchangeRates);
  currSelect.innerHTML = activeCurrencies.map(code => {
    const curr = CONFIG.CURRENCIES.find(c => c.code === code);
    return `<option value="${code}">${curr ? curr.symbol : ''} ${code}</option>`;
  }).join('');

  // 対象メンバー
  const targetsDiv = document.getElementById('exp-targets');
  targetsDiv.innerHTML = state.trip.members.map(m =>
    `<label class="checkbox-label">
      <input type="checkbox" value="${m}" checked> ${m}
    </label>`
  ).join('');

  // 個別入力フィールド
  const indDiv = document.getElementById('individual-amounts');
  indDiv.innerHTML = state.trip.members.map(m =>
    `<div class="individual-row">
      <label>${m}</label>
      <input type="number" data-member="${m}" placeholder="0" min="0" step="any">
    </div>`
  ).join('');
}

function resetExpenseForm() {
  document.getElementById('exp-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('exp-time').value = '';
  document.getElementById('exp-no-date').checked = false;
  document.getElementById('exp-date').disabled = false;
  document.getElementById('exp-time').disabled = false;
  document.getElementById('date-field-wrapper').classList.remove('date-fields-disabled');
  document.getElementById('time-field-wrapper').classList.remove('date-fields-disabled');
  document.getElementById('exp-city').value = '';
  document.getElementById('exp-total-amount').value = '';
  document.getElementById('exp-memo').value = '';
  document.getElementById('exp-jpy-estimate').textContent = '';
  setInputMode('total');

  // 全メンバーをチェック
  document.querySelectorAll('#exp-targets input').forEach(cb => cb.checked = true);
}

function fillExpenseForm(exp) {
  if (exp.date) {
    document.getElementById('exp-date').value = exp.date;
    document.getElementById('exp-no-date').checked = false;
    document.getElementById('exp-date').disabled = false;
    document.getElementById('exp-time').disabled = false;
    document.getElementById('date-field-wrapper').classList.remove('date-fields-disabled');
    document.getElementById('time-field-wrapper').classList.remove('date-fields-disabled');
  } else {
    document.getElementById('exp-date').value = '';
    document.getElementById('exp-no-date').checked = true;
    document.getElementById('exp-date').disabled = true;
    document.getElementById('exp-time').disabled = true;
    document.getElementById('date-field-wrapper').classList.add('date-fields-disabled');
    document.getElementById('time-field-wrapper').classList.add('date-fields-disabled');
  }
  document.getElementById('exp-time').value = exp.time || '';
  document.getElementById('exp-city').value = exp.city || '';
  document.getElementById('exp-category').value = exp.category;
  document.getElementById('exp-payer').value = exp.payer;
  document.getElementById('exp-currency').value = exp.currency;
  document.getElementById('exp-memo').value = exp.memo || '';

  if (exp.mode === 'individual') {
    setInputMode('individual');
    if (exp.individualAmounts) {
      Object.entries(exp.individualAmounts).forEach(([member, amount]) => {
        const input = document.querySelector(`#individual-amounts input[data-member="${member}"]`);
        if (input) input.value = amount;
      });
    }
  } else {
    setInputMode('total');
    document.getElementById('exp-total-amount').value = exp.totalAmount || '';
  }

  // 対象メンバー
  document.querySelectorAll('#exp-targets input').forEach(cb => {
    cb.checked = exp.targets ? exp.targets.includes(cb.value) : true;
  });

  updateJpyEstimate();
}

function setInputMode(mode) {
  document.getElementById('input-total').classList.toggle('hidden', mode !== 'total');
  document.getElementById('input-individual').classList.toggle('hidden', mode !== 'individual');
  document.getElementById('btn-mode-total').classList.toggle('active', mode === 'total');
  document.getElementById('btn-mode-individual').classList.toggle('active', mode === 'individual');
}

function updateJpyEstimate() {
  const currency = document.getElementById('exp-currency').value;
  const amount = parseFloat(document.getElementById('exp-total-amount').value) || 0;
  const estimate = document.getElementById('exp-jpy-estimate');

  if (currency === 'JPY' || !amount) {
    estimate.textContent = '';
    return;
  }

  const rate = state.exchangeRates[currency] || 0;
  if (rate > 0) {
    const jpy = Math.round(amount * rate);
    estimate.textContent = `≒ ¥${jpy.toLocaleString()}`;
  }
}

function saveExpense() {
  const noDate = document.getElementById('exp-no-date').checked;
  const date = noDate ? '' : document.getElementById('exp-date').value;
  const time = noDate ? '' : document.getElementById('exp-time').value;
  const city = document.getElementById('exp-city').value;
  const category = document.getElementById('exp-category').value;
  const payer = document.getElementById('exp-payer').value;
  const currency = document.getElementById('exp-currency').value;
  const memo = document.getElementById('exp-memo').value.trim();

  const isTotalMode = !document.getElementById('input-total').classList.contains('hidden');
  let totalAmount = 0;
  let individualAmounts = {};
  let mode = 'total';

  if (isTotalMode) {
    totalAmount = parseFloat(document.getElementById('exp-total-amount').value) || 0;
    if (totalAmount <= 0) {
      showToast('金額を入力してください', 'error');
      return;
    }
  } else {
    mode = 'individual';
    document.querySelectorAll('#individual-amounts input').forEach(input => {
      const val = parseFloat(input.value) || 0;
      if (val > 0) individualAmounts[input.dataset.member] = val;
    });
    totalAmount = Object.values(individualAmounts).reduce((s, v) => s + v, 0);
    if (totalAmount <= 0) {
      showToast('少なくとも1人の金額を入力してください', 'error');
      return;
    }
  }

  const targets = [];
  document.querySelectorAll('#exp-targets input:checked').forEach(cb => targets.push(cb.value));
  if (targets.length === 0) {
    showToast('対象メンバーを選択してください', 'error');
    return;
  }

  const expense = {
    id: editingExpenseId || `exp_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    date, time, city, category, payer, currency,
    mode, totalAmount, individualAmounts, targets, memo,
    createdAt: editingExpenseId ?
      (state.expenses.find(e => e.id === editingExpenseId) || {}).createdAt || new Date().toISOString() :
      new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (editingExpenseId) {
    const idx = state.expenses.findIndex(e => e.id === editingExpenseId);
    if (idx >= 0) state.expenses[idx] = expense;
  } else {
    state.expenses.push(expense);
  }

  saveState();
  closeExpenseModal();
  renderExpenses();
  showToast(editingExpenseId ? '支出を更新しました' : '支出を追加しました', 'success');
}

// ============================================
// 支出一覧画面
// ============================================
let _sortOrder = 'asc'; // 'asc' | 'desc'
let _manualCompact = null; // null=auto, true=強制コンパクト, false=強制通常

function renderExpenses() {
  if (!state.trip) return;

  const container = document.getElementById('expenses-container');
  let expenses = [...state.expenses];

  // フィルター
  const filterDate = document.getElementById('filter-date').value;
  const filterCity = document.getElementById('filter-city').value;
  const filterCat = document.getElementById('filter-category').value;
  const filterPayer = document.getElementById('filter-payer').value;

  if (filterDate) {
    if (filterDate === '__nodate__') expenses = expenses.filter(e => !e.date);
    else expenses = expenses.filter(e => e.date === filterDate);
  }
  if (filterCity) {
    if (filterCity === '__nocity__') expenses = expenses.filter(e => !e.city);
    else expenses = expenses.filter(e => e.city === filterCity);
  }
  if (filterCat) expenses = expenses.filter(e => e.category === filterCat);
  if (filterPayer) expenses = expenses.filter(e => e.payer === filterPayer);

  updateFilterOptions();
  updateSortBar(expenses.length);

  // サマリー更新
  const totalJpy = expenses.reduce((s, e) => s + calcJpy(e), 0);
  document.getElementById('total-expense').textContent = `≒ ¥${Math.round(totalJpy).toLocaleString()}`;
  document.getElementById('expense-count').textContent = `${expenses.length}件`;

  // 通貨別合計
  const currTotals = {};
  expenses.forEach(e => {
    if (!currTotals[e.currency]) currTotals[e.currency] = 0;
    currTotals[e.currency] += e.totalAmount;
  });
  const breakdown = document.getElementById('currency-breakdown');
  const entries = Object.entries(currTotals);
  if (entries.length === 0) {
    breakdown.innerHTML = '<span class="summary-empty-curr">—</span>';
  } else {
    breakdown.innerHTML = entries.map(([code, total]) => {
      const curr = CONFIG.CURRENCIES.find(c => c.code === code);
      const sym = curr ? curr.symbol : '';
      const jpy = state.exchangeRates[code] ? Math.round(total * state.exchangeRates[code]) : null;
      const jpyStr = (jpy !== null && code !== 'JPY') ? `<span class="curr-jpy-hint">≒¥${jpy.toLocaleString()}</span>` : '';
      return `<div class="curr-line">
        <span class="curr-amount">${sym}${Math.round(total).toLocaleString()} <span class="curr-code">${code}</span></span>
        ${jpyStr}
      </div>`;
    }).join('');
  }

  if (expenses.length === 0) {
    container.innerHTML = '<p class="empty-message">まだ支出がありません。<br>右下の「＋」ボタンから追加しましょう！</p>';
    return;
  }

  // 21件以上でultra-compact自動適用（手動上書き優先）
  const isUltraCompact = _manualCompact !== null ? _manualCompact : expenses.length >= 21;
  container.classList.toggle('ultra-compact', isUltraCompact);

  // 日付でグループ化
  const groups = {};
  expenses.forEach(e => {
    const key = e.date || '__nodate__';
    if (!groups[key]) groups[key] = [];
    groups[key].push(e);
  });

  // 日付ソート（昇順 or 降順、日付なしは常に最後）
  const sortedKeys = Object.keys(groups).sort((a, b) => {
    if (a === '__nodate__') return 1;
    if (b === '__nodate__') return -1;
    return _sortOrder === 'asc' ? a.localeCompare(b) : b.localeCompare(a);
  });

  let html = '';
  sortedKeys.forEach(key => {
    const dayItems = groups[key];
    const dayTotal = dayItems.reduce((s, e) => s + calcJpy(e), 0);
    const label = key === '__nodate__' ? '📅 日付なし' : formatDate(key);
    const totalLabel = dayTotal > 0 ? `≒ ¥${Math.round(dayTotal).toLocaleString()}` : '';

    html += `<div class="date-group-header">
      <span>${label}</span>
      ${totalLabel ? `<span class="date-group-total">${totalLabel}</span>` : ''}
    </div>`;

    // 時刻昇順でソート（昇順モード）、時刻なしは後ろ
    dayItems
      .sort((a, b) => {
        const ta = a.time || '99:99';
        const tb = b.time || '99:99';
        return ta.localeCompare(tb);
      })
      .forEach(exp => { html += renderExpenseCard(exp); });
  });

  container.innerHTML = html;

  // タップで展開/折りたたみ
  container.querySelectorAll('.expense-card').forEach(card => {
    card.querySelector('.expense-card-row').addEventListener('click', () => {
      const isExpanded = card.classList.contains('expanded');
      // 他のカードを全部閉じる
      container.querySelectorAll('.expense-card.expanded').forEach(c => c.classList.remove('expanded'));
      if (!isExpanded) card.classList.add('expanded');
    });
    // 編集ボタン
    const editBtn = card.querySelector('.btn-edit-inline');
    if (editBtn) editBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openExpenseModal(card.dataset.id);
    });
    // 削除ボタン
    const delBtn = card.querySelector('.btn-delete-inline');
    if (delBtn) delBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (confirm('この支出を削除しますか？')) {
        state.expenses = state.expenses.filter(e => e.id !== card.dataset.id);
        saveState();
        renderExpenses();
        showToast('支出を削除しました', 'info');
      }
    });
  });
}

function renderExpenseCard(exp) {
  const cat = CONFIG.CATEGORIES.find(c => c.id === exp.category) || { icon: '📦', name: 'その他', color: '#607D8B' };
  const curr = CONFIG.CURRENCIES.find(c => c.code === exp.currency) || { symbol: '' };
  const jpyAmount = Math.round(calcJpy(exp));
  const cityLabel = exp.city || '未設定';
  const timeLabel = exp.time || '';
  const targetsLabel = (exp.targets || []).join('・');
  const origLabel = exp.currency === 'JPY' ? '' : `${curr.symbol}${Number(exp.totalAmount).toLocaleString()} ${exp.currency}`;

  // 行タイトル：カテゴリ名 + メモ（あれば）
  const titleText = exp.memo
    ? `${cat.name}  <span style="font-weight:400;color:#90A4AE;font-size:0.75em;">${escapeHtml(exp.memo)}</span>`
    : cat.name;

  return `<div class="expense-card" data-id="${exp.id}" style="border-left-color:${cat.color}">
    <div class="expense-card-row">
      <span class="expense-card-icon">${cat.icon}</span>
      <div class="expense-card-main">
        <div class="expense-card-title">${titleText}</div>
        <div class="expense-card-sub">
          <span>👤 ${exp.payer}</span>
          ${cityLabel !== '未設定' ? `<span>🏙️ ${cityLabel}</span>` : ''}
          ${timeLabel ? `<span>⏰ ${timeLabel}</span>` : ''}
        </div>
      </div>
      <div class="expense-card-right">
        <span class="expense-card-jpy">¥${jpyAmount.toLocaleString()}</span>
        ${origLabel ? `<span class="expense-card-orig">${origLabel}</span>` : ''}
      </div>
    </div>
    <div class="expense-card-detail">
      <div class="expense-card-detail-grid">
        <span>📅 <strong>${exp.date || '日付なし'}</strong>${timeLabel ? ' ' + timeLabel : ''}</span>
        <span>🏙️ <strong>${cityLabel}</strong></span>
        <span>👤 支払: <strong>${exp.payer}</strong></span>
        <span>👥 対象: <strong>${targetsLabel}</strong></span>
        <span>💴 ${curr.symbol || '¥'}${Number(exp.totalAmount).toLocaleString()} ${exp.currency}</span>
        <span>≒ <strong>¥${jpyAmount.toLocaleString()}</strong></span>
      </div>
      ${exp.memo ? `<div class="expense-card-memo-detail">📝 ${escapeHtml(exp.memo)}</div>` : ''}
      <div class="expense-card-detail-actions">
        <button class="btn-delete-inline">🗑️ 削除</button>
        <button class="btn-edit-inline">✏️ 編集</button>
      </div>
    </div>
  </div>`;
}

function updateSortBar(count) {
  // ソートバーが既にあれば更新のみ
  let sortBar = document.getElementById('expenses-sort-bar');
  if (!sortBar) {
    const container = document.getElementById('expenses-container');
    sortBar = document.createElement('div');
    sortBar.id = 'expenses-sort-bar';
    sortBar.className = 'sort-bar';
    container.parentNode.insertBefore(sortBar, container);
  }

  const compactActive = _manualCompact === true ? 'active' : '';
  sortBar.innerHTML = `
    <span>並び順:</span>
    <select id="sort-order-select">
      <option value="asc" ${_sortOrder === 'asc' ? 'selected' : ''}>日付 古い順</option>
      <option value="desc" ${_sortOrder === 'desc' ? 'selected' : ''}>日付 新しい順</option>
    </select>
    <span style="margin-left:4px;color:#B0BEC5;">${count}件</span>
    <button class="compact-toggle ${compactActive}" id="btn-compact-toggle">
      ☰ ${_manualCompact === false ? '詳細' : 'コンパクト'}
    </button>
  `;
  sortBar.querySelector('#sort-order-select').onchange = (e) => {
    _sortOrder = e.target.value;
    renderExpenses();
  };
  sortBar.querySelector('#btn-compact-toggle').onclick = () => {
    if (_manualCompact === null) {
      // autoから手動コンパクトへ
      _manualCompact = count < 21 ? true : false;
    } else if (_manualCompact === true) {
      _manualCompact = false;
    } else {
      _manualCompact = null;
    }
    renderExpenses();
  };
}

function updateFilterOptions() {
  // 日付
  const dateSelect = document.getElementById('filter-date');
  const currentDate = dateSelect.value;
  const dates = [...new Set(state.expenses.map(e => e.date))].filter(Boolean).sort().reverse();
  const hasNoDate = state.expenses.some(e => !e.date);
  dateSelect.innerHTML = '<option value="">日付で絞り込み</option>' +
    dates.map(d => `<option value="${d}">${formatDate(d)}</option>`).join('') +
    (hasNoDate ? '<option value="__nodate__">日付なし</option>' : '');
  dateSelect.value = currentDate;

  // 都市
  const citySelect = document.getElementById('filter-city');
  const currentCity = citySelect.value;
  const cities = state.trip ? state.trip.cities : [];
  const hasNoCity = state.expenses.some(e => !e.city);
  citySelect.innerHTML = '<option value="">都市</option>' +
    cities.map(c => `<option value="${c}">${c}</option>`).join('') +
    (hasNoCity ? '<option value="__nocity__">都市未設定</option>' : '');
  citySelect.value = currentCity;

  // カテゴリ
  const catSelect = document.getElementById('filter-category');
  const currentCat = catSelect.value;
  catSelect.innerHTML = '<option value="">カテゴリ</option>' +
    CONFIG.CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  catSelect.value = currentCat;

  // 支払者
  const payerSelect = document.getElementById('filter-payer');
  const currentPayer = payerSelect.value;
  const members = state.trip ? state.trip.members : [];
  payerSelect.innerHTML = '<option value="">支払者</option>' +
    members.map(m => `<option value="${m}">${m}</option>`).join('');
  payerSelect.value = currentPayer;

  // フィルター変更イベント
  [dateSelect, citySelect, catSelect, payerSelect].forEach(sel => {
    sel.onchange = () => renderExpenses();
  });
}

// ============================================
// 集計・ダッシュボード
// ============================================
function renderDashboard() {
  if (!state.trip) return;

  renderMemberSummary();
  renderDailyChart();
  renderCategoryChart();
  renderCityChart();

  // フィルター選択肢
  const memberFilter = document.getElementById('chart-member-filter');
  const cityMemberFilter = document.getElementById('chart-city-member-filter');
  [memberFilter, cityMemberFilter].forEach(sel => {
    sel.innerHTML = '<option value="">全員</option>' +
      state.trip.members.map(m => `<option value="${m}">${m}</option>`).join('');
  });
  memberFilter.onchange = () => renderCategoryChart();
  cityMemberFilter.onchange = () => renderCityChart();
}

function renderMemberSummary() {
  const container = document.getElementById('member-summary');
  if (!state.trip) { container.innerHTML = ''; return; }

  const html = state.trip.members.map(member => {
    // 各通貨での支払合計
    const currencyTotals = {};
    let jpyTotal = 0;

    state.expenses.forEach(exp => {
      if (exp.payer === member) {
        if (!currencyTotals[exp.currency]) currencyTotals[exp.currency] = 0;
        currencyTotals[exp.currency] += exp.totalAmount;
        jpyTotal += calcJpy(exp);
      }
    });

    const currencyLines = Object.entries(currencyTotals).map(([code, amt]) => {
      const curr = CONFIG.CURRENCIES.find(c => c.code === code);
      return `${curr ? curr.symbol : ''}${Math.round(amt).toLocaleString()} ${code}`;
    }).join(' / ') || 'なし';

    // 立替計算
    const { paid, owed } = calcMemberBalance(member);

    return `<div class="member-summary-item">
      <div class="member-name">👤 ${member}</div>
      <div class="member-total">¥${Math.round(jpyTotal).toLocaleString()}</div>
      <div class="member-stats">
        <span>通貨別: ${currencyLines}</span>
        <span>立替額: ¥${Math.round(Math.max(0, paid - owed)).toLocaleString()}</span>
      </div>
    </div>`;
  }).join('');

  container.innerHTML = html || '<p class="empty-message">データがありません</p>';
}

function renderDailyChart() {
  const canvas = document.getElementById('chart-daily');
  if (chartDaily) chartDaily.destroy();

  // 日付別・カテゴリ別集計
  const dateMap = {};
  state.expenses.forEach(exp => {
    const key = exp.date || '未設定';
    if (!dateMap[key]) dateMap[key] = {};
    if (!dateMap[key][exp.category]) dateMap[key][exp.category] = 0;
    dateMap[key][exp.category] += calcJpy(exp);
  });

  const labels = Object.keys(dateMap).sort((a, b) => {
    if (a === '未設定') return 1;
    if (b === '未設定') return -1;
    return a.localeCompare(b);
  });

  const datasets = CONFIG.CATEGORIES.map(cat => ({
    label: cat.name,
    data: labels.map(d => Math.round(dateMap[d][cat.id] || 0)),
    backgroundColor: cat.color,
  }));

  chartDaily = new Chart(canvas, {
    type: 'bar',
    data: { labels: labels.map(d => d === '未設定' ? d : formatDateShort(d)), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { font: { size: 11 } } } },
      scales: {
        x: { stacked: true },
        y: { stacked: true, ticks: { callback: v => `¥${v.toLocaleString()}` } }
      }
    }
  });
}

function renderCategoryChart() {
  const canvas = document.getElementById('chart-category');
  if (chartCategory) chartCategory.destroy();

  const memberFilter = document.getElementById('chart-member-filter').value;
  const totals = {};

  state.expenses.forEach(exp => {
    if (memberFilter && exp.payer !== memberFilter) return;
    if (!totals[exp.category]) totals[exp.category] = 0;
    totals[exp.category] += calcJpy(exp);
  });

  const cats = CONFIG.CATEGORIES.filter(c => totals[c.id]);
  chartCategory = new Chart(canvas, {
    type: 'pie',
    data: {
      labels: cats.map(c => `${c.icon} ${c.name}`),
      datasets: [{
        data: cats.map(c => Math.round(totals[c.id])),
        backgroundColor: cats.map(c => c.color),
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 11 } } },
        tooltip: { callbacks: { label: ctx => `¥${ctx.raw.toLocaleString()}` } }
      }
    }
  });
}

function renderCityChart() {
  const canvas = document.getElementById('chart-city');
  if (chartCity) chartCity.destroy();

  const memberFilter = document.getElementById('chart-city-member-filter').value;
  const totals = {};

  state.expenses.forEach(exp => {
    if (memberFilter && exp.payer !== memberFilter) return;
    const city = exp.city || '都市未設定';
    if (!totals[city]) totals[city] = 0;
    totals[city] += calcJpy(exp);
  });

  const cities = Object.keys(totals);
  const colors = ['#2196F3', '#FF9800', '#4CAF50', '#9C27B0', '#E91E63', '#607D8B', '#00BCD4', '#FF5722'];

  chartCity = new Chart(canvas, {
    type: 'pie',
    data: {
      labels: cities,
      datasets: [{
        data: cities.map(c => Math.round(totals[c])),
        backgroundColor: cities.map((_, i) => colors[i % colors.length]),
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 11 } } },
        tooltip: { callbacks: { label: ctx => `¥${ctx.raw.toLocaleString()}` } }
      }
    }
  });
}

// ============================================
// 精算画面
// ============================================
function renderSettlement() {
  if (!state.trip) return;

  // 各メンバーのバランス計算（JPY換算）
  const balances = {};
  state.trip.members.forEach(m => { balances[m] = 0; });

  state.expenses.forEach(exp => {
    const jpyTotal = calcJpy(exp);
    // 支払った人にプラス
    balances[exp.payer] = (balances[exp.payer] || 0) + jpyTotal;

    // 対象メンバーで割り勘
    if (exp.mode === 'individual' && exp.individualAmounts) {
      const rate = state.exchangeRates[exp.currency] || 1;
      Object.entries(exp.individualAmounts).forEach(([member, amount]) => {
        if (exp.targets && exp.targets.includes(member)) {
          balances[member] = (balances[member] || 0) - (amount * rate);
        }
      });
    } else {
      const perPerson = jpyTotal / (exp.targets ? exp.targets.length : 1);
      (exp.targets || []).forEach(member => {
        balances[member] = (balances[member] || 0) - perPerson;
      });
    }
  });

  // 精算計算（最小送金回数アルゴリズム）
  const settlements = calculateMinSettlements(balances);

  // 精算リスト表示
  const listEl = document.getElementById('settlement-list');
  if (settlements.length === 0) {
    listEl.innerHTML = '<p class="empty-message">精算の必要はありません 🎉</p>';
  } else {
    listEl.innerHTML = settlements.map((s, i) => {
      const id = `settle_${i}`;
      const isSettled = state.settlements[id] || false;
      return `<div class="settlement-item ${isSettled ? 'settled' : ''}">
        <div class="settlement-arrow">
          <span class="from">${s.from}</span>
          <span>→</span>
          <span class="to">${s.to}</span>
        </div>
        <span class="settlement-amount">¥${Math.round(s.amount).toLocaleString()}</span>
        <label class="settlement-check">
          <input type="checkbox" data-id="${id}" ${isSettled ? 'checked' : ''}> 済
        </label>
      </div>`;
    }).join('');

    listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.settlements[cb.dataset.id] = cb.checked;
        saveState();
        renderSettlement();
      });
    });
  }

  // バランス表示
  const balanceEl = document.getElementById('balance-list');
  balanceEl.innerHTML = state.trip.members.map(member => {
    const bal = Math.round(balances[member] || 0);
    const cls = bal >= 0 ? 'positive' : 'negative';
    const sign = bal >= 0 ? '+' : '';
    return `<div class="balance-item">
      <span class="balance-name">👤 ${member}</span>
      <span class="balance-amount ${cls}">${sign}¥${bal.toLocaleString()}</span>
    </div>`;
  }).join('');

  // コピーボタン
  document.getElementById('btn-copy-settlement').onclick = () => {
    const tripName = state.trip ? state.trip.name : '旅行';
    let text = `【${tripName} 精算結果】\n`;
    text += `━━━━━━━━━━━━\n`;
    settlements.forEach(s => {
      text += `${s.from} → ${s.to}：¥${Math.round(s.amount).toLocaleString()}\n`;
    });
    text += `━━━━━━━━━━━━\n`;
    text += `合計${state.expenses.length}件の支出`;

    navigator.clipboard.writeText(text).then(() => {
      showToast('精算結果をコピーしました！', 'success');
    }).catch(() => {
      showToast('コピーに失敗しました', 'error');
    });
  };
}

function calculateMinSettlements(balances) {
  // 正（受け取る人）と負（払う人）に分ける
  const debtors = []; // 払う人
  const creditors = []; // 受け取る人

  Object.entries(balances).forEach(([name, bal]) => {
    const rounded = Math.round(bal);
    if (rounded < -1) debtors.push({ name, amount: -rounded });
    else if (rounded > 1) creditors.push({ name, amount: rounded });
  });

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const settlements = [];
  let di = 0, ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const transfer = Math.min(debtors[di].amount, creditors[ci].amount);
    if (transfer > 1) {
      settlements.push({
        from: debtors[di].name,
        to: creditors[ci].name,
        amount: transfer
      });
    }
    debtors[di].amount -= transfer;
    creditors[ci].amount -= transfer;
    if (debtors[di].amount < 1) di++;
    if (creditors[ci].amount < 1) ci++;
  }

  return settlements;
}

function calcMemberBalance(member) {
  let paid = 0;
  let owed = 0;

  state.expenses.forEach(exp => {
    const jpyTotal = calcJpy(exp);
    if (exp.payer === member) paid += jpyTotal;
    if (exp.targets && exp.targets.includes(member)) {
      if (exp.mode === 'individual' && exp.individualAmounts && exp.individualAmounts[member]) {
        owed += exp.individualAmounts[member] * (state.exchangeRates[exp.currency] || 1);
      } else {
        owed += jpyTotal / exp.targets.length;
      }
    }
  });

  return { paid, owed };
}

// ============================================
// レビュー画面
// ============================================
function initReview() {
  // 星評価
  document.querySelectorAll('#star-rating .star').forEach(star => {
    star.addEventListener('click', () => {
      state.reviews.rating = parseInt(star.dataset.value);
      saveState();
      updateStars();
    });
  });

  // ハイライト
  document.getElementById('review-highlight').addEventListener('blur', () => {
    state.reviews.highlight = document.getElementById('review-highlight').value;
    saveState();
  });

  // コメント追加
  document.getElementById('btn-add-review').addEventListener('click', () => {
    const member = document.getElementById('review-member').value;
    if (!member) { showToast('メンバーを選択してください', 'error'); return; }
    document.getElementById('review-modal').classList.remove('hidden');
    window._reviewMember = member;
  });

  document.getElementById('btn-save-review').addEventListener('click', () => {
    const text = document.getElementById('review-text').value.trim();
    if (!text) { showToast('コメントを入力してください', 'error'); return; }
    state.reviews.comments.push({
      id: `rev_${Date.now()}`,
      member: window._reviewMember,
      text,
      createdAt: new Date().toISOString()
    });
    saveState();
    document.getElementById('review-modal').classList.add('hidden');
    document.getElementById('review-text').value = '';
    renderReviews();
    showToast('コメントを追加しました', 'success');
  });

  document.querySelector('.btn-close-review-modal').addEventListener('click', () => {
    document.getElementById('review-modal').classList.add('hidden');
  });

  // 写真追加
  document.getElementById('btn-add-photo').addEventListener('click', () => {
    const url = document.getElementById('photo-url').value.trim();
    if (!url) return;
    state.reviews.photos.push({ id: `photo_${Date.now()}`, url });
    saveState();
    document.getElementById('photo-url').value = '';
    renderReviews();
  });
}

function renderReviews() {
  if (!state.trip) return;

  // 星評価
  updateStars();

  // ハイライト
  document.getElementById('review-highlight').value = state.reviews.highlight || '';

  // メンバー選択
  const memberSelect = document.getElementById('review-member');
  memberSelect.innerHTML = '<option value="">メンバーを選択</option>' +
    state.trip.members.map(m => `<option value="${m}">${m}</option>`).join('');

  // コメント
  const list = document.getElementById('reviews-list');
  list.innerHTML = state.reviews.comments.map(c =>
    `<div class="review-item">
      <div class="review-author">💬 ${c.member}</div>
      <div class="review-content">${escapeHtml(c.text)}</div>
      <button class="review-delete" data-id="${c.id}">&times;</button>
    </div>`
  ).join('') || '<p class="empty-message">まだコメントがありません</p>';

  list.querySelectorAll('.review-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      state.reviews.comments = state.reviews.comments.filter(c => c.id !== btn.dataset.id);
      saveState();
      renderReviews();
    });
  });

  // 写真
  const gallery = document.getElementById('photo-gallery');
  gallery.innerHTML = state.reviews.photos.map(p =>
    `<div class="photo-item">
      <img src="${escapeHtml(p.url)}" alt="旅行写真" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2260%22>🖼️</text></svg>'">
      <button class="photo-delete" data-id="${p.id}">&times;</button>
    </div>`
  ).join('');

  gallery.querySelectorAll('.photo-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      state.reviews.photos = state.reviews.photos.filter(p => p.id !== btn.dataset.id);
      saveState();
      renderReviews();
    });
  });
}

function updateStars() {
  document.querySelectorAll('#star-rating .star').forEach(star => {
    star.classList.toggle('active', parseInt(star.dataset.value) <= state.reviews.rating);
  });
}

// ============================================
// ユーティリティ
// ============================================
function calcJpy(expense) {
  const rate = state.exchangeRates[expense.currency] || 1;
  return expense.totalAmount * rate;
}

function formatDate(dateStr) {
  if (!dateStr) return '日付なし';
  const d = new Date(dateStr + 'T00:00:00');
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const weekday = weekdays[d.getDay()];
  return `${month}/${day}（${weekday}）`;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '未設定';
  const d = new Date(dateStr + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ============================================
// 招待コード画面
// ============================================
function initInviteScreen() {
  const btnJoin = document.getElementById('btn-join-trip');
  const btnCreate = document.getElementById('btn-create-trip');
  if (!btnJoin || !btnCreate) return;

  btnJoin.addEventListener('click', async () => {
    const input = document.getElementById('invite-code-input');
    const code = input ? input.value.trim() : '';
    if (!code) {
      showToast('招待コードを入力してください', 'error');
      return;
    }
    if (!code.startsWith('https://')) {
      showToast('正しいURLを入力してください（https://から始まるもの）', 'error');
      return;
    }

    saveInviteCode(code);
    showLoading(true);

    try {
      // GASからデータを取得
      const res = await fetch(`${code}?action=get`, { redirect: 'follow' });
      if (!res.ok) throw new Error('接続失敗');
      const data = await res.json();

      if (data.trip && data.trip.name) {
        // ✅ 旅行データあり → 参加成功
        state.trip = data.trip;
        state.expenses = data.expenses || [];
        state.exchangeRates = data.exchangeRates || {};
        saveState();
        document.getElementById('header-trip-name').textContent = state.trip.name;
        showToast(`「${state.trip.name}」に参加しました！`, 'success');
        showPage('expenses');
      } else {
        // ❌ GASは繋がったがデータが空
        // → 管理者がまだ同期していない。設定画面ではなく招待画面に留まる
        clearInviteCode();
        showInviteError(
          '旅行データがまだ同期されていません。\n\n管理者が「設定画面 → スプレッドシートに同期」を完了してから、再度お試しください。'
        );
      }
    } catch (e) {
      clearInviteCode();
      showInviteError('接続に失敗しました。URLが正しいか確認してください。\n\n【よくある原因】\n・URLの末尾に余分な文字が入っている\n・GASのアクセス設定が「全員」になっていない');
    } finally {
      showLoading(false);
    }
  });

  btnCreate.addEventListener('click', () => {
    showPage('setup');
    // GAS URL入力欄にフォーカスを案内
    setTimeout(() => {
      const el = document.getElementById('setup-gas-url');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
  });
}

function showInviteError(message) {
  const errEl = document.getElementById('invite-error-msg');
  if (errEl) {
    errEl.textContent = message;
    errEl.classList.remove('hidden');
    errEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else {
    alert(message);
  }
}

function updateInviteCodeDisplay() {
  const el = document.getElementById('current-invite-code');
  if (!el) return;
  const code = getInviteCode();
  if (code) {
    el.value = code;
  } else {
    el.value = '（未設定）スプレッドシートのGAS URLを設定してください';
  }
}

function copyInviteCode() {
  const code = getInviteCode();
  if (!code) {
    showToast('招待コードが設定されていません', 'error');
    return;
  }
  navigator.clipboard.writeText(code).then(() => {
    showToast('招待コードをコピーしました！LINEなどで共有してください 📋', 'success');
  }).catch(() => {
    const el = document.getElementById('current-invite-code');
    if (el) { el.select(); document.execCommand('copy'); }
    showToast('コピーしました！', 'success');
  });
}

function switchTrip() {
  if (!confirm('別の旅行に切り替えます。現在のデータはスプレッドシートに保存されています。\n\n切り替えますか？')) return;
  clearInviteCode();
  state.trip = null;
  state.expenses = [];
  state.exchangeRates = {};
  state.rateHistory = [];
  state.reviews = { rating: 0, highlight: '', comments: [], photos: [] };
  state.settlements = {};
  state.itinerary = { startDate: '', endDate: '', events: {} };
  saveState();
  document.getElementById('header-trip-name').textContent = '旅行予算管理';
  showToast('切り替えました。招待コードを入力してください。', 'info');
  showPage('invite');
}

function showLoading(show) {
  const el = document.getElementById('loading-overlay');
  if (el) el.classList.toggle('hidden', !show);
}

// --- Google Sheets API同期（オプション） ---
async function syncToGoogleSheets() {
  const endpoint = getApiEndpoint();
  if (!endpoint || endpoint.includes('YOUR_DEPLOYMENT_ID')) {
    console.log('API未設定のためスキップ');
    return false;
  }

  try {
    // ⚠️ Content-Typeを指定しない（text/plain扱いにしてCORSプリフライトを回避）
    const response = await fetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        action: 'sync',
        trip: state.trip,
        expenses: state.expenses,
        exchangeRates: state.exchangeRates,
        reviews: state.reviews
      })
    });

    if (response.ok || response.type === 'opaque') {
      return true;  // 成功（opaqueはno-corsの場合）
    }
    return false;
  } catch (error) {
    console.error('同期エラー:', error);
    const queue = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.SYNC_QUEUE) || '[]');
    queue.push({ timestamp: new Date().toISOString(), data: state });
    localStorage.setItem(CONFIG.STORAGE_KEYS.SYNC_QUEUE, JSON.stringify(queue));
    return false;  // 失敗
  }
}

// 手動同期ボタン
async function manualSync() {
  const syncMsg = document.getElementById('sync-status-msg');
  if (syncMsg) syncMsg.textContent = '⏳ 同期中...';
  const ok = await syncToGoogleSheets();
  if (syncMsg) {
    syncMsg.textContent = ok
      ? '✅ 同期完了！招待コードをメンバーに共有できます'
      : '⚠️ 同期に失敗しました。GAS URLとGASのアクセス設定（全員）を確認してください';
  }
  if (ok) showToast('スプレッドシートに同期しました ✅', 'success');
  else showToast('同期失敗。GAS URLを確認してください', 'error');
}

// オンライン復帰時の同期
window.addEventListener('online', () => {
  const queue = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.SYNC_QUEUE) || '[]');
  if (queue.length > 0) {
    syncToGoogleSheets();
    localStorage.setItem(CONFIG.STORAGE_KEYS.SYNC_QUEUE, '[]');
  }
});

// ============================================
// CSVエクスポート
// ============================================
function exportCSV() {
  if (!state.expenses.length) {
    showToast('エクスポートするデータがありません', 'error');
    return;
  }

  const BOM = '\uFEFF'; // Excel用BOM
  const header = ['日付', '時刻', '都市', 'カテゴリ', '支払者', '通貨', '金額', '円換算', '対象者', 'メモ'];
  const rows = state.expenses.map(exp => {
    const cat = CONFIG.CATEGORIES.find(c => c.id === exp.category);
    return [
      exp.date || '未設定',
      exp.time || '',
      exp.city || '未設定',
      cat ? cat.name : exp.category,
      exp.payer,
      exp.currency,
      exp.totalAmount,
      Math.round(calcJpy(exp)),
      (exp.targets || []).join('/'),
      `"${(exp.memo || '').replace(/"/g, '""')}"`
    ].join(',');
  });

  const csv = BOM + header.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.trip ? state.trip.name : '旅行'}_支出データ.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSVをダウンロードしました', 'success');
}

// ============================================
// JSONバックアップ / 復元
// ============================================
function exportBackup() {
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    trip: state.trip,
    expenses: state.expenses,
    exchangeRates: state.exchangeRates,
    rateHistory: state.rateHistory,
    reviews: state.reviews,
    settlements: state.settlements,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.trip ? state.trip.name : '旅行'}_バックアップ_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('バックアップをダウンロードしました', 'success');
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.trip || !data.expenses) {
          showToast('無効なバックアップファイルです', 'error');
          return;
        }
        if (!confirm('現在のデータを上書きします。よろしいですか？')) return;
        state.trip = data.trip;
        state.expenses = data.expenses || [];
        state.exchangeRates = data.exchangeRates || {};
        state.rateHistory = data.rateHistory || [];
        state.reviews = data.reviews || { rating: 0, highlight: '', comments: [], photos: [] };
        state.settlements = data.settlements || {};
        saveState();
        document.getElementById('header-trip-name').textContent = state.trip.name;
        showPage('expenses');
        showToast('バックアップを復元しました！', 'success');
      } catch (err) {
        showToast('ファイルの読み込みに失敗しました', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function resetAllData() {
  if (!confirm('⚠️ 全データを削除します。この操作は取り消せません。\n本当によろしいですか？')) return;
  if (!confirm('最終確認：本当にすべてのデータを消去しますか？')) return;
  Object.values(CONFIG.STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
  location.reload();
}

// ============================================
// 為替レート API 自動取得
// ============================================
async function fetchExchangeRates() {
  const btn = document.getElementById('btn-fetch-rates');
  const selectedCurrencies = (window._setupCurrencies || Object.keys(state.exchangeRates)).filter(c => c !== 'JPY');

  if (selectedCurrencies.length === 0) {
    showToast('JPY以外の通貨を選択してください', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-small"></span> 取得中...';

  try {
    // 無料API: open.er-api.com（キー不要）
    const response = await fetch('https://open.er-api.com/v6/latest/JPY');
    if (!response.ok) throw new Error('API応答エラー');

    const data = await response.json();
    if (data.result !== 'success') throw new Error('データ取得失敗');

    // data.rates は "JPY → 他通貨" のレートなので、逆数を取る
    // 例: rates.USD = 0.0067 → 1USD = 1/0.0067 ≒ 149.25 円
    let updatedCount = 0;
    selectedCurrencies.forEach(code => {
      if (data.rates[code]) {
        const rateToJpy = Math.round((1 / data.rates[code]) * 100) / 100;
        const rateInput = document.getElementById(`rate-${code}`);
        if (rateInput) {
          rateInput.value = rateToJpy;
          updatedCount++;
        }
      }
    });

    showToast(`${updatedCount}通貨のレートを取得しました！`, 'success');
  } catch (error) {
    console.error('為替レート取得エラー:', error);
    showToast('レート取得に失敗しました。手動で入力してください。', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🌏 最新レートを自動取得';
  }
}

// ============================================
// 日程表
// ============================================
function renderItinerary() {
  if (!state.trip) return;

  const startInput = document.getElementById('trip-start-date');
  const endInput = document.getElementById('trip-end-date');
  const btnGenerate = document.getElementById('btn-generate-itinerary');

  // 既存データを復元
  if (state.itinerary.startDate) startInput.value = state.itinerary.startDate;
  if (state.itinerary.endDate) endInput.value = state.itinerary.endDate;

  btnGenerate.onclick = () => {
    const start = startInput.value;
    const end = endInput.value;
    if (!start || !end) { showToast('出発日と帰国日を入力してください', 'error'); return; }
    if (start > end) { showToast('帰国日は出発日以降にしてください', 'error'); return; }

    state.itinerary.startDate = start;
    state.itinerary.endDate = end;
    saveState();
    renderItineraryDays();
  };

  // 既に日程がある場合は表示
  if (state.itinerary.startDate && state.itinerary.endDate) {
    renderItineraryDays();
  }
}

function renderItineraryDays() {
  const container = document.getElementById('itinerary-days');
  const start = new Date(state.itinerary.startDate + 'T00:00:00');
  const end = new Date(state.itinerary.endDate + 'T00:00:00');
  const days = [];

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d));
  }

  container.innerHTML = days.map((date, idx) => {
    const dateStr = date.toISOString().split('T')[0];
    const dayNum = idx + 1;
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const label = `${date.getMonth() + 1}/${date.getDate()}（${weekdays[date.getDay()]}）`;
    const events = state.itinerary.events[dateStr] || [];

    // この日の支出合計
    const dayExpenses = state.expenses.filter(e => e.date === dateStr);
    const dayTotal = dayExpenses.reduce((sum, e) => sum + calcJpy(e), 0);

    return `<div class="day-card">
      <div class="day-card-header">
        <span class="day-card-date">${label}</span>
        <span class="day-card-label">Day ${dayNum}</span>
      </div>
      <div class="day-events" id="events-${dateStr}">
        ${events.map(ev => `
          <div class="day-event">
            <span class="event-time">${ev.time || '--:--'}</span>
            <span class="event-text">${escapeHtml(ev.text)}</span>
            <button class="event-delete" onclick="deleteEvent('${dateStr}', '${ev.id}')">&times;</button>
          </div>
        `).join('')}
        ${events.length === 0 ? '<p style="font-size:0.8rem;color:#90A4AE;padding:4px;">まだ予定がありません</p>' : ''}
      </div>
      <div class="day-event-add">
        <input type="time" id="evt-time-${dateStr}" style="max-width:90px;">
        <input type="text" id="evt-text-${dateStr}" placeholder="予定を入力">
        <button class="btn btn-small btn-primary" onclick="addEvent('${dateStr}')">追加</button>
      </div>
      ${dayExpenses.length > 0 ? `
        <div class="day-expense-total">
          <span>💳 この日の支出: ${dayExpenses.length}件</span>
          <span class="amount">≒ ¥${Math.round(dayTotal).toLocaleString()}</span>
        </div>
      ` : ''}
    </div>`;
  }).join('');
}

function addEvent(dateStr) {
  const timeInput = document.getElementById(`evt-time-${dateStr}`);
  const textInput = document.getElementById(`evt-text-${dateStr}`);
  const text = textInput.value.trim();
  if (!text) { showToast('予定を入力してください', 'error'); return; }

  if (!state.itinerary.events[dateStr]) state.itinerary.events[dateStr] = [];
  state.itinerary.events[dateStr].push({
    id: `evt_${Date.now()}`,
    time: timeInput.value || '',
    text: text
  });

  // 時間順にソート
  state.itinerary.events[dateStr].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  saveState();
  renderItineraryDays();
  showToast('予定を追加しました', 'success');
}

function deleteEvent(dateStr, eventId) {
  if (!state.itinerary.events[dateStr]) return;
  state.itinerary.events[dateStr] = state.itinerary.events[dateStr].filter(e => e.id !== eventId);
  saveState();
  renderItineraryDays();
}
