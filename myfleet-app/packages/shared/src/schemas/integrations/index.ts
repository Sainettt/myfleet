// Integrations schema barrel.
//
// Wire DTOs for `/api/v1/integrations/*`and
// One file per upstream:
//   ./vies.ts        — VIES VAT lookup
//   ./whitelist.ts   — Biała Lista MF
//   ./gps.ts         — GPS tracker (mock + future vendor)

export * from './vies';
export * from './whitelist';
export * from './gps';
