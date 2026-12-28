import { Injectable } from '@nestjs/common';

import type {
  GpsPosition,
  GpsProvider,
  GpsTrip,
  GpsVehicleRef,
} from '../gps.types';

/**
 * Stub for the real GPS vendor.
 *
 * Connecting a real vendor changes ONLY this file; `GPS_PROVIDER=vendor`
 * switches it on. The public surface (`GpsProvider`) is fixed so the
 * service / controller / Redis cache layer all remain untouched.
 *
 * Authentication, vehicle id mapping and rate-limit handling go here.
 */
@Injectable()
export class GpsVendorProvider implements GpsProvider {
  readonly source = 'vendor' as const;

  async getCurrentPositions(
    _vehicles: GpsVehicleRef[],
  ): Promise<GpsPosition[]> {
    throw new Error(
      'GpsVendorProvider not yet implemented',
    );
  }

  async getTrips(
    _vehicle: GpsVehicleRef,
    _from: Date,
    _to: Date,
  ): Promise<GpsTrip[]> {
    throw new Error(
      'GpsVendorProvider.getTrips not yet implemented',
    );
  }
}
