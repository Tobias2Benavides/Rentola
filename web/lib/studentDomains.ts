// Which email addresses count as academic for the OPTIONAL
// verified-student badge.
//
// IMPORTANT: this is NOT a signup restriction. Rentify is students-first,
// not students-only -- anyone can sign up, list and rent with any email
// address, and the badge is a trust signal on top, never a gate. This list
// is only consulted when someone volunteers a SECONDARY academic address
// in order to earn the badge; their login email is untouched and may be a
// Gmail address.
//
// Kept deliberately conservative. A domain that is missing just means a
// genuine student gets told to use their university address instead of
// this particular one -- annoying but harmless. A domain wrongly included
// would mean a badge that claims something untrue, which is the failure
// that matters. Extend as real users turn up.

const ACADEMIC_SUFFIXES = [
  // Generic academic TLDs / second-level domains
  '.edu',
  '.ac.uk',
  '.edu.au',
  '.ac.nz',
  '.edu.sg',
  '.ac.jp',
  '.edu.cn',

  // Dutch universities and universities of applied sciences. Tilburg is
  // first because that is where Rentify starts.
  'tilburguniversity.edu',
  'uvt.nl',
  'fontys.nl',
  'avans.nl',
  'student.avans.nl',
  'uva.nl',
  'student.uva.nl',
  'vu.nl',
  'student.vu.nl',
  'student.eur.nl',
  'eur.nl',
  'uu.nl',
  'students.uu.nl',
  'student.ru.nl',
  'ru.nl',
  'leidenuniv.nl',
  'umail.leidenuniv.nl',
  'student.rug.nl',
  'rug.nl',
  'student.utwente.nl',
  'utwente.nl',
  'student.tudelft.nl',
  'tudelft.nl',
  'student.tue.nl',
  'tue.nl',
  'wur.nl',
  'student.maastrichtuniversity.nl',
  'maastrichtuniversity.nl',
  'hva.nl',
  'student.hva.nl',
  'hu.nl',
  'student.hu.nl',
  'hhs.nl',
  'student.hhs.nl',
  'inholland.nl',
  'student.inholland.nl',
  'hanze.nl',
  'st.hanze.nl',
  'saxion.nl',
  'student.saxion.nl',
  'nhlstenden.com',
  'student.nhlstenden.com',
  'zuyd.nl',
  'student.zuyd.nl',
  'han.nl',
  'student.han.nl',
] as const

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function emailDomain(email: string): string | null {
  const at = normalizeEmail(email).lastIndexOf('@')
  if (at <= 0 || at === email.length - 1) return null
  return normalizeEmail(email).slice(at + 1)
}

/** Shape check only -- says nothing about whether the address exists. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(normalizeEmail(email))
}

export function isAcademicEmail(email: string): boolean {
  const domain = emailDomain(email)
  if (!domain) return false
  return ACADEMIC_SUFFIXES.some(
    (suffix) =>
      domain === suffix.replace(/^\./, '') ||
      domain.endsWith(suffix.startsWith('.') ? suffix : `.${suffix}`)
  )
}

export const ACADEMIC_EMAIL_HINT =
  'Use your university address (for example @tilburguniversity.edu). ' +
  'This stays separate from the email you sign in with.'
