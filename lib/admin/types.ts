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

export interface AdminDashboardMetrics {
  total_users: number;
  new_users_30d: number;
  users_in_trial: number;
  active_subscribers: number;
  expired_read_only_trials: number;
  ai_tokens_this_month: number;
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
}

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
