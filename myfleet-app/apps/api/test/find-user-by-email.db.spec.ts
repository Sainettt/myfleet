/**
 * DB-backed proof of `UsersRepository.findByEmail` (the first Google sign-in):
 * letter case is ignored, `_` in an address is not a wildcard, and accounts
 * that differ only in case are never picked at random.
 *
 * Creates its own rows (unique suffix) and removes them. Skipped when
 * `DATABASE_URL` is not set. Run it against a scratch database.
 */

import { prisma } from '@myfleet/database';

import { PrismaService } from '../src/modules/prisma/prisma.service';
import { UsersRepository } from '../src/modules/users/users.repository';

const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;
const RUN = `${Date.now()}`;

describeIfDb('findByEmail (real Postgres)', () => {
  const repo = new UsersRepository(new PrismaService());
  let seq = 0;
  const seed = (email: string) =>
    prisma.user.create({
      data: { login: `fe-${RUN}-${(seq += 1)}`, email, passwordHash: 'x', role: 'pracownik' },
    });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { login: { startsWith: `fe-${RUN}-` } } });
    await prisma.$disconnect();
  });

  it('finds an account stored with capitals', async () => {
    const u = await seed(`Jan.Kowalski${RUN}@Example.com`);
    expect((await repo.findByEmail(`jan.kowalski${RUN}@example.com`))?.id).toBe(u.id);
  });

  it('does not treat _ as a wildcard', async () => {
    await seed(`annaXnowak${RUN}@example.com`);
    expect(await repo.findByEmail(`anna_nowak${RUN}@example.com`)).toBeNull();
  });

  it('accounts differing only in case: the exact address wins, otherwise nobody', async () => {
    await seed(`EWA${RUN}@example.com`);
    await seed(`Ewa${RUN}@example.com`);
    expect(await repo.findByEmail(`ewa${RUN}@example.com`)).toBeNull();
    const exact = await seed(`ewa${RUN}@example.com`);
    expect((await repo.findByEmail(`ewa${RUN}@example.com`))?.id).toBe(exact.id);
  });
});
