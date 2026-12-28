// Safety limits of the GPS report reader. An .xlsx is
// a zip of XML parts; the upload itself is capped at GPS_IMPORT_MAX_BYTES
// (2 MB, multer → 413), but 2 MB of deflate can unpack to gigabytes, so every
// part we inflate is bounded too. A one-day report has 11 zip entries and
// about 200 rows; the four parts we read unpack to ~55 KB.

/** Entries allowed in the zip central directory (a GPS report has 11). */
export const XLSX_MAX_ZIP_ENTRIES = 256;

/**
 * Unpacked size cap of ONE part (workbook, its rels, sharedStrings, the first
 * sheet). Inflation stops at the part's declared size and never above this.
 */
export const XLSX_MAX_PART_BYTES = 8 * 1024 * 1024;

/** Unpacked size cap of all parts read from one file together. */
export const XLSX_MAX_TOTAL_BYTES = 16 * 1024 * 1024;

/** Columns read per row — A…BL; cells further right are ignored (the report uses A…F). */
export const XLSX_MAX_COLUMNS = 64;

/** Rows searched for the header row and the «Za okres» line (the header is row 8). */
export const GPS_REPORT_HEADER_SCAN_ROWS = 50;

/** Data rows accepted in one report; more → 422 not-a-GPS-report. */
export const GPS_REPORT_MAX_ROWS = 2_000;
