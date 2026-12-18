import { NextResponse } from "next/server";
import { authFailureResponse, authorizeAdminRequest } from "@/lib/admin/serverAuth";
import {
  DELIVERY_MAX_IDS,
  isResendEmailId,
  normalizeDeliveryEvent,
} from "@/lib/admin/delivery";
export const dynamic = "force-dynamic";

const RESEND_TIMEOUT_MS = 5000;

type DeliveryStatus = { last_event: string | null; error: string | null };

function unavailable(): NextResponse {
  return NextResponse.json(
    { error: "Delivery check unavailable: RESEND_API_KEY is not configured." },
    { status: 503 },
  );
}

/** One provider call per id. Failures are reported per id, never turned into a fake status. */
async function readStatus(id: string, key: string): Promise<DeliveryStatus> {
  try {
    const response = await fetch(`https://api.resend.com/emails/${id}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (response.status === 404) {
      return { last_event: null, error: "unknown_email" };
    }
    if (!response.ok) {
      return { last_event: null, error: `resend_${response.status}` };
    }
    const payload = (await response.json()) as { last_event?: unknown };
    return { last_event: normalizeDeliveryEvent(payload.last_event), error: null };
  } catch {
    return { last_event: null, error: "provider_unreachable" };
  }
}

export async function POST(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    return unavailable();
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const raw = (json as { ids?: unknown })?.ids;
  if (!Array.isArray(raw) || raw.length === 0) {
    return NextResponse.json({ error: "ids must be a non-empty array" }, { status: 400 });
  }

  // Ids that are not Resend ids are skipped, not queried: the console stores what the send returned.
  const ids = raw
    .filter((value): value is string => typeof value === "string" && isResendEmailId(value))
    .slice(0, DELIVERY_MAX_IDS);

  const statuses: Record<string, DeliveryStatus> = {};
  for (const id of ids) {
    statuses[id] = await readStatus(id, key);
  }

  return NextResponse.json({ statuses });
}
