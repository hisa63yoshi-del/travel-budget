// ============================================
// 旅行予算管理サイト - 設定ファイル
// ============================================

const CONFIG = {
  // Google Apps Script Web API エンドポイントURL
  // GASをデプロイ後、取得したURLをここに貼り付けてください
  API_ENDPOINT: 'https://script.google.com/macros/s/AKfycbwlMWVJLxFLmKdblXw6Fwo7LwwU_c6g9uLOpzQYCYSDy-tmXybi3fpA2CYSt8F3Dcmk/exec',

  // アプリ名
  APP_NAME: '旅行予算管理',

  // デフォルト通貨
  DEFAULT_CURRENCY: 'JPY',

  // 対応通貨一覧
  CURRENCIES: [
    // --- 基本 ---
    { code: 'JPY', name: '日本円', symbol: '¥' },
    { code: 'USD', name: '米ドル', symbol: '$' },
    // --- ヨーロッパ ---
    { code: 'EUR', name: 'ユーロ', symbol: '€' },
    { code: 'GBP', name: '英ポンド', symbol: '£' },
    { code: 'CHF', name: 'スイスフラン', symbol: 'CHF' },
    { code: 'SEK', name: 'スウェーデンクローナ', symbol: 'kr' },
    { code: 'NOK', name: 'ノルウェークローネ', symbol: 'kr' },
    { code: 'DKK', name: 'デンマーククローネ', symbol: 'kr' },
    { code: 'CZK', name: 'チェココルナ', symbol: 'Kč' },
    { code: 'PLN', name: 'ポーランドズロチ', symbol: 'zł' },
    { code: 'HUF', name: 'ハンガリーフォリント', symbol: 'Ft' },
    { code: 'TRY', name: 'トルコリラ', symbol: '₺' },
    { code: 'ISK', name: 'アイスランドクローナ', symbol: 'kr' },
    { code: 'HRK', name: 'クロアチアクーナ', symbol: 'kn' },
    { code: 'RON', name: 'ルーマニアレウ', symbol: 'lei' },
    { code: 'BGN', name: 'ブルガリアレフ', symbol: 'лв' },
    // --- アジア ---
    { code: 'KRW', name: '韓国ウォン', symbol: '₩' },
    { code: 'TWD', name: '台湾ドル', symbol: 'NT$' },
    { code: 'CNY', name: '中国元', symbol: '¥' },
    { code: 'HKD', name: '香港ドル', symbol: 'HK$' },
    { code: 'THB', name: 'タイバーツ', symbol: '฿' },
    { code: 'SGD', name: 'シンガポールドル', symbol: 'S$' },
    { code: 'VND', name: 'ベトナムドン', symbol: '₫' },
    { code: 'PHP', name: 'フィリピンペソ', symbol: '₱' },
    { code: 'MYR', name: 'マレーシアリンギット', symbol: 'RM' },
    { code: 'IDR', name: 'インドネシアルピア', symbol: 'Rp' },
    { code: 'INR', name: 'インドルピー', symbol: '₹' },
    { code: 'LKR', name: 'スリランカルピー', symbol: 'Rs' },
    { code: 'KHR', name: 'カンボジアリエル', symbol: '៛' },
    { code: 'MMK', name: 'ミャンマーチャット', symbol: 'K' },
    { code: 'LAK', name: 'ラオスキープ', symbol: '₭' },
    // --- オセアニア ---
    { code: 'AUD', name: '豪ドル', symbol: 'A$' },
    { code: 'NZD', name: 'ニュージーランドドル', symbol: 'NZ$' },
    { code: 'FJD', name: 'フィジードル', symbol: 'FJ$' },
    // --- 北中南米 ---
    { code: 'CAD', name: 'カナダドル', symbol: 'C$' },
    { code: 'MXN', name: 'メキシコペソ', symbol: 'Mex$' },
    { code: 'BRL', name: 'ブラジルレアル', symbol: 'R$' },
    { code: 'ARS', name: 'アルゼンチンペソ', symbol: 'AR$' },
    { code: 'CLP', name: 'チリペソ', symbol: 'CL$' },
    { code: 'PEN', name: 'ペルーソル', symbol: 'S/' },
    { code: 'COP', name: 'コロンビアペソ', symbol: 'CO$' },
    // --- 中東・アフリカ ---
    { code: 'AED', name: 'UAEディルハム', symbol: 'AED' },
    { code: 'QAR', name: 'カタールリヤル', symbol: 'QR' },
    { code: 'EGP', name: 'エジプトポンド', symbol: 'E£' },
    { code: 'ZAR', name: '南アフリカランド', symbol: 'R' },
    { code: 'MAD', name: 'モロッコディルハム', symbol: 'MAD' },
    { code: 'KES', name: 'ケニアシリング', symbol: 'KSh' },
    // --- その他 ---
    { code: 'RUB', name: 'ロシアルーブル', symbol: '₽' },
    { code: 'GEL', name: 'ジョージアラリ', symbol: '₾' },
  ],

  // カテゴリ一覧
  CATEGORIES: [
    { id: 'transport', name: '交通', icon: '🚃', color: '#4CAF50' },
    { id: 'hotel', name: '宿泊', icon: '🏨', color: '#2196F3' },
    { id: 'food', name: '食事', icon: '🍽️', color: '#FF9800' },
    { id: 'sightseeing', name: '観光', icon: '🎡', color: '#9C27B0' },
    { id: 'shopping', name: '買い物', icon: '🛍️', color: '#E91E63' },
    { id: 'other', name: 'その他', icon: '📦', color: '#607D8B' },
  ],

  // localStorageキー
  STORAGE_KEYS: {
    TRIP_DATA: 'travel_budget_trip',
    EXPENSES: 'travel_budget_expenses',
    EXCHANGE_RATES: 'travel_budget_rates',
    RATE_HISTORY: 'travel_budget_rate_history',
    REVIEWS: 'travel_budget_reviews',
    SETTLEMENTS: 'travel_budget_settlements',
    SYNC_QUEUE: 'travel_budget_sync_queue',
    ITINERARY: 'travel_budget_itinerary',
  },
};
