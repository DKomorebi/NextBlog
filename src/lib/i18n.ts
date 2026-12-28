export type Locale = "zh" | "ja";

export const LOCALE_KEY = "dimo-locale";
export const DEFAULT_LOCALE: Locale = "zh";

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface StorageWriter {
  setItem(key: string, value: string): void;
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  const cleaned = value.trim().toLowerCase();
  if (cleaned === "ja" || cleaned.startsWith("ja-")) return "ja";
  return "zh";
}

export function toHtmlLang(locale: Locale): "zh-CN" | "ja" {
  return locale === "ja" ? "ja" : "zh-CN";
}

export function toIntlLocale(locale: Locale): "zh-CN" | "ja-JP" {
  return locale === "ja" ? "ja-JP" : "zh-CN";
}

export function readStoredLocale(storage?: StorageReader | null): Locale {
  try {
    const target = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!target) return DEFAULT_LOCALE;
    return normalizeLocale(target.getItem(LOCALE_KEY));
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function writeStoredLocale(locale: Locale, storage?: StorageWriter | null): void {
  try {
    const target = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    target?.setItem(LOCALE_KEY, locale);
  } catch {
    // 忽略受限存储环境
  }
}

// 首帧绘制前同步设置 <html lang>，确保浏览器中日汉字（CJK）字形渲染与无障碍朗读语言及时生效。
// 仅包含项目静态常量，不拼接用户输入。
export const localeInitScript = `(()=>{let raw;try{raw=localStorage.getItem('${LOCALE_KEY}')}catch{}let lang=raw==='ja'?'ja':'zh-CN';document.documentElement.lang=lang})()`;

export function formatLocaleDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(toIntlLocale(locale), {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatLocaleDateTime(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(toIntlLocale(locale), {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatLocaleHour(iso: string, locale: Locale): string {
  const match = iso.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString(toIntlLocale(locale), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

const ZH_WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;
const JA_WEEKDAYS = ["日曜", "月曜", "火曜", "水曜", "木曜", "金曜", "土曜"] as const;

export function formatLocaleWeekday(ymd: string, index: number, locale: Locale): string {
  if (index === 0) return locale === "ja" ? "今日" : "今天";
  if (index === 1) return locale === "ja" ? "明日" : "明天";
  const d = new Date(`${ymd}T00:00:00+08:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  const table = locale === "ja" ? JA_WEEKDAYS : ZH_WEEKDAYS;
  return table[d.getDay()] ?? ymd;
}

export interface LocaleTransitionOrigin {
  x: number;
  y: number;
}

export function resolveLocaleTransitionOrigin(
  origin: Partial<LocaleTransitionOrigin> | null | undefined,
  viewport: { width: number; height: number },
): LocaleTransitionOrigin {
  const fallbackX = Math.round(Math.max(0, viewport.width) / 2);
  const fallbackY = Math.round(Math.max(0, viewport.height) / 2);
  if (!origin) return { x: fallbackX, y: fallbackY };
  const x = typeof origin.x === "number" && Number.isFinite(origin.x) ? Math.round(origin.x) : fallbackX;
  const y = typeof origin.y === "number" && Number.isFinite(origin.y) ? Math.round(origin.y) : fallbackY;
  return { x, y };
}

export const HOT_CITY_ITEMS: ReadonlyArray<{ query: string; zh: string; ja: string }> = [
  { query: "杭州", zh: "杭州", ja: "杭州" },
  { query: "北京", zh: "北京", ja: "北京" },
  { query: "上海", zh: "上海", ja: "上海" },
  { query: "深圳", zh: "深圳", ja: "深セン" },
  { query: "成都", zh: "成都", ja: "成都" },
  { query: "广州", zh: "广州", ja: "広州" },
  { query: "西安", zh: "西安", ja: "西安" },
  { query: "武汉", zh: "武汉", ja: "武漢" },
];

const zhMessages = {
  common: {
    brand: "滴墨",
    footer: "滴墨 · dimo",
    serverError: "服务响应异常",
    requestFailed: "请求失败",
    copy: "复制",
    copied: "已复制",
    copyFailed: "复制失败",
    backToTop: "回到顶部",
    backHome: "返回首页",
  },
  nav: {
    ariaLabel: "主导航",
    articles: "文章",
    archive: "归档",
    weather: "天气",
    about: "关于",
    admin: "管理",
    loading: "加载中",
    loginShort: "登录",
    loginRegister: "登录 / 注册",
    logout: "退出",
    accountChanged: "登录账号已变更，请确认当前账号后再退出。",
    switchToJa: "切换为日语（日本語）",
    switchToZh: "切换为中文",
    localeGlyph: "文",
    localePair: "和  ―  漢",
    localeName: "简体中文",
    localeNotice: "界面语言已切换为中文",
    lightTheme: "切换浅色主题",
    darkTheme: "切换深色主题",
  },
  hero: {
    ariaLabel: "落笔成文，滴墨成光。",
    line1: "落笔成文，",
    line2Prefix: "滴墨",
    line2Accent: "成光。",
    subtitle: "dimo · 记录技术与生活。",
    cta: "开始阅读",
  },
  articles: {
    verifying: "正在验证身份…",
    adminOnlyManage: "仅管理员可管理文章",
    loginAccount: "登录账号",
    manageTitle: "文章管理",
    archiveTitle: "文章归档",
    writeArticle: "写一篇文章",
    myArticles: "我的文章",
    allArticles: "全部文章",
    latestArticles: "最新文章",
    searchLabel: "搜索文章",
    searchPlaceholder: "搜索文章或正文…",
    categoryLabel: "分类",
    allCategories: "全部分类",
    reload: "重新加载",
    loadingLive: "正在翻开书页…",
    countLive: (total: number) => `${total} 篇文章`,
    emptyTitle: "这里还没有文章",
    emptyDesc: "试试其他关键词，或等待下一次更新。",
    clearFilters: "清空筛选",
    edit: "编辑",
    delete: "删除",
    confirmDelete: (title: string) => `确定删除「${title}」及其评论？`,
    prevPage: "上一页",
    nextPage: "下一页",
    pageOf: (page: number, totalPages: number) => `第 ${page} / ${totalPages} 页`,
  },
  auth: {
    welcomeRegister: "初次见面，欢迎你",
    welcomeLogin: "欢迎回来",
    forgot: "忘记密码？",
    resetTitle: "重置密码",
    resetIntro: "请输入注册邮箱，获取验证码后设置新密码。重置成功后，所有设备都需要重新登录。",
    newPassword: "新密码",
    resetNotice: "若邮箱已注册，请查收重置验证码。5 分钟内有效，未收到请检查垃圾邮件。",
    resetSubmit: "确认重置密码",
    resetSuccess: "密码已更新，旧登录已失效。请用新密码重新登录。",
    reconnect: "重新连接",
    beforeLogin: "提交前会话检查失败，尚未验证密码。",
    afterLogin: "验证已通过，但未能恢复登录状态。",
    httpsRequired: "生产服务未识别到 HTTPS，请使用 HTTPS 地址并检查反向代理的协议转发。",
    noCookie: "服务器没有收到会话 Cookie。请用独立浏览器直接打开本站，并检查站点 Cookie 权限和代理设置。",
    unknownSession: "服务器收到了 Cookie 但无法恢复会话，请检查服务端密钥和会话数据库是否一致。",
    cookieUnavailable: "会话发生变化，请关闭其他登录页面后刷新重试。",
    alreadySignedIn: "浏览器已登录其他会话。如需切换账号，请先退出。",
    loggedInPrefix: (username: string) => `你已登录为 ${username}。`,
    nickname: "昵称",
    email: "邮箱",
    password: "密码",
    passwordHint: "至少 10 个字符，最多 72 字节。",
    invalidPasswordLength: "密码长度不符合要求，请输入至少 10 个字符，最多 72 字节。",
    confirmPassword: "确认密码",
    passwordMismatch: "两次输入的密码不一致，请重新确认",
    emailCode: "邮箱验证码",
    codePlaceholder: "6 位数字",
    sendingCode: "正在发送…",
    resendIn: (sec: number) => `${sec} 秒后重发`,
    sendCode: "发送验证码",
    codeNoticeDefault: "验证码 5 分钟内有效，请查收收件箱或垃圾邮件。",
    pleaseWait: "请稍候…",
    submitFailed: "提交失败，请检查网络后重试。",
    submitRegister: "注册并登录",
    submitLogin: "登录",
    hasAccount: "已有账号？",
    noAccount: "还没有账号？",
    goLogin: "去登录",
    createAccount: "创建账号",
  },
  reader: {
    backToList: "返回文章列表",
    retry: "重试",
    opening: "正在打开文章…",
    commentsTitle: "页边留言",
    commentAs: (username: string) => `以 ${username} 的身份留言`,
    commentPlaceholder: "写下你的想法…",
    publishing: "正在发表…",
    publishComment: "发表留言",
    loginPromptLogin: "登录",
    loginPromptMiddle: "后参与讨论，也可以",
    loginPromptRegister: "注册账号",
    loginPromptEnd: "。",
    confirmDeleteComment: "确定删除这条评论？",
    emptyComments: "还没有留言，来写下第一句吧。",
  },
  editor: {
    enterFromAdmin: "请从管理列表进入编辑",
    idMismatch: "文章地址不匹配",
    contentRequired: "请先填写文章正文",
    adminOnlyEdit: "仅管理员可编辑文章",
    backToAdmin: "返回管理列表",
    editTitle: "编辑文章",
    newTitle: "写一篇文章",
    loadingArticle: "正在加载文章…",
    titleLabel: "文章标题",
    titlePlaceholder: "给这篇文章起个名字",
    categoryLabel: "分类",
    slugLabel: "文章地址",
    excerptLabel: "摘要",
    excerptPlaceholder: "用一两句话概括文章内容",
    importMarkdown: "导入 Markdown",
    fileTooLarge: "文件不能超过 200KB",
    saving: "正在保存…",
    saveChanges: "保存修改",
    publishArticle: "发布文章",
  },
  composer: {
    editorAria: "文章正文所见即所得编辑器",
    placeholder: "从这里开始写。输入 ## 后按空格，标题会立即成形。",
    heading2: "二级标题",
    bold: "加粗",
    italic: "斜体",
    link: "链接",
    bulletList: "无序列表",
    orderedList: "有序列表",
    blockquote: "引用",
    divider: "分隔线",
    inlineCode: "行内代码",
    mermaidDiagram: "Mermaid 图表",
    mermaidShort: "图表",
    undo: "撤销",
    redo: "重做",
    markdownSource: "Markdown 源码",
    viewSource: "查看源码",
    backToVisual: "返回排版",
    sourceShort: "源码",
    visualShort: "排版",
    linkAria: "链接地址",
    linkInvalid: "请输入完整的 http、https 或邮箱地址",
    applyLinkAria: "应用链接",
    apply: "应用",
    cancelLinkAria: "取消链接",
    visualHint: "输入 Markdown 快捷语法会直接排版",
    sourceHint: "源码模式可编辑代码块与完整语法",
    charCount: (len: string) => `${len} / 200,000 字符`,
  },
  markdown: {
    copyCode: "复制代码",
    unsupportedImage: "[图片地址不支持]",
  },
  mermaid: {
    copyNotSupported: "浏览器不支持复制图像",
    tooLong: "图表源码超过 20,000 字符",
    syntaxError: "图表语法有误",
    viewImage: "查看图像",
    viewSource: "查看源码",
    zoomOut: "缩小图像",
    zoomIn: "放大图像",
    resetZoom: "重置缩放",
    copySource: "复制 Mermaid 源码",
    copyImage: "复制图像",
    copySvgTitle: "复制 SVG 图像",
    downloadSvgTitle: "下载 SVG 图像",
    downloadSvg: "下载 SVG",
    renderFailed: "图表渲染失败：",
    diagramAria: "Mermaid 图表",
    drawing: "正在绘制图表…",
  },
  about: {
    heading: "让想法，慢慢生长。",
    subtitle: "滴墨（dimo），是一个安放文字的小地方。",
    intro:
      "在这里记录技术探索，也记录日常里微小而真实的发现。写作是整理思绪的过程，阅读是与另一种经验相遇。",
    section1Title: "关于这个小站",
    section1Body:
      "用 Markdown 写作，分享值得记录的想法。欢迎注册账号，在文章下留下你的思考。",
    section2Title: "留言约定",
    section2Body:
      "尊重不同的观点，讨论具体的问题。请勿发布他人的隐私或无关广告。你可以删除自己的留言，管理员可以维护讨论秩序。",
  },
  notFound: {
    heading: "这一页，还没有写下。",
    desc: "地址可能有误，回到首页继续翻阅吧。",
  },
  weather: {
    kicker: "QWeather · 后端代理接入",
    title: "今日天色",
    lead: "通过 Express 代理调用和风天气 v7 接口，展示实时气象、逐小时变化与未来七日预报。",
    liveBadge: "和风天气实时",
    mockBadge: "离线演示模式",
    refresh: "刷新数据",
    searchSectionAria: "城市查询",
    inputPlaceholder: "输入城市或区县名称，例如：杭州、西湖、北京...",
    inputAria: "城市名称",
    searching: "检索中...",
    searchBtn: "查询天气",
    hotCitiesAria: "热门城市快捷切换",
    candidatesAria: "匹配城市候选",
    candidatesLabel: "匹配到多个地区，可精确选择：",
    historyAria: "历史查询记录",
    historyTitle: "历史查询记录",
    historyHint: "点击任意记录可快速重新查询",
    clearHistory: "清空记录",
    emptyHistory: "暂无历史查询记录，查询任意城市后将自动记录在这里。",
    mockTag: "演示",
    deleteHistoryAria: (city: string) => `删除 ${city} 的历史记录`,
    deleteHistoryTitle: "删除此条记录",
    loadingAria: "正在加载天气数据",
    serviceError: "天气服务响应异常",
    fetchFailed: "获取天气失败，请稍后重试",
    feelsLike: (feels: string, range?: { min: string; max: string }) =>
      `体感 ${feels}°C${range ? ` · 今日 ${range.min}° ~ ${range.max}°C` : ""}`,
    sunrise: "日出",
    sunset: "日落",
    obsTime: "观测时间：",
    syncStatus: "同步状态：",
    cacheHit: "命中服务端缓存",
    freshFetch: "最新拉取",
    cityId: "城市 ID",
    viewOnQWeather: "在和风天气查看完整详情 →",
    metricsAria: "核心气象指标",
    humidity: "相对湿度",
    wind: "风向风力",
    windScaleUnit: "级",
    windSpeed: (speed: string) => `风速 ${speed} km/h`,
    precip: "小时降水",
    pressure: "大气压强",
    visibility: "能见度",
    cloudCoord: "云量 / 坐标",
    hourlyTitle: "未来逐小时预报",
    hourlySub: "按小时展示温度与降水概率",
    pop: (p: string) => `降水 ${p}%`,
    dailyTitle: "未来 7 日预报",
    dailySub: (min: number, max: number) =>
      `区间条以本周最低温（${min}°）至最高温（${max}°）归一化`,
    turnTo: "转",
    uvIndex: (uv: string) => `紫外线 ${uv}`,
    devSummary: "和风天气预留接口与配置说明（开发调试参考）",
    devLine1Prefix: "前端只请求同源后端代理接口",
    devLine1Middle: "，由 Express 经由",
    devLine1Suffix: "请求头调用和风天气，不在浏览器暴露密钥。",
    devLine2Prefix: "在项目根目录",
    devLine2Middle: "中配置以下两项后重启",
    devLine2Suffix: "，即可自动从离线演示模式切换为真实和风天气数据：",
    devEndpointsPrefix: "配套接口：",
  },
};

export type Messages = typeof zhMessages;

const jaMessages: Messages = {
  common: {
    brand: "滴墨",
    footer: "滴墨 · dimo",
    serverError: "サーバーの応答が異常です",
    requestFailed: "リクエストに失敗しました",
    copy: "コピー",
    copied: "コピー完了",
    copyFailed: "コピー失敗",
    backToTop: "トップへ戻る",
    backHome: "ホームへ戻る",
  },
  nav: {
    ariaLabel: "メインナビゲーション",
    articles: "記事",
    archive: "アーカイブ",
    weather: "天気",
    about: "概要",
    admin: "管理",
    loading: "読込中",
    loginShort: "ログイン",
    loginRegister: "ログイン / 登録",
    logout: "ログアウト",
    accountChanged: "ログイン中のアカウントが変わりました。確認してからログアウトしてください。",
    switchToJa: "日本語に切り替え",
    switchToZh: "中国語（簡体字）に切り替え",
    localeGlyph: "日",
    localePair: "漢  ―  和",
    localeName: "日本語",
    localeNotice: "表示言語を日本語に切り替えました",
    lightTheme: "ライトテーマに切り替え",
    darkTheme: "ダークテーマに切り替え",
  },
  hero: {
    ariaLabel: "筆を執りて文と成し、墨を滴らせて光と成す。",
    line1: "筆を執りて文と成し、",
    line2Prefix: "墨を滴らせて",
    line2Accent: "光と成す。",
    subtitle: "dimo · 技術と日々の記録。",
    cta: "読みはじめる",
  },
  articles: {
    verifying: "認証情報を確認中…",
    adminOnlyManage: "記事の管理は管理者のみ可能です",
    loginAccount: "アカウントにログイン",
    manageTitle: "記事管理",
    archiveTitle: "記事アーカイブ",
    writeArticle: "記事を書く",
    myArticles: "自分の記事",
    allArticles: "すべての記事",
    latestArticles: "最新の記事",
    searchLabel: "記事を検索",
    searchPlaceholder: "タイトルや本文を検索…",
    categoryLabel: "カテゴリー",
    allCategories: "すべてのカテゴリー",
    reload: "再読み込み",
    loadingLive: "ページを開いています…",
    countLive: (total: number) => `${total} 件の記事`,
    emptyTitle: "まだ記事がありません",
    emptyDesc: "別のキーワードを試すか、次の更新をお待ちください。",
    clearFilters: "絞り込みを解除",
    edit: "編集",
    delete: "削除",
    confirmDelete: (title: string) => `「${title}」とそのコメントを削除しますか？`,
    prevPage: "前へ",
    nextPage: "次へ",
    pageOf: (page: number, totalPages: number) => `${page} / ${totalPages} ページ`,
  },
  auth: {
    welcomeRegister: "はじめまして、ようこそ",
    welcomeLogin: "おかえりなさい",
    forgot: "パスワードをお忘れですか？",
    resetTitle: "パスワードの再設定",
    resetIntro: "登録メールアドレスで認証コードを受け取り、新しいパスワードを設定してください。すべての端末で再ログインが必要になります。",
    newPassword: "新しいパスワード",
    resetNotice: "登録済みの場合は認証コードが届きます。5 分間有効です。迷惑メールもご確認ください。",
    resetSubmit: "パスワードを再設定",
    resetSuccess: "パスワードを変更しました。新しいパスワードで再度ログインしてください。",
    reconnect: "再接続",
    beforeLogin: "送信前の確認に失敗しました。パスワードは未確認です。",
    afterLogin: "認証に成功しましたが、ログイン状態を復元できません。",
    httpsRequired: "本番サーバーが HTTPS を認識できません。HTTPS 接続とプロキシの設定を確認してください。",
    noCookie: "セッション Cookie が届いていません。ブラウザーで直接開き、Cookie とプロキシの設定を確認してください。",
    unknownSession: "Cookie を受信しましたが復元できません。サーバーの秘密鍵とセッション DB の設定を確認してください。",
    cookieUnavailable: "セッションが変わりました。他のログイン画面を閉じて再読み込みしてください。",
    alreadySignedIn: "別のセッションでログイン済みです。アカウントを切り替えるにはログアウトしてください。",
    loggedInPrefix: (username: string) => `${username} としてログイン中です。`,
    nickname: "ニックネーム",
    email: "メールアドレス",
    password: "パスワード",
    passwordHint: "10 文字以上、最大 72 バイトまで。",
    invalidPasswordLength: "パスワードは 10 文字以上、72 バイト以内で入力してください。",
    confirmPassword: "パスワード（確認）",
    passwordMismatch: "入力されたパスワードが一致しません。もう一度ご確認ください",
    emailCode: "メール認証コード",
    codePlaceholder: "6 桁の数字",
    sendingCode: "送信中…",
    resendIn: (sec: number) => `${sec} 秒後に再送可能`,
    sendCode: "認証コードを送信",
    codeNoticeDefault: "認証コードは 5 分間有効です。受信トレイや迷惑メールをご確認ください。",
    pleaseWait: "処理中…",
    submitFailed: "送信できませんでした。接続を確認して再試行してください。",
    submitRegister: "登録してログイン",
    submitLogin: "ログイン",
    hasAccount: "すでにアカウントをお持ちですか？",
    noAccount: "アカウントをお持ちでないですか？",
    goLogin: "ログインへ",
    createAccount: "新規登録",
  },
  reader: {
    backToList: "記事一覧へ戻る",
    retry: "再試行",
    opening: "記事を読み込んでいます…",
    commentsTitle: "コメント",
    commentAs: (username: string) => `${username} としてコメントする`,
    commentPlaceholder: "感想や考えを書いてみましょう…",
    publishing: "投稿中…",
    publishComment: "コメントを投稿",
    loginPromptLogin: "ログイン",
    loginPromptMiddle: "して議論に参加するか、",
    loginPromptRegister: "アカウント登録",
    loginPromptEnd: "してください。",
    confirmDeleteComment: "このコメントを削除してもよろしいですか？",
    emptyComments: "まだコメントはありません。最初の一言を書いてみませんか。",
  },
  editor: {
    enterFromAdmin: "管理一覧から編集画面を開いてください",
    idMismatch: "記事の ID が一致しません",
    contentRequired: "本文を入力してください",
    adminOnlyEdit: "記事の編集は管理者のみ可能です",
    backToAdmin: "管理一覧へ戻る",
    editTitle: "記事を編集",
    newTitle: "新しい記事を書く",
    loadingArticle: "記事を読み込んでいます…",
    titleLabel: "記事タイトル",
    titlePlaceholder: "この記事にタイトルをつける",
    categoryLabel: "カテゴリー",
    slugLabel: "スラッグ（URL 識別子）",
    excerptLabel: "抜粋・概要",
    excerptPlaceholder: "一〜二文で記事の要点をまとめる",
    importMarkdown: "Markdown を読み込む",
    fileTooLarge: "ファイルサイズは 200KB 以下にしてください",
    saving: "保存中…",
    saveChanges: "変更を保存",
    publishArticle: "記事を公開",
  },
  composer: {
    editorAria: "記事本文のビジュアルエディター",
    placeholder: "ここから書き始めましょう。## の後にスペースを入力すると見出しになります。",
    heading2: "見出し 2",
    bold: "太字",
    italic: "斜体",
    link: "リンク",
    bulletList: "箇条書きリスト",
    orderedList: "番号付きリスト",
    blockquote: "引用",
    divider: "区切り線",
    inlineCode: "インラインコード",
    mermaidDiagram: "Mermaid 図表",
    mermaidShort: "図表",
    undo: "元に戻す",
    redo: "やり直す",
    markdownSource: "Markdown ソース",
    viewSource: "ソースを表示",
    backToVisual: "ビジュアルへ戻る",
    sourceShort: "ソース",
    visualShort: "表示",
    linkAria: "リンク URL",
    linkInvalid: "有効な http、https または mailto アドレスを入力してください",
    applyLinkAria: "リンクを適用",
    apply: "適用",
    cancelLinkAria: "キャンセル",
    visualHint: "Markdown 記法を入力するとその場で整形されます",
    sourceHint: "ソースモードではコードブロックや記法を直接編集できます",
    charCount: (len: string) => `${len} / 200,000 文字`,
  },
  markdown: {
    copyCode: "コードをコピー",
    unsupportedImage: "[サポートされていない画像 URL]",
  },
  mermaid: {
    copyNotSupported: "お使いのブラウザは画像コピーに対応していません",
    tooLong: "図表ソースが 20,000 文字を超えています",
    syntaxError: "図表の構文に誤りがあります",
    viewImage: "図表を表示",
    viewSource: "ソースを表示",
    zoomOut: "縮小",
    zoomIn: "拡大",
    resetZoom: "リセット",
    copySource: "Mermaid ソースをコピー",
    copyImage: "画像をコピー",
    copySvgTitle: "SVG 画像をコピー",
    downloadSvgTitle: "SVG 画像をダウンロード",
    downloadSvg: "SVG を保存",
    renderFailed: "図表の描画に失敗しました：",
    diagramAria: "Mermaid 図表",
    drawing: "図表を描画しています…",
  },
  about: {
    heading: "思考を、ゆっくり育てる。",
    subtitle: "滴墨（dimo）は、言葉を静かに置いておくための小さな場所です。",
    intro:
      "ここでは技術の探求や、日常の中のささやかで確かな発見を記録しています。書くことは思考を整える過程であり、読むことは別の経験と出会うことです。",
    section1Title: "このサイトについて",
    section1Body:
      "Markdown で執筆し、書き留めておきたい考えを共有しています。アカウントを登録して、ぜひ記事の下にあなたの考えを残してください。",
    section2Title: "コメントのお願い",
    section2Body:
      "異なる視点を尊重し、具体的なテーマについて語り合いましょう。他者のプライバシーや無関係な広告の投稿はお控えください。自分のコメントは削除でき、管理者が議論の秩序を守ります。",
  },
  notFound: {
    heading: "このページは、まだ綴られていません。",
    desc: "URL が間違っている可能性があります。ホームに戻って記事を探してみましょう。",
  },
  weather: {
    kicker: "QWeather · バックエンドプロキシ連携",
    title: "今日の空模様",
    lead: "Express プロキシ経由で QWeather v7 API を呼び出し、現在の気象・時間別推移・週間予報を表示します。",
    liveBadge: "リアルタイム気象",
    mockBadge: "オフラインデモ",
    refresh: "データを更新",
    searchSectionAria: "都市検索",
    inputPlaceholder: "都市または地域名を入力（例：杭州、西湖、北京...）",
    inputAria: "都市名",
    searching: "検索中...",
    searchBtn: "天気を検索",
    hotCitiesAria: "主要都市クイック切替",
    candidatesAria: "一致した都市候補",
    candidatesLabel: "複数の地域が見つかりました。選択してください：",
    historyAria: "検索履歴",
    historyTitle: "検索履歴",
    historyHint: "クリックすると再検索できます",
    clearHistory: "履歴を消去",
    emptyHistory: "検索履歴はまだありません。都市を検索するとここに自動保存されます。",
    mockTag: "デモ",
    deleteHistoryAria: (city: string) => `${city} の検索履歴を削除`,
    deleteHistoryTitle: "この履歴を削除",
    loadingAria: "天気データを読み込み中",
    serviceError: "天気サービスの応答が異常です",
    fetchFailed: "天気データの取得に失敗しました。しばらくしてからお試しください",
    feelsLike: (feels: string, range?: { min: string; max: string }) =>
      `体感 ${feels}°C${range ? ` · 今日 ${range.min}° ~ ${range.max}°C` : ""}`,
    sunrise: "日の出",
    sunset: "日の入り",
    obsTime: "観測時刻：",
    syncStatus: "同期状態：",
    cacheHit: "サーバーキャッシュ",
    freshFetch: "最新取得",
    cityId: "都市 ID",
    viewOnQWeather: "QWeather で詳細を見る →",
    metricsAria: "主要気象指標",
    humidity: "相対湿度",
    wind: "風向・風力",
    windScaleUnit: "級",
    windSpeed: (speed: string) => `風速 ${speed} km/h`,
    precip: "時間降水量",
    pressure: "気圧",
    visibility: "視程",
    cloudCoord: "雲量 / 座標",
    hourlyTitle: "時間別予報",
    hourlySub: "1 時間ごとの気温と降水確率",
    pop: (p: string) => `降水 ${p}%`,
    dailyTitle: "週間天気予報（7 日間）",
    dailySub: (min: number, max: number) =>
      `バーは今週の最低気温（${min}°）〜最高気温（${max}°）を基準に表示`,
    turnTo: "のち",
    uvIndex: (uv: string) => `UV 指数 ${uv}`,
    devSummary: "QWeather プロキシ API と設定ガイド（開発用リファレンス）",
    devLine1Prefix: "フロントエンドは同一オリジンのプロキシ API",
    devLine1Middle: "のみを呼び出し、Express が",
    devLine1Suffix: "ヘッダーで認証するためブラウザに API キーは露出しません。",
    devLine2Prefix: "プロジェクト直下の",
    devLine2Middle: "に以下の 2 項目を設定して",
    devLine2Suffix: "を再起動すると、デモモードからリアルタイムデータに自動切替されます：",
    devEndpointsPrefix: "関連エンドポイント：",
  },
};

export const MESSAGES: Record<Locale, Messages> = {
  zh: zhMessages,
  ja: jaMessages,
};

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? zhMessages;
}
