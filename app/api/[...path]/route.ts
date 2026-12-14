import { dispatch } from '@/lib/server/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return dispatch(req, path || []);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
