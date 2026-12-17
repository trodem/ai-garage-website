/**
 * Owner-run tool for the dedicated admin console account (ADR-116, brief admin-console-mfa).
 * This script is the only service-role user (ADR-117): the console itself runs on the admin's own token.
 *
 *   node scripts/admin-account.mts create --email <address>
 *   node scripts/admin-account.mts rotate --email <address>
 *
 * Environment (shell session only, never a file, never Vercel, never printed).
 * The project URL may be a normal assignment. The service-role key must not be a quoted literal:
 *   $secure = Read-Host -AsSecureString -Prompt 'SUPABASE_SERVICE_ROLE_KEY'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = [System.Net.NetworkCredential]::new('', $secure).Password
 *   Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
 *
 * Safety:
 * - the password is read from a hidden prompt (typed twice), never from argv;
 * - a non-local URL is refused unless it is the pinned production origin, and the operator
 *   must type that project's ref (the prompt does not print it);
 * - the 14-character admin policy and a Have-I-Been-Pwned k-anonymity check run first
 *   (only the first 5 hex chars of the SHA-1 leave the machine; fail closed if unreachable
 *   or if the lookup exceeds 10 seconds);
 * - `create` refuses an existing email and never offers a public sign-up path;
 * - `rotate` then revokes every session of that user via the Auth admin logout route;
 * - for local automation only, a NON-TTY stdin is accepted as "first line = password",
 *   and only when the target host is 127.0.0.1 / localhost.
 */
import { createHash } from "node:crypto";
import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";
import {
  assertAdminAccountTarget,
  PRODUCTION_PROJECT_REF,
} from "../lib/admin/adminAccountTarget.ts";
import { validateAdminPassword } from "../lib/admin/passwordPolicy.ts";

type Command = "create" | "rotate";

function fail(message: string): never {
  process.stderr.write(`admin-account: ${message}\n`);
  process.exit(1);
}

function parseArgs(argv: string[]): { command: Command; email: string } {
  const [command, ...rest] = argv;
  if (command !== "create" && command !== "rotate") {
    fail("usage: node scripts/admin-account.mts <create|rotate> --email <address>");
  }
  const emailIndex = rest.indexOf("--email");
  const email = emailIndex >= 0 ? rest[emailIndex + 1]?.trim().toLowerCase() : undefined;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("a valid --email <address> is required");
  }
  return { command, email };
}

function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";

    const finish = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      process.stdout.write("\n");
    };

    function onData(chunk: string) {
      for (const ch of chunk) {
        if (ch === "\u0003") {
          finish();
          process.exit(130);
        }
        if (ch === "\r" || ch === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    }
    stdin.on("data", onData);
  });
}

async function readPipedPassword(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0] ?? "";
}

/** `true` when the password appears in the Pwned Passwords range data. Throws when unreachable. */
async function isPwned(password: string): Promise<boolean> {
  const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
    headers: { "Add-Padding": "true" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`pwned-passwords lookup failed (${response.status})`);
  }
  const body = await response.text();
  return body.split(/\r?\n/).some((line) => {
    const [hashSuffix, count] = line.split(":");
    return hashSuffix?.trim() === suffix && Number(count?.trim() ?? "0") > 0;
  });
}

async function main(): Promise<void> {
  const { command, email } = parseArgs(process.argv.slice(2));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in this shell session");
  }

  let target: "local" | "production";
  try {
    target = assertAdminAccountTarget(url);
  } catch (err) {
    fail(err instanceof Error ? err.message : "refusing this admin target");
  }
  const interactive = Boolean(process.stdin.isTTY);

  if (target === "production") {
    if (!interactive) {
      fail("a non-local project requires an interactive terminal (TTY)");
    }
    const typed = await ask("Type the production project ref to continue: ");
    if (typed !== PRODUCTION_PROJECT_REF) {
      fail("project ref did not match; aborted");
    }
  }

  let password: string;
  if (interactive) {
    password = await askHidden("Password: ");
    const again = await askHidden("Repeat password: ");
    if (password !== again) {
      fail("passwords do not match");
    }
  } else {
    password = await readPipedPassword();
  }

  const policy = validateAdminPassword(password, email);
  if (!policy.ok) {
    fail(`password rejected: ${policy.problems.join("; ")}`);
  }

  let pwned: boolean;
  try {
    pwned = await isPwned(password);
  } catch (err) {
    fail(`${err instanceof Error ? err.message : "pwned-passwords lookup failed"}; refusing to continue (fail closed)`);
  }
  if (pwned) {
    fail("password rejected: it appears in known data breaches");
  }

  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (command === "create") {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "GarIQ Admin" },
    });
    if (error || !data.user) {
      fail(`could not create the account: ${error?.message ?? "unknown error"}`);
    }

    const { error: adminError } = await client.from("platform_admins").insert({
      user_id: data.user.id,
      added_by: null,
      note: "dedicated admin (MFA)",
    });
    if (adminError) {
      fail(
        `account ${data.user.id} was created but the platform_admins row failed: ${adminError.message}. ` +
          "Insert the row manually before using the console.",
      );
    }

    process.stdout.write(`Created admin account ${data.user.id} (${email}). Enroll TOTP at the first sign-in.\n`);
    return;
  }

  // rotate: only for an ACTIVE platform admin.
  // The admin list is tiny: read the active rows and match the email through the auth admin API
  // (no admin_* RPC: after ADR-117 phase 2 this script has no EXECUTE on them).
  const { data: adminRows, error: adminLookupError } = await client
    .from("platform_admins")
    .select("user_id")
    .is("revoked_at", null);
  if (adminLookupError) {
    fail(`admin lookup failed: ${adminLookupError.message}`);
  }

  let matchedUserId: string | null = null;
  for (const row of adminRows ?? []) {
    const { data: userData, error: userError } = await client.auth.admin.getUserById(row.user_id);
    if (userError) {
      fail(`user lookup failed: ${userError.message}`);
    }
    if (userData.user?.email?.toLowerCase() === email) {
      matchedUserId = userData.user.id;
      break;
    }
  }
  if (!matchedUserId) {
    fail("no active platform admin with that email; refusing to change its password");
  }

  const { error: updateError } = await client.auth.admin.updateUserById(matchedUserId, { password });
  if (updateError) {
    fail(`could not rotate the password: ${updateError.message}`);
  }

  const revoked = await revokeSessionsAfterRotate({
    origin: new URL(url).origin,
    serviceKey,
    userId: matchedUserId,
    email,
    password,
  });
  if (revoked !== 204) {
    process.stderr.write(
      `password was rotated but existing sessions were not revoked: HTTP ${revoked}\n`,
    );
    process.exit(1);
  }
  process.stdout.write(`Password rotated for ${email}.\n`);
}

/**
 * Prefer the admin logout route. Local GoTrue v2.197 has no such route (plain
 * "404 page not found"). In that case sign in with the password just set and
 * call the user global logout, which revokes every session for that user.
 */
async function revokeSessionsAfterRotate(input: {
  origin: string;
  serviceKey: string;
  userId: string;
  email: string;
  password: string;
}): Promise<number> {
  const adminLogout = await fetch(
    `${input.origin}/auth/v1/admin/users/${input.userId}/logout?scope=global`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.serviceKey}`,
        apikey: input.serviceKey,
      },
    },
  );
  if (adminLogout.status === 204) {
    return 204;
  }
  const adminBody = await adminLogout.text();
  const routeMissing = adminLogout.status === 404 && adminBody.includes("page not found");
  if (!routeMissing) {
    return adminLogout.status;
  }

  const signIn = await fetch(`${input.origin}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: input.serviceKey,
      Authorization: `Bearer ${input.serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: input.email, password: input.password }),
  });
  if (!signIn.ok) {
    return signIn.status;
  }
  const signedIn = (await signIn.json()) as { access_token?: string };
  if (!signedIn.access_token) {
    return 401;
  }
  const logout = await fetch(`${input.origin}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${signedIn.access_token}`,
      apikey: input.serviceKey,
    },
  });
  return logout.status;
}

main().catch((err: unknown) => {
  fail(err instanceof Error ? err.message : "unexpected error");
});
