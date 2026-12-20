import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../config/database.js';
import { assert, ApiError } from '../utils/errors.js';
import { digest } from './core.js';

export async function session(userId: string, previous?: string) {
  const refreshToken = randomBytes(40).toString('hex');
  const row = await db.$transaction(async (tx) => {
    if (previous) {
      const deleted = await tx.session.deleteMany({
        where: { userId, refreshHash: digest(previous), expiresAt: { gt: new Date() } },
      });
      assert(deleted.count === 1, 401, 'EXPIRED', 'Sign in again.');
    }
    return tx.session.create({
      data: { userId, refreshHash: digest(refreshToken), expiresAt: new Date(Date.now() + 30 * 86400000) },
    });
  });
  return {
    refreshToken,
    accessToken: jwt.sign({ sid: row.id }, env.JWT_SECRET, {
      subject: userId,
      issuer: 'uzbite',
      audience: 'courier-v4',
      expiresIn: '15m',
    }),
  };
}
export async function identify(token: string) {
  try {
    const claims = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'uzbite',
      audience: 'courier-v4',
    });
    if (typeof claims === 'string' || !claims.sid || !claims.sub) throw Error();
    const s = await db.session.findFirst({
      where: { id: claims.sid, userId: claims.sub, user: { role: 'COURIER' }, expiresAt: { gt: new Date() } },
    });
    if (s) return { id: s.userId, sessionId: s.id, accessExpiresAt: Number(claims.exp) * 1000 };
  } catch (e) {
    if (e instanceof Error && e.name.startsWith('Prisma')) throw e;
  }
  throw new ApiError(401, 'EXPIRED', 'Sign in again.');
}
