import { Injectable } from '@nestjs/common';

import {
  ClaimStatus as PrismaClaimStatus,
  Role as PrismaRole,
} from '@myfleet/database';
import { SLA_CLOCK_STATUSES, type ClaimStatus } from '@myfleet/shared';

import { PrismaService } from '../prisma/prisma.service';

/**
 * `SLA_CLOCK_STATUSES` (`NA_WERYFIKACJI` + `REKLAMACJA`) as Prisma
 * enum members. Indexing by the shared name keeps the two enums in lock-step at
 * compile time.
 */
const SLA_CLOCK_PRISMA_STATUSES: readonly PrismaClaimStatus[] =
  SLA_CLOCK_STATUSES.map((s) => PrismaClaimStatus[s]);

/**
 * One on-the-clock claim (`NA_WERYFIKACJI` or `REKLAMACJA`) considered by the
 * daily verification-SLA digest.
 * Same anchor convention as the dashboard widget: `statusChangedAt ?? createdAt`.
 * `status` lets the digest mark reklamacja rows.
 */
export interface SlaDigestCandidateRow {
  nrZgl: string;
  status: ClaimStatus;
  carrierName: string | null;
  vehiclePlate: string | null;
  /** Live `Vehicle.sideNumber`; `null` when unset / no vehicle. */
  vehicleSideNumber: string | null;
  /** SLA anchor — `statusChangedAt ?? createdAt`. */
  anchorDate: Date;
}

/** Active-pracownik recipient of the digest. */
export interface DigestRecipientRow {
  email: string;
  name: string | null;
}

/**
 * Read-only repository for the verification-SLA cron/digest. Kept separate
 * from `DiagnosticsRepository` so the cron module has no dependency on the
 * diagnostics HTTP surface (and vice-versa) — the two share only the shared
 * `bucketForAnchor` calendar helper.
 */
@Injectable()
export class VerificationSlaRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * ALL claims currently in `NA_WERYFIKACJI` or `REKLAMACJA` — the "on the
   * clock" set (`SLA_CLOCK_STATUSES`). Uses the
   * `@@index([status, statusChangedAt])` index. The service buckets each row
   * via `bucketForAnchor`; the bucket can't be a SQL predicate because it
   * depends on the Polish working-day calendar.
   */
  async findOnSlaClock(): Promise<SlaDigestCandidateRow[]> {
    const rows = await this.prisma.tx.claim.findMany({
      where: { status: { in: [...SLA_CLOCK_PRISMA_STATUSES] } },
      orderBy: { statusChangedAt: 'asc' },
      select: {
        nrZgl: true,
        status: true,
        vehiclePlateSnapshot: true,
        // The side number — shown after the plate — read live.
        vehicle: { select: { sideNumber: true } },
        statusChangedAt: true,
        createdAt: true,
        carrier: { select: { user: { select: { name: true, login: true } } } },
      },
    });
    return rows.map((r) => ({
      nrZgl: r.nrZgl,
      status: r.status as ClaimStatus,
      carrierName: r.carrier?.user.name ?? r.carrier?.user.login ?? null,
      vehiclePlate: r.vehiclePlateSnapshot ?? null,
      vehicleSideNumber: r.vehicle?.sideNumber ?? null,
      anchorDate: r.statusChangedAt ?? r.createdAt,
    }));
  }

  /**
   * Active pracownik recipients: `role = 'pracownik' AND active = true AND
   * deletedAt IS NULL` (v1 = pracownik only, not admin). The
   * soft-delete client extension already injects `deletedAt: null`, but we set
   * it explicitly so the predicate is unambiguous and unit-test-safe.
   */
  async findActivePracownikRecipients(): Promise<DigestRecipientRow[]> {
    const rows = await this.prisma.tx.user.findMany({
      where: {
        role: PrismaRole.pracownik,
        active: true,
        deletedAt: null,
      },
      select: { email: true, name: true },
    });
    return rows.map((r) => ({ email: r.email, name: r.name }));
  }
}
