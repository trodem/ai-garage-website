import { adminFetch } from "./session";

export type SendAdminEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; message: string };

/** Client helper for `POST /api/admin/send-email` (one recipient per call). */
export async function sendAdminEmail(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<SendAdminEmailResult> {
  try {
    const response = await adminFetch("/api/admin/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

    if (response.ok) {
      const json = (await response.json()) as { id?: string | null };
      return { ok: true, id: json.id ?? null };
    }
    if (response.status === 400) {
      return { ok: false, message: "Recipient, subject and message are all required." };
    }
    if (response.status === 429) {
      return { ok: false, message: "Hourly email limit reached. Try again later." };
    }
    if (response.status === 502) {
      return { ok: false, message: "The email provider rejected the message. Nothing was sent." };
    }
    return { ok: false, message: `Could not send the email (${response.status}).` };
  } catch {
    return { ok: false, message: "Could not send the email. Check your connection." };
  }
}
