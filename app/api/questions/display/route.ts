import { getAdminAuthStatus } from '@/lib/admin-auth';
import { endpoint, failure, reply, screen, tokenHash } from '@/lib/home-group/server';

export function GET(request: Request) {
  return endpoint('display', async db => {
    const denied = () => failure(401, 'Доступ к экрану закрыт.');
    const authorization = request.headers.get('authorization');
    let hash = null;
    if (authorization !== null) {
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization)?.[1];
      if (!token) return denied();
      hash = tokenHash(token);
    } else if (await getAdminAuthStatus() !== 'authenticated') return denied();

    const { data, error } = await db.rpc('home_group_display', { p_hash: hash });
    if (error) throw error;
    return data ? reply(screen(data)) : denied();
  });
}
