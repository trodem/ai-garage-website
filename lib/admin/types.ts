/** Response shapes of `/api/admin/*` (mirror the `admin_*` SQL functions, ADR-115). */

export interface AdminActionRow {
  id: string;
  /** `null` once the actor's account was deleted (FK is `ON DELETE SET NULL`, ADR-116). */
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  target_user_id: string | null;
  target_email: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminMonthlySignups {
  /** `YYYY-MM`. */
  month: string;
  count: number;
}

export interface AdminMonthlyAiUsage {
  /** `YYYY-MM`. */
  month: string;
  tokens: number;
  credits: number;
  requests: number;
}

export interface AdminTrialConversion {
  /** Profiles whose trial ended, testers included. */
  eligible: number;
  /** Of those, the ones holding an active subscription today. */
  converted: number;
  /** `converted / eligible`, 4 decimals; `null` when `eligible` is 0. */
  rate: number | null;
}

/** ADR-119: display-only estimate, never billing truth. */
export interface AdminMrrEstimate {
  /** Both prices are set in `plan_catalog`. */
  configured: boolean;
  monthly: number;
  yearly: number;
  amount_chf: number | null;
}

export interface AdminDashboardMetrics {
  total_users: number;
  new_users_30d: number;
  users_in_trial: number;
  active_subscribers: number;
  expired_read_only_trials: number;
  ai_tokens_this_month: number;
  /** Twelve buckets, oldest first, empty months included. */
  signups_by_month: AdminMonthlySignups[];
  /** Twelve buckets, oldest first, empty months included. */
  ai_by_month: AdminMonthlyAiUsage[];
  trial_conversion: AdminTrialConversion;
  /** Snapshot proxy (ADR-119): one row per profile, not an event log. */
  churn_30d: { count: number };
  mrr_estimate: AdminMrrEstimate;
  recent_actions: AdminActionRow[];
}

export interface AdminUserRow {
  user_id: string;
  full_name: string;
  email: string | null;
  preferred_language: string;
  signed_up_at: string;
  trial_ends_at: string | null;
  plan_key: string;
  subscription_status: string | null;
  last_sign_in_at: string | null;
  ai_tokens_this_month: number;
  /** ADR-114 predicate, computed by the database: writes blocked until a subscription. */
  read_only: boolean;
}

/** Filters the database accepts; any other value means `all` (writes enabled by ADR-114). */
export const ADMIN_USER_FILTERS = [
  "all",
  "in_trial",
  "trial_expired",
  "read_only",
  "subscribers",
  "past_due",
  "no_garage",
] as const;

export type AdminUserFilter = (typeof ADMIN_USER_FILTERS)[number];

/** Sort keys the database accepts; any other value means `signed_up_desc`. */
export const ADMIN_USER_SORTS = [
  "signed_up_desc",
  "last_sign_in_desc",
  "ai_tokens_desc",
  "trial_end_asc",
] as const;

export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

export interface AdminUsersPage {
  total: number;
  rows: AdminUserRow[];
}

export interface AdminUserDetail {
  profile: {
    user_id: string;
    full_name: string;
    email: string | null;
    preferred_language: string;
    currency: string;
    plan_key: string;
    signed_up_at: string;
    trial_started_at: string | null;
    trial_ends_at: string | null;
    last_sign_in_at: string | null;
    billing_status: string | null;
    billing_current_period_end: string | null;
    read_only: boolean;
  };
  counts: { garages: number; vehicles: number };
  ai_usage: {
    tokens_this_month: number;
    credits_this_month: number;
    requests_this_month: number;
  };
  actions: AdminActionRow[];
}

export interface AdminActionsList {
  rows: AdminActionRow[];
}

export interface AdminAdminsList {
  rows: AdminAdminRow[];
  total: number;
  /** `true` when more rows exist than the database returns (cap 100). */
  truncated: boolean;
}

/** One `platform_admins` row (ADR-115): managed only from the Supabase table editor. */
export interface AdminAdminRow {
  user_id: string;
  email: string;
  note: string | null;
  added_by: string | null;
  created_at: string;
  revoked_at: string | null;
}

/**
 * One finding of the read-only health page (ADR-115/117 brief admin-health-checks). The keys
 * present depend on the check: every finding carries `user_id` and `email`.
 */
export interface AdminHealthFinding {
  user_id: string;
  email: string;
  plan_key?: string;
  status?: string | null;
  current_period_end?: string | null;
  updated_at?: string;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
}

export interface AdminHealthList {
  rows: AdminHealthFinding[];
  /** `true` when the list may be incomplete: the database caps it at 50 rows. */
  truncated: boolean;
}

export interface AdminHealthChecks {
  /** trial_ends_at - trial_started_at is not ~30 days (the zero-length-trial bug shape). */
  trial_window_anomaly: AdminHealthList;
  /** Live subscription whose period ended more than 3 days ago: the webhook missed it. */
  period_expired: AdminHealthList;
  /** past_due untouched for a week. */
  past_due_over_7d: AdminHealthList;
  /** No trial window and no live subscription: read-only for an invisible reason. */
  trial_missing: AdminHealthList;
  /** Subscription without the store product. */
  missing_product_id: AdminHealthList;
  /** Denied console requests in the last 24 hours: count only. */
  auth_denied_24h: { count: number };
}
