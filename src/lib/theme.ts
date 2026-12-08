export const THEME_KEY = "dimo-theme";
export const LEGACY_THEME_KEY = "fieldnotes-theme";
export const LIGHT_THEME = "dimo";
export const DARK_THEME = "dimo-dark";

export function normalizeTheme(value: string | null): typeof LIGHT_THEME | typeof DARK_THEME | null {
  if (value === LIGHT_THEME || value === "fieldnotes") return LIGHT_THEME;
  if (value === DARK_THEME || value === "fieldnotes-dark") return DARK_THEME;
  return null;
}

// 在首帧绘制前应用偏好，避免刷新深色页面时先闪现浅色背景；同时兼容旧版 fieldnotes-theme 键。
// 只包含项目常量，不插入用户输入。
export const themeInitScript = `(()=>{let raw;try{raw=localStorage.getItem('${THEME_KEY}')||localStorage.getItem('${LEGACY_THEME_KEY}')}catch{}let theme=raw==='${LIGHT_THEME}'||raw==='fieldnotes'?'${LIGHT_THEME}':raw==='${DARK_THEME}'||raw==='fieldnotes-dark'?'${DARK_THEME}':(matchMedia('(prefers-color-scheme: dark)').matches?'${DARK_THEME}':'${LIGHT_THEME}');document.documentElement.dataset.theme=theme})()`;
