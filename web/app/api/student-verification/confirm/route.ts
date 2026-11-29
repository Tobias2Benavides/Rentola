import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'

// Opened from the link in the verification email. Deliberately does NOT
// require a Rentify session: the link is typically clicked in whatever
// browser the user reads mail in, where they may well not be signed in.
// The token is the only credential, and it is single-use, expiring, and
// stored only as a hash -- so possession of the link is exactly the proof
// we wanted, namely control of the academic mailbox.
//
// confirm_student_email() is SECURITY DEFINER, which is also what lets it
// past the guard trigger that stops a user setting student_verified on
// themselves through an ordinary profile update.

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin

  function redirectWith(params: Record<string, string>) {
    const url = new URL('/profile', siteUrl)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    return NextResponse.redirect(url)
  }

  if (!token) {
    return redirectWith({ student_verification: 'invalid' })
  }

  const tokenHash = createHash('sha256').update(token).digest('hex')

  // Service role because there is no user session to act as here. The RPC
  // itself authorizes by token, not by caller, and resolves the user from
  // the stored request row -- the token never names a user, so this cannot
  // be pointed at someone else's profile.
  const admin = createAdminClient()
  const { error } = await admin.rpc('confirm_student_email', { p_token_hash: tokenHash })

  if (error) {
    return redirectWith({ student_verification: 'failed', reason: error.message })
  }

  return redirectWith({ student_verification: 'confirmed' })
}
