import { NextRequest, NextResponse } from 'next/server'
import { createHash, randomBytes } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import {
  ACADEMIC_EMAIL_HINT,
  isAcademicEmail,
  looksLikeEmail,
  normalizeEmail,
} from '@/lib/studentDomains'

// Starts the OPTIONAL verified-student badge flow: the user volunteers an
// academic address as a SECONDARY email (their login email is untouched
// and may be a Gmail address), and we mail a single-use link to it. The
// badge is only awarded once that link is opened, so what it attests is
// exactly "this person can read mail at this academic address" -- nothing
// more, and nothing is taken on trust from the browser.
//
// Supabase Auth has no secondary-email confirmation of its own (one email
// per user, and updateUser() replaces the login address), so the token is
// ours: 32 random bytes, stored only as a SHA-256 hash, expiring in 24h.
// See start_student_email_verification() in
// supabase/migrations/021_account_type_and_student_badge.sql.

export async function POST(request: NextRequest) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }

  let email: string
  try {
    const body = await request.json()
    email = normalizeEmail(String(body?.email ?? ''))
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!looksLikeEmail(email)) {
    return NextResponse.json({ error: 'That does not look like an email address.' }, { status: 400 })
  }

  if (!isAcademicEmail(email)) {
    return NextResponse.json(
      { error: `That address isn't recognised as an academic one. ${ACADEMIC_EMAIL_HINT}` },
      { status: 400 }
    )
  }

  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')

  // Writes the pending request as the signed-in user. Supersedes any
  // earlier unconfirmed request for this user, so a resend invalidates the
  // previous link instead of leaving several live at once.
  const { error: rpcError } = await supabase.rpc('start_student_email_verification', {
    p_email: email,
    p_token_hash: tokenHash,
  })

  if (rpcError) {
    return NextResponse.json({ error: rpcError.message }, { status: 400 })
  }

  const resendApiKey = process.env.RESEND_API_KEY
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://rentifyapp.nl'
  const confirmUrl = `${siteUrl}/api/student-verification/confirm?token=${encodeURIComponent(token)}`

  if (!resendApiKey) {
    // Same posture as the notification webhook: without a key there is no
    // way to send mail, and the honest answer is to say so rather than
    // report success for an email that was never sent.
    return NextResponse.json(
      { error: 'Email sending is not configured yet — RESEND_API_KEY is not set.' },
      { status: 503 }
    )
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Rentify <notifications@rentifyapp.nl>',
      to: email,
      subject: 'Confirm your student email for Rentify',
      html:
        `<p>Confirm this address to get the verified-student badge on your Rentify profile and listings.</p>` +
        `<p><a href="${confirmUrl}">Confirm my student email</a></p>` +
        `<p>This link can be used once and expires in 24 hours. ` +
        `If you didn't ask for this, you can ignore this email — nothing changes.</p>`,
    }),
  })

  if (!res.ok) {
    const errorBody = await res.text()
    return NextResponse.json({ error: `Could not send the email: ${errorBody}` }, { status: 502 })
  }

  return NextResponse.json({ sent: true, email })
}
