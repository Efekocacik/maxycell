// The data folder a live package falls back to, shared by `npm run package:cpanel` and `npm run env:check -- --prod`
// so both check the value the package actually ships.
//
// The order log, audit trail, Sentos record, Privé and dealer files live in DATA_DIR. On cPanel it must sit OUTSIDE the
// app folder (every update replaces it). When only CPANEL_USER (the hosting account name, not a secret) is given, the
// package writes DATA_DIR=/home/<CPANEL_USER>/maxycell-data. A DATA_DIR that is set always wins and is never rewritten.

/**
 * DATA_DIR derived from CPANEL_USER, or undefined when DATA_DIR is already set or there is no CPANEL_USER.
 * Blank values count as unset, as in src/lib/envRules.ts.
 * @param {Record<string, string | undefined>} vars
 * @returns {string | undefined}
 */
export function cpanelDataDir(vars) {
  if (vars.DATA_DIR?.trim()) return undefined;
  const user = vars.CPANEL_USER?.trim();
  // Only a plain account name: anything else (a path, a stray comment, spaces) gives no default, so the DATA_DIR rule
  // reports the missing folder instead of the package shipping a wrong path.
  return user && /^[A-Za-z0-9_.-]{1,64}$/.test(user) && !/^\.+$/.test(user) ? `/home/${user}/maxycell-data` : undefined;
}
