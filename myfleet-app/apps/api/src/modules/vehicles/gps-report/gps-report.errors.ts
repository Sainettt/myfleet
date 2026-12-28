import { UnprocessableEntityException } from '@nestjs/common';

import {
  GPS_IMPORT_MULTI_DAY,
  GPS_IMPORT_MULTI_DAY_MESSAGE,
  GPS_IMPORT_NO_DATA,
  GPS_IMPORT_NO_DATA_MESSAGE,
  GPS_IMPORT_NOT_REPORT,
  GPS_IMPORT_NOT_REPORT_MESSAGE,
  GPS_IMPORT_NOT_PAST,
  GPS_IMPORT_NOT_PAST_MESSAGE,
  GPS_IMPORT_NOT_XLSX,
  GPS_IMPORT_NOT_XLSX_MESSAGE,
} from '@myfleet/shared';

// The 422 problems of the GPS report import. The web matches `extensions.code`; `detail` is the Polish fallback.
// `extensions.reason` (technical, English) says what exactly the reader
// refused — for support, never shown as the headline.

/** Not a readable .xlsx: not a zip, no workbook / sheet, a refused or broken part. */
export function notXlsx(reason: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: GPS_IMPORT_NOT_XLSX_MESSAGE,
    extensions: { code: GPS_IMPORT_NOT_XLSX, reason },
  });
}

/** An .xlsx without the report header row / «Za okres» line (or absurdly many rows). */
export function notReport(reason: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: GPS_IMPORT_NOT_REPORT_MESSAGE,
    extensions: { code: GPS_IMPORT_NOT_REPORT, reason },
  });
}

/** «Za okres» spans several days — `from` / `to` are the two `YYYY-MM-DD` dates. */
export function multiDay(from: string, to: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: GPS_IMPORT_MULTI_DAY_MESSAGE,
    extensions: { code: GPS_IMPORT_MULTI_DAY, from, to },
  });
}

/** The report day is today or later (Europe/Warsaw). */
export function notPast(date: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: GPS_IMPORT_NOT_PAST_MESSAGE,
    extensions: { code: GPS_IMPORT_NOT_PAST, date },
  });
}

/** No data row with a km value. */
export function noData(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: GPS_IMPORT_NO_DATA_MESSAGE,
    extensions: { code: GPS_IMPORT_NO_DATA },
  });
}
