import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { body, endpoint, failure, reply, screen, tokenHash } from '@/lib/home-group/server';
import { byId, categories, questions } from '@/lib/home-group/questions';
import { getSiteUrl } from '@/lib/site-url';

const id = z.number().int().refine(value => byId.has(value));
const publish = z.boolean().default(false);
const action = z.union([
  z.object({ type: z.enum(['issue', 'revoke', 'reset', 'welcome', 'qr']) }),
  z.object({ type: z.enum(['anonymous', 'delete']), id: z.string().uuid() }),
  z.object({ type: z.literal('status'), id: z.string().uuid(), discussed: z.boolean() }),
  z.object({ type: z.literal('discussion'), id }),
  z.object({ type: z.literal('previous'), publish }),
  z.object({ type: z.literal('select'), id, publish }),
  z.object({ type: z.literal('visit'), position: z.number().int().positive(), id, publish }),
  z.object({
    type: z.enum(['draw', 'skip', 'next']), publish,
    category: z.string().refine(c => c === 'all' || Object.hasOwn(categories, c)),
  }),
]);

function dashboard(request?: Request) {
  return endpoint('admin', async db => {
    const input = request ? action.safeParse(await body(request)) : undefined;
    if (input && !input.success) return failure(400, 'Неизвестное действие.');
    const command = input?.data ?? { type: 'read' };
    const token = command.type === 'issue' ? randomBytes(32).toString('base64url') : null;
    const eligible = 'category' in command
      ? questions.filter(q => command.category === 'all' || q.category === command.category).map(q => q.id)
      : undefined;
    const { data, error } = await db.rpc('home_group_admin', {
      p_action: { ...command, eligible, hash: token ? tokenHash(token) : undefined },
    });
    if (error) throw error;
    if (data.exhausted) return failure(409, 'Все вопросы пройдены!');
    if (data.conflict) return failure(409, 'Вопрос уже изменён. Повторите выбор.');
    return reply({
      ...data, screen: screen(data.screen),
      link: token ? getSiteUrl() + '/questions/display?tv=1#' + token : undefined,
    });
  });
}

export function GET() { return dashboard(); }
export function POST(request: Request) { return dashboard(request); }
