// Prints the permission matrix to stdout:
//   npm run -s authz:matrix -w @myfleet/shared

import { renderPermissionMatrix } from '../src/permissions-matrix';

process.stdout.write(`${renderPermissionMatrix()}\n`);
