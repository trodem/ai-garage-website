import { AdminMessageEmail } from '@/emails/AdminMessageEmail';
import { ADMIN_EMAIL_RETRY_AFTER_SECONDS } from '@/lib/admin/limits';
import { authFailureResponse, authorizeAdminRequest, queryFailed } from '@/lib/admin/serverAuth';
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

type RpcError = { message: string; code?: string };

function emailCapResponse(): NextResponse {
  return NextResponse.json(
    { error: 'Rate limit exceeded' },
    {
      status: 429,
      headers: { 'Retry-After': String(ADMIN_EMAIL_RETRY_AFTER_SECONDS) },
    },
  );
}

function emailMisconfigured(): NextResponse {
  return NextResponse.json(
    { error: 'Server misconfigured: missing email configuration.' },
    { status: 500 },
  );
}

/** Cap and missing audit hash are raised by reserve. Other failures stay on the shared mapper. */
function reserveFailed(error: RpcError, httpStatus?: number): NextResponse {
  if (error.code === 'P0001' && error.message.includes('email_cap_exceeded')) {
    return emailCapResponse();
  }
  if (error.code === 'P0001' && error.message.includes('email_audit_unconfigured')) {
    return emailMisconfigured();
  }
  return queryFailed('admin_email_reserve', error, httpStatus);
}

export async function POST(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.GARAGE_INVITE_EMAIL_FROM;
  const auditSecret = process.env.ADMIN_CONSOLE_EMAIL_AUDIT_SECRET?.trim();
  if (!resendKey || !from || !auditSecret) {
    return emailMisconfigured();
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
  const client = auth.client;

  // Recipient must be an existing GarIQ user (exact email match); never a free-form address.
  const {
    data: lookup,
    error: lookupError,
    status: lookupStatus,
  } = await client.rpc('admin_console_list_users', {
    p_search: to,
    p_limit: 5,
    p_offset: 0,
  });
  if (lookupError) {
    return queryFailed('admin_target_lookup', lookupError, lookupStatus);
  }
  const matches = (lookup as { rows?: { user_id: string; email: string }[] } | null)?.rows;
  const targetUserId =
    matches?.find((row) => row.email.toLowerCase() === to.toLowerCase())?.user_id ?? null;
  if (!targetUserId) {
    return NextResponse.json({ error: 'Recipient is not a GarIQ user' }, { status: 404 });
  }

  const { data: reservationId, error: reserveError, status: reserveStatus } = await client.rpc(
    'admin_console_reserve_email_send',
    {
      p_target_user_id: targetUserId,
      p_to: to,
      p_subject: subject,
    },
  );
  if (reserveError) {
    return reserveFailed(reserveError, reserveStatus);
  }
  if (typeof reservationId !== 'string' || reservationId.length === 0) {
    return queryFailed('admin_email_reserve', { message: 'reservation id missing', code: '22023' });
  }

  const release = async () => {
    const { error: releaseError } = await client.rpc('admin_console_release_email_reservation', {
      p_reservation_id: reservationId,
    });
    if (releaseError) {
      console.error('admin_email_reservation_release_failed', { code: releaseError.code });
    }
  };

  let resendId: string;
  try {
    const html = await render(AdminMessageEmail({ subject, body }));
    const resend = new Resend(resendKey);
    const { data, error } = await resend.emails.send({ from, to, subject, html });
    if (error || !data?.id) {
      if (error) {
        console.error('resend_admin_email_failed', {
          message: error.message,
          name: error.name,
        });
      }
      await release();
      return NextResponse.json({ error: 'Failed to send email' }, { status: 502 });
    }
    resendId = data.id;
  } catch (err) {
    console.error('resend_admin_email_failed', {
      message: err instanceof Error ? err.message : 'send failed',
    });
    await release();
    return NextResponse.json({ error: 'Failed to send email' }, { status: 502 });
  }

  const { error: logError } = await client.rpc('admin_console_commit_email_sent', {
    p_reservation_id: reservationId,
    p_resend_id: resendId,
    p_audit_secret: auditSecret,
  });
  if (logError) {
    // The email already went out. Do not release the reservation; log the code only.
    console.error('admin_email_sent_log_failed', { code: logError.code });
  }

  return NextResponse.json({ ok: true, id: resendId });
}
