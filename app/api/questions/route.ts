import { z } from 'zod';
import { body, endpoint, failure, reply } from '@/lib/home-group/server';

const submission = z.object({
  requestId: z.string().uuid(),
  question: z.string().max(2000).transform(value => value
    .replace(/\r\n?/g, '\n')
    .replace(/[\p{Cc}\p{Cs}\u200b\u202a-\u202e\u2066-\u2069]/gu, char => char === '\n' ? char : ' ')
    .trim()
  ).refine(value => /[^\s\p{Cf}\p{M}]/u.test(value)),
}).strict();

export function POST(request: Request) {
  return endpoint('public', async db => {
    const input = submission.safeParse(await body(request));
    if (!input.success) return failure(400, 'Введите вопрос длиной до 2000 символов.');
    const { data, error } = await db.rpc('home_group_submit', {
      p_request: input.data.requestId, p_text: input.data.question,
    });
    if (error) throw error;
    if (!data) return failure(429, 'Слишком много вопросов. Попробуй ещё раз через минуту.');
    return reply({ ok: true });
  });
}
