// The round "profile icon": the person's initials on a colour that is always the same for the same name.

/** "Asha Sharma" -> "AS", "ravi" -> "R", "" -> "?" . Works for any script (Hindi names keep their first letters). */
export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = [...words[0]][0], last = words.length > 1 ? [...words[words.length - 1]][0] : '';
  return (first + last).toLocaleUpperCase('en');
}

const PALETTE = ['#1d5fa8', '#1f7a4d', '#6b3fa0', '#c0392b', '#b85a14', '#0e7490', '#a21caf', '#4d5b6a'];
/** A fixed colour (dark enough for white text) chosen from the name. */
export function avatarColor(name) {
  let h = 0;
  for (const ch of String(name ?? '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
