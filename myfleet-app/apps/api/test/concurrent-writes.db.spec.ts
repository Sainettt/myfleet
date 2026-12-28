/**
 * DB-backed proof that simultaneous requests cannot break the wyjazd / wniosek
 * rules (migration `20261226120000_one_active_delegation` + conditional
 * updates). Runs the real repositories on Postgres:
 *   - two creates for the same tractor / trailer / driver → one wyjazd, one 409;
 *   - a finished, cancelled or soft-deleted wyjazd never blocks a new one;
 *   - two transitions from the same status → one wins, the other gets 409;
 *   - two decisions on the same version of a wniosek → one wins, one 409.
 *
 * Creates its own rows (unique suffix) and removes them. Skipped when
 * `DATABASE_URL` is not set. Run it against a scratch database.
 */

import { prisma } from '@myfleet/database';

import { ClaimsRepository } from '../src/modules/claims/claims.repository';
import {
  DelegationsRepository,
  type CreateDelegationData,
} from '../src/modules/delegations/delegations.repository';
import { PrismaService } from '../src/modules/prisma/prisma.service';

const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;

const RUN = `${Date.now()}`;
const n = (s: string): string => `CW-${RUN}-${s}`;

/** `'ok'` or the HTTP status of the refusal, sorted — the order of a race is free. */
async function outcomes(...ps: Promise<unknown>[]): Promise<unknown[]> {
  const settled = await Promise.allSettled(ps);
  return settled
    .map((r) =>
      r.status === 'fulfilled'
        ? 'ok'
        : ((r.reason as { getStatus?: () => number }).getStatus?.() ?? String(r.reason)),
    )
    .sort();
}

describeIfDb('simultaneous writes (real Postgres)', () => {
  const prismaService = new PrismaService();
  const delegations = new DelegationsRepository(prismaService);
  const claims = new ClaimsRepository(prismaService);

  const ids = { users: [] as string[], carrier: '', trailerType: '' };
  let seq = 0;

  const vehicle = async (): Promise<string> =>
    (
      await prisma.vehicle.create({
        data: {
          carrierId: ids.carrier,
          plateNumber: n(`V${(seq += 1)}`),
          certificateL: true,
          euro: 'VI',
          type: 'STD',
        },
      })
    ).id;
  const trailer = async (): Promise<string> =>
    (
      await prisma.trailer.create({
        data: {
          carrierId: ids.carrier,
          trailerTypeId: ids.trailerType,
          plateNumber: n(`T${(seq += 1)}`),
          sideClearance: 2.5,
        },
      })
    ).id;
  const driver = async (): Promise<string> =>
    (
      await prisma.driver.create({
        data: {
          carrierId: ids.carrier,
          loginSlug: n(`d${(seq += 1)}`),
          firstName: 'Jan',
          lastName: 'Testowy',
          phone: '+48000000000',
          idDocumentNumber: 'X',
          nationality: 'PL',
        },
      })
    ).id;

  async function trip(
    shared: Partial<Pick<CreateDelegationData, 'vehicleId' | 'trailerId' | 'driverId'>> = {},
  ): Promise<CreateDelegationData> {
    return {
      carrierId: ids.carrier,
      vehicleId: shared.vehicleId ?? (await vehicle()),
      trailerId: shared.trailerId ?? (await trailer()),
      driverId: shared.driverId ?? (await driver()),
      driverNameSnapshot: 'Jan Testowy',
      driverPhoneSnapshot: null,
      departureAt: new Date('2026-11-10T08:00:00.000Z'),
      departureCountry: 'PL',
      departurePostalCode: '00-001',
      plannedReturnAt: new Date('2026-11-20T00:00:00.000Z'),
      returnCountry: 'PL',
      returnPostalCode: '00-001',
      notes: null,
      reportedById: ids.users[0]!,
      reportedAt: new Date('2026-11-01T08:00:00.000Z'),
      plannerId: null,
      lateNotice: false,
    } as unknown as CreateDelegationData;
  }

  beforeAll(async () => {
    for (const [tag, role] of [
      ['car', 'przewoznik'],
      ['op', 'opiekun'],
    ] as const) {
      const u = await prisma.user.create({
        data: { login: n(tag), email: `${n(tag)}@example.com`, passwordHash: 'x', role, name: tag },
      });
      ids.users.push(u.id);
    }
    ids.carrier = (
      await prisma.carrier.create({
        data: {
          userId: ids.users[0]!,
          opiekunId: ids.users[1]!,
          nip: '0000000000',
          vatId: 'PL0000000000',
          contactPerson: 'T',
          phone: '+480000',
          ordersEmail: 'o@example.com',
          accountEur: 'PL00',
          insuranceValue: 1,
          companyAddress: 'ul. Testowa 1',
        },
      })
    ).id;
    ids.trailerType = (await prisma.trailerType.create({ data: { name: n('type') } })).id;
  });

  afterAll(async () => {
    const own = { where: { carrierId: ids.carrier } };
    await prisma.claim.deleteMany(own);
    await prisma.delegation.deleteMany(own);
    await prisma.vehicle.deleteMany(own);
    await prisma.driver.deleteMany(own);
    await prisma.trailer.deleteMany(own);
    await prisma.trailerType.deleteMany({ where: { id: ids.trailerType } });
    await prisma.carrier.deleteMany({ where: { id: ids.carrier } });
    await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
    await prisma.$disconnect();
  });

  it.each([
    ['vehicleId', vehicle, 'Ta maszyna'],
    ['trailerId', trailer, 'Ta naczepa'],
    ['driverId', driver, 'Ten kierowca'],
  ] as const)('two creates sharing %s → one wyjazd, one 409', async (key, make, subject) => {
    const id = await make();
    const [a, b] = [await trip({ [key]: id }), await trip({ [key]: id })];
    expect(await outcomes(delegations.create(a), delegations.create(b))).toEqual([409, 'ok']);
    expect(await prisma.delegation.count({ where: { [key]: id } })).toBe(1);
    await expect(delegations.create(await trip({ [key]: id }))).rejects.toThrow(subject);
  });

  it('a finished, cancelled or soft-deleted wyjazd does not block a new one', async () => {
    const shared = { vehicleId: await vehicle(), trailerId: await trailer(), driverId: await driver() };
    for (const data of [
      { status: 'zjechal' },
      { status: 'anulowany', cancelledAt: new Date(), cancelReason: 'manual' },
      { deletedAt: new Date() },
    ] as const) {
      const row = await delegations.create(await trip(shared));
      await prisma.delegation.update({ where: { id: row.id }, data });
    }
    await expect(delegations.create(await trip(shared))).resolves.toBeDefined();
  });

  it('cancel and «gotowy» from the same status → one wins, the other 409', async () => {
    const row = await delegations.create(await trip());
    expect(
      await outcomes(
        delegations.update(
          row.id,
          { status: 'anulowany', cancelledAt: new Date(), cancelReason: 'manual' },
          'zgloszony',
        ),
        delegations.update(row.id, { status: 'gotowy' }, 'zgloszony'),
      ),
    ).toEqual([409, 'ok']);
  });

  it('two decisions on the same version of a wniosek → one wins, the other 409', async () => {
    const vehicleId = await vehicle();
    const { id } = await prisma.claim.create({
      data: {
        nrZgl: n('GWA'),
        carrierId: ids.carrier,
        vehicleId,
        vehiclePlateSnapshot: 'X',
        dateStart: new Date('2026-11-01'),
        dateEnd: new Date('2026-11-14'),
        timeFrom: '08:00',
        timeTo: '16:00',
        mileage: 5000,
        drivenDays: 10,
        kmPerDay: 500,
        kmGuaranteed: 5400,
        kmDifference: 400,
        paymentEur: 200,
        ratePerKmEffective: 0.5,
        breakdown: {},
      },
    });
    const read = (await claims.findByNrZgl(n('GWA')))!;
    const decide = (comment: string) =>
      prisma.$transaction((tx) =>
        claims.updateWithin(tx as never, id, { status: 'ODRZUCONO', decisionComment: comment }, read),
      );
    expect(await outcomes(decide('A'), decide('B'))).toEqual([409, 'ok']);

    // Same status, but the row moved since it was read (a re-verification).
    const before = (await claims.findByNrZgl(n('GWA')))!;
    await claims.update(id, { paymentEur: 250 });
    await expect(
      claims.update(id, { approverGateClearedAt: new Date() }, before),
    ).rejects.toMatchObject({ status: 409 });
  });
});
