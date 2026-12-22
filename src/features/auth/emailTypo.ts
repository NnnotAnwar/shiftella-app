/**
 * A likely typo in the domain of an e-mail address ("gmial.com", "gmail.vom",
 * "seznam.cy") and the address it was probably meant to be. Sign-up shows it as
 * a one-tap fix: a mistyped address never gets the confirmation e-mail, and the
 * person simply never gets in.
 */

/** Mailbox providers our users actually use (CZ, SK, UA and international). */
const KNOWN_DOMAINS = [
  'gmail.com', 'googlemail.com', 'seznam.cz', 'email.cz', 'post.cz', 'centrum.cz', 'atlas.cz', 'volny.cz', 'tiscali.cz',
  'quick.cz', 'cbox.cz', 'iol.cz', 'o2active.cz',
  'azet.sk', 'centrum.sk', 'zoznam.sk', 'post.sk', 'atlas.sk', 'pobox.sk', 'stonline.sk', 'chello.sk', 'orangemail.sk',
  'szm.sk', 'inmail.sk', 'ukr.net', 'i.ua', 'meta.ua', 'bigmir.net',
  'outlook.com', 'outlook.cz', 'outlook.sk', 'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
  'yahoo.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.net', 'gmx.de', 'web.de', 'aol.com',
  'mail.com', 'email.com', 'yandex.com', 'mail.ua',
];

/** Common slips in the ending: .vom, .con, .cmo, .cz typed as .cy. Real endings (.co, .cc) are left alone. */
const TLD_FIXES: Record<string, string> = {
  vom: 'com', con: 'com', cmo: 'com', cim: 'com', xom: 'com', cpm: 'com', ocm: 'com', comm: 'com',
  cy: 'cz', xz: 'cz', zc: 'cz', cs: 'cz', ks: 'sk', skk: 'sk',
};

/** Optimal string alignment distance: insertions, deletions, substitutions and swaps of neighbours. */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/** The corrected address, or null when the domain looks fine (or unknown and not close to anything). */
export function suggestEmail(value: string): string | null {
  const email = value.trim();
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (KNOWN_DOMAINS.includes(domain)) return null;

  // 1. Closest known provider, allowing one slip in short names and two in longer ones.
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const known of KNOWN_DOMAINS) {
    const dist = distance(domain, known);
    if (dist < bestDistance) [best, bestDistance] = [known, dist];
  }
  const allowed = domain.length <= 7 ? 1 : 2;
  if (best && bestDistance > 0 && bestDistance <= allowed) return `${local}@${best}`;

  // 2. Unknown provider with a mistyped ending: company.con → company.com.
  const dot = domain.lastIndexOf('.');
  if (dot > 0) {
    const fixed = TLD_FIXES[domain.slice(dot + 1)];
    if (fixed) return `${local}@${domain.slice(0, dot)}.${fixed}`;
  }
  return null;
}
