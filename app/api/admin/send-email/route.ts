import { AdminMessageEmail } from '@/emails/AdminMessageEmail';
import {
  ADMIN_EMAIL_HOURLY_CAP,
  ADMIN_EMAIL_RETRY_AFTER_SECONDS,
} from '@/lib/admin/limits';
import { authFailureResponse, authorizeAdminRequest } from '@/lib/admin/serverAuth';
import { getSupabaseServiceClient } from '@/lib/admin/supabaseServiceClient';
import { render } from '@react-email/render';
import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  to: z.string().trim().email(),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Subject must be a single line'),
  body: z.string().trim().min(1).max(5000),
});

export async function POST(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  // Per-admin cap (rolling hour), counted from the audit log and checked before any Resend call,
  // so a stolen session cannot relay mass mail through the verified sender domain.
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { count: sentLastHour, error: countError } = await getSupabaseServiceClient()
    .from('admin_actions')
    .select('id', { count: 'exact', head: true })
    .eq('actor_user_id', auth.userId)
    .eq('action', 'email_sent')
    .gte('created_at', since);
  if (countError) {
    console.error('admin_email_cap_count_failed', {
      message: countError.message,
      code: countError.code,
    });
    return NextResponse.json({ error: 'Query failed' }, { status: 500 });
  }
  if ((sentLastHour ?? 0) >= ADMIN_EMAIL_HOURLY_CAP) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      {
        status: 429,
        headers: { 'Retry-After': String(ADMIN_EMAIL_RETRY_AFTER_SECONDS) },
      },
    );
  }

  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.GARAGE_INVITE_EMAIL_FROM;
  if (!resendKey || !from) {
    return NextResponse.json(
      { error: 'Server misconfigured: missing Resend configuration.' },
      { status: 500 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { to, subject, body } = parsed.data;

  // Recipient must be an existing GarIQ user (exact email match); never a free-form address.
  const client = getSupabaseServiceClient();
  const { data: lookup, error: lookupError } = await client.rpc('admin_list_users', {
    p_search: to,
    p_limit: 5,
    p_offset: 0,
  });
  if (lookupError) {
    console.error('admin_target_lookup_failed', {
      message: lookupError.message,
      code: lookupError.code,
    });
    return NextResponse.json({ error: 'Query failed' }, { status: 500 });
  }
  const matches = (lookup as { rows?: { user_id: string; email: string }[] } | null)?.rows;
  const targetUserId =
    matches?.find((row) => row.email.toLowerCase() === to.toLowerCase())?.user_id ?? null;
  if (!targetUserId) {
    return NextResponse.json({ error: 'Recipient is not a GarIQ user' }, { status: 404 });
  }

  const html = await render(AdminMessageEmail({ subject, body }));

  const resend = new Resend(resendKey);
  const { data, error } = await resend.emails.send({ from, to, subject, html });

  if (error) {
    // Never log the message body.
    console.error('resend_admin_email_failed', {
      message: error.message,
      name: error.name,
    });
    return NextResponse.json({ error: 'Failed to send email' }, { status: 502 });
  }

  const resendId = data?.id ?? null;

  const { error: logError } = await client.from('admin_actions').insert({
    actor_user_id: auth.userId,
    action: 'email_sent',
    target_user_id: targetUserId,
    metadata: { to, subject, resend_id: resendId },
  });
  if (logError) {
    // The email already went out: still report success, but record the logging failure.
    console.error('admin_email_sent_log_failed', {
      message: logError.message,
      code: logError.code,
    });
  }

  return NextResponse.json({ ok: true, id: resendId });
}
