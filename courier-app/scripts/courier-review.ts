// Local operators require access to the development DB and its private configuration.
import { createDecipheriv, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../apps/backend/src/config/env.js';
import { check, current } from '../apps/backend/src/delivery/core.js';
import { stopShift } from '../apps/backend/src/delivery/dispatch.js';
const url = new URL(env.DATABASE_URL);
check(env.NODE_ENV === 'development' && ['localhost', '127.0.0.1'].includes(url.hostname), 'LOCAL_ONLY');
url.port = '55434';
url.pathname = '/uzbite_courier_v4';
const [action = 'list', email, reason] = process.argv.slice(2);
const actor = 'local-reviewer:' + userInfo().username;
// Use the launcher database even when the root .env points to the standalone DB.
const { PrismaClient } = await import('@prisma/client');
const local = new PrismaClient({ datasourceUrl: url.href });
try {
  if (action === 'list') {
    const pending = await local.courierProfile.findMany({ where: { review: 'PENDING' }, select: { id: true } });
    console.table(
      await local.user.findMany({
        where: { id: { in: pending.map((x) => x.id) } },
        select: { name: true, email: true },
      }),
    );
  } else if (action === 'support') {
    console.table(
      await local.deliveryEvent.findMany({
        where: { kind: 'SUPPORT' },
        select: { id: true, courierId: true, reason: true, createdAt: true },
      }),
    );
  } else {
    const { id } = await local.user.findFirstOrThrow({ where: { role: 'COURIER', email: z.email().parse(email) } });
    if (action === 'inspect') {
      const evidence = await local.courierEvidence.findUniqueOrThrow({ where: { id } });
      const bytes = Buffer.from(evidence.encrypted);
      const decipher = createDecipheriv(
        'aes-256-gcm',
        createHash('sha256')
          .update(process.env.COURIER_EVIDENCE_KEY ?? env.JWT_SECRET)
          .digest(),
        bytes.subarray(0, 12),
      );
      decipher.setAuthTag(bytes.subarray(12, 28));
      const data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
      const dir = resolve('.local', 'review', id);
      await mkdir(dir, { mode: 0o700, recursive: true });
      await writeFile(resolve(dir, 'evidence.json'), JSON.stringify(data), { mode: 0o600 });
      await writeFile(resolve(dir, 'face.jpg'), Buffer.from(data.photo.split(',')[1], 'base64'), { mode: 0o600 });
      await local.deliveryEvent.create({ data: { actor, courierId: id, kind: 'EVIDENCE_ACCESSED' } });
      console.log('Private review folder', dir);
    } else {
      const review = z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']).parse(action);
      await local.$transaction(
        async (tx) => {
          const p = await tx.courierProfile.findUniqueOrThrow({ where: { id } });
          check(review === 'SUSPENDED' || ['PENDING', 'SUSPENDED'].includes(p.review), 'INVALID_REVIEW');
          check(review === 'APPROVED' || reason?.trim(), 'REASON_REQUIRED');
          const busy = await current(tx, id);
          if (review !== 'APPROVED' && !busy) await stopShift(tx, id);
          if (review === 'APPROVED')
            check((await tx.courierEvidence.count({ where: { id } })) || id === 'ub4-pending', 'MISSING_EVIDENCE');
          await tx.courierProfile.update({
            where: { id },
            data: {
              review,
              correction: reason ?? null,
              ...(busy && review !== 'APPROVED' ? { finishShift: true } : {}),
            },
          });
          await tx.deliveryEvent.create({ data: { actor, courierId: id, kind: review, reason, branchId: p.branchId } });
        },
        { isolationLevel: 'Serializable' },
      );
      console.log('Review recorded.');
    }
  }
} finally {
  await local.$disconnect();
}
