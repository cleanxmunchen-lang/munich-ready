import 'server-only';
import { createHash } from 'node:crypto';
import { getAdminAuthStatus } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase';
import { homeGroupEnabled } from './enabled';
import { byId, categories } from './questions';
import type { Screen } from './types';

export function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow',
  } });
}

export function failure(status: number, error: string) {
  return reply({ error }, status);
}

export async function endpoint(access: 'admin' | 'display' | 'public', run: (db: NonNullable<typeof supabaseAdmin>) => Promise<Response>) {
  if (!homeGroupEnabled()) return failure(404, 'Раздел недоступен.');
  try {
    if (access === 'admin' && await getAdminAuthStatus() !== 'authenticated') {
      return failure(401, 'Войдите в панель управления.');
    }
    if (supabaseAdmin) return await run(supabaseAdmin);
  } catch {
    // Don't log submitted texts, bearer tokens or database responses.
  }
  return failure(503, 'Сервис временно недоступен. Попробуйте ещё раз.');
}

export async function body(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json' ||
      request.headers.get('sec-fetch-site') === 'cross-site') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      size += value.byteLength;
      if (size > 16384) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
  } catch { return null; }
}

export function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function screen(raw: Screen & { discussion?: number }): Screen {
  if (raw.mode === 'discussion') {
    const question = byId.get(raw.discussion!);
    if (!question) throw new Error('Unknown discussion question');
    return { mode: raw.mode, text: question.text, category: categories[question.category] };
  }
  return raw.mode === 'anonymous' ? { mode: raw.mode, text: raw.text } : { mode: raw.mode };
}
