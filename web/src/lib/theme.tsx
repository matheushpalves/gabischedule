import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  DEFAULT_ICON,
  DEFAULT_THEME,
  THEMES,
  appIcons,
  isIconId,
  isThemeId,
  themeCssVars,
  type IconId,
  type Settings,
  type Theme,
  type ThemeId,
} from '@gabi/shared';
import { api, put } from './api';

/** Chave do cache local. O script em index.html lê a mesma chave para pintar o tema antes do React carregar. */
const STORAGE_KEY = 'gabi:theme';

interface CachedTheme {
  id: ThemeId;
  icon: IconId;
  vars: Record<string, string>;
  themeColor: string;
  appleIcon: string;
}

function faviconDataUrl(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${color}"/><text x="32" y="42" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="600" font-size="32" fill="#fff">G</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function setLink(rel: string, href: string) {
  let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

/** Aplica tema e ícone na página: variáveis CSS, cor da barra do navegador, favicon e ícone da Tela de Início (iOS). */
export function applyTheme(theme: Theme, icon: IconId) {
  const root = document.documentElement;
  const vars = themeCssVars(theme);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.accent);
  const icons = appIcons(icon, theme.id);
  setLink('icon', icon === 'tema' ? faviconDataUrl(theme.colors.accent) : icons.icon192);
  // O iOS lê este link no momento em que a pessoa toca em "Adicionar à Tela de Início".
  setLink('apple-touch-icon', icons.apple);
  const cached: CachedTheme = { id: theme.id, icon, vars, themeColor: theme.colors.accent, appleIcon: icons.apple };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    /* armazenamento indisponível: vem do servidor na próxima abertura */
  }
}

function cached(): { theme: ThemeId; icon: IconId } {
  try {
    const c = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<CachedTheme> | null;
    return { theme: isThemeId(c?.id) ? c.id : DEFAULT_THEME, icon: isIconId(c?.icon) ? c.icon : DEFAULT_ICON };
  } catch {
    return { theme: DEFAULT_THEME, icon: DEFAULT_ICON };
  }
}

interface ThemeContextValue {
  theme: Theme;
  icon: IconId;
  /** Troca o tema e/ou o ícone na hora e salva no servidor (vale para todos os aparelhos). */
  update: (patch: Partial<Settings>) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: THEMES[DEFAULT_THEME], icon: DEFAULT_ICON, update: async () => {} });

/** Dentro da área logada: busca as escolhas salvas no servidor e as mantém aplicadas. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(cached);

  useEffect(() => {
    applyTheme(THEMES[settings.theme], settings.icon);
  }, [settings]);

  useEffect(() => {
    api<Settings>('/settings').then(setSettings, () => {
      /* offline: mantém o que está em cache */
    });
  }, []);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      const previous = settings;
      setSettings({ ...settings, ...patch });
      try {
        setSettings(await put<Settings>('/settings', patch));
      } catch (err) {
        setSettings(previous);
        throw err;
      }
    },
    [settings],
  );

  return (
    <ThemeContext.Provider value={{ theme: THEMES[settings.theme], icon: settings.icon, update }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
