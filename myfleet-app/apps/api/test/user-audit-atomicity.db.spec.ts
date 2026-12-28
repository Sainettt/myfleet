/**
 * DB-backed proof that the writes of «Użytkownicy» and of change-password
 * share the transaction of their `audit_log` row: the real `AuditInterceptor`
 * runs around the real services on Postgres, once with an audit writer that
 * fails (nothing may survive) and once with one that works.
 *
 * Creates its own rows (unique suffix) and removes them. Skipped when
 * `DATABASE_URL` is not set. Run it against a scratch database.
 */

import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { defer, lastValueFrom } from 'rxjs';

import { prisma } from '@myfleet/database';

import { AuditInterceptor } from '../src/common/audit/audit.interceptor';
import type { AuditWriter } from '../src/modules/audit/audit.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { RefreshTokenRepository } from '../src/modules/auth/refresh-token.repository';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { UsersRepository } from '../src/modules/users/users.repository';
import { UsersService } from '../src/modules/users/users.service';

const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;

const RUN = `${Date.now()}`;
const n = (s: string): string => `ua-${RUN}-${s}`;

describeIfDb('user writes and their audit row commit together (real Postgres)', () => {
  const prismaService = new PrismaService();
  const refreshTokens = new RefreshTokenRepository(prismaService);
  const passwords = { hash: async (s: string) => `hashed:${s}` };
  const mail = {
    enqueueAccountCreated: jest.fn(async () => undefined),
    enqueueAccountDeactivated: jest.fn(async () => undefined),
  };
  const users = new UsersService(
    new UsersRepository(prismaService),
    passwords as never,
    refreshTokens,
    mail as never,
  );
  const auth = new AuthService(
    users,
    passwords as never,
    {} as never,
    {} as never,
    refreshTokens,
    mail as never,
    { signAsync: async (p: { jti?: string }) => `jwt-${RUN}-${p.jti ?? 'access'}` } as never,
    prismaService,
    { get: (key: string) => (key.endsWith('_TTL') ? '1h' : 'secret') } as never,
    {} as never,
    {} as never,
  );

  /** Runs `handler` as an `@Audit()` route; `auditFails` breaks the audit write. */
  function audited<T>(handler: () => Promise<T>, auditFails: boolean): Promise<T> {
    const writer = {
      log: async () => {
        if (auditFails) throw new Error('audit down');
      },
    } as unknown as AuditWriter;
    const reflector = {
      getAllAndOverride: () => ({ action: 'updateUser', targetType: 'User' }),
    } as unknown as Reflector;
    const interceptor = new AuditInterceptor(reflector, writer, prismaService);
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({ headers: {}, method: 'POST', user: { sub: 'x', role: 'admin' } }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => defer(handler) };
    return lastValueFrom(interceptor.intercept(context, next)) as Promise<T>;
  }

  async function seedUser(tag: string): Promise<string> {
    const u = await prisma.user.create({
      data: {
        login: n(tag),
        email: `${n(tag)}@example.com`,
        passwordHash: 'old',
        role: 'pracownik',
        name: 'Przed',
        mustChangePassword: true,
      },
    });
    await prisma.refreshToken.create({
      data: {
        userId: u.id,
        tokenHash: n(`old-${tag}`),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    return u.id;
  }
  const load = (id: string) =>
    prisma.user.findUniqueOrThrow({ where: { id }, include: { refreshTokens: true } });

  beforeEach(() => jest.clearAllMocks());

  afterAll(async () => {
    const mine = { login: { startsWith: `ua-${RUN}-` } };
    await prisma.refreshToken.deleteMany({ where: { user: mine } });
    await prisma.user.deleteMany({ where: mine });
    await prisma.$disconnect();
  });

  it('create: no account and no mail when the audit row fails', async () => {
    const dto = {
      login: n('new'),
      email: `${n('new')}@example.com`,
      name: 'Nowy',
      role: 'pracownik',
    } as const;
    await expect(audited(() => users.create(dto as never), true)).rejects.toThrow('audit down');
    expect(await prisma.user.count({ where: { login: dto.login } })).toBe(0);
    expect(mail.enqueueAccountCreated).not.toHaveBeenCalled();

    await audited(() => users.create(dto as never), false);
    expect(await prisma.user.count({ where: { login: dto.login } })).toBe(1);
    expect(mail.enqueueAccountCreated).toHaveBeenCalledTimes(1);
  });

  it('update, deactivate, delete, password reset: rolled back with the audit row', async () => {
    const id = await seedUser('admin-ops');
    for (const op of [
      () => users.update(id, { name: 'Po' }),
      () => users.deactivate(id),
      () => users.softDelete(id),
      () => users.resetPassword(id, { mode: 'generate' }),
    ]) {
      await expect(audited<unknown>(op, true)).rejects.toThrow('audit down');
    }
    const after = await load(id);
    expect(after).toMatchObject({
      name: 'Przed',
      active: true,
      deletedAt: null,
      passwordHash: 'old',
    });
    expect(after.refreshTokens.map((t) => t.revokedAt)).toEqual([null]);
    expect(mail.enqueueAccountDeactivated).not.toHaveBeenCalled();
  });

  it('change-password: password, new session and revocations are one unit', async () => {
    const id = await seedUser('self');
    await expect(audited(() => auth.changePassword(id, 'Nowe!', {}), true)).rejects.toThrow(
      'audit down',
    );
    const rolledBack = await load(id);
    expect(rolledBack.passwordHash).toBe('old');
    expect(rolledBack.refreshTokens.map((t) => t.revokedAt)).toEqual([null]);

    const { user } = await audited(() => auth.changePassword(id, 'Nowe!', {}), false);
    expect(user.mustChangePassword).toBe(false);
    const done = await load(id);
    expect(done.passwordHash).toBe('hashed:Nowe!');
    expect(done.refreshTokens.filter((t) => t.revokedAt === null)).toHaveLength(1);
    expect(done.refreshTokens).toHaveLength(2);
  });
});
