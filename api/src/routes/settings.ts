import type { FastifyInstance } from 'fastify';
import {
  DEFAULT_ICON,
  DEFAULT_THEME,
  THEMES,
  appIcons,
  isIconId,
  isThemeId,
  settingsPatchSchema,
  type Settings,
} from '@gabi/shared';
import type { Db } from '../db';
import { parse } from '../lib/http';

async function currentSettings(db: Db): Promise<Settings> {
  const { rows } = await db.query<{ key: string; value: unknown }>(`SELECT key, value FROM settings WHERE key IN ('theme', 'icon')`);
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const theme = get('theme');
  const icon = get('icon');
  return { theme: isThemeId(theme) ? theme : DEFAULT_THEME, icon: isIconId(icon) ? icon : DEFAULT_ICON };
}

/** Rotas que exigem sessão. */
export async function settingsRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/settings', async (): Promise<Settings> => currentSettings(db));

  /** Atualiza só o que vier (tema e/ou ícone). */
  app.put('/api/settings', async (req): Promise<Settings> => {
    const s = parse(settingsPatchSchema, req.body);
    for (const [key, value] of Object.entries(s)) {
      if (value === undefined) continue;
      await db.query(
        `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key, JSON.stringify(value)],
      );
    }
    return currentSettings(db);
  });
}

/**
 * Manifest do PWA gerado conforme as configurações (ícone e cores do tema).
 * É público porque o navegador o busca sem cookie; não expõe nada além dessas escolhas.
 */
export async function manifestRoute(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/manifest.webmanifest', async (_req, reply) => {
    const settings = await currentSettings(db);
    const theme = THEMES[settings.theme];
    const icons = appIcons(settings.icon, settings.theme);
    reply.header('Content-Type', 'application/manifest+json; charset=utf-8');
    reply.header('Cache-Control', 'no-cache');
    return {
      // id fixo: trocar tema/ícone atualiza o mesmo app instalado, em vez de virar "outro app".
      id: '/',
      name: 'Gabi',
      short_name: 'Gabi',
      description: 'Tarefas, agenda, lembretes, kanban e finanças da Gabriela.',
      lang: 'pt-BR',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'any',
      theme_color: theme.colors.accent,
      background_color: theme.colors.bg,
      icons: [
        { src: icons.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: icons.icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: icons.maskable512, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
  });
}
