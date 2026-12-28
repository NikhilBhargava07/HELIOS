/**
 * Shapes returned by GET /api/learning.
 *
 * These mirror backend/api/routes/learning.py: `_public_outcome` for the outcome
 * rows, `build_user_profile` for the profile, and `get_outcome_patterns` for the
 * lessons. Anything the backend can leave unset is modelled as `| null` rather
 * than optional, because the API sends the key with a null value instead of
 * omitting it, and pretending otherwise hides the empty-state cases.
 */

export interface Counted {
  value: string;
  count: number;
}

export interface Evidence {
  total_decisions: number;
  placed_orders: number;
  discarded_candidates: number;
  completed_trade_outcomes: number;
  independent_trade_count: number;
  explicit_trade_feedback: number;
}

export interface OutcomePreferences {
  assignment_rate: number | null;
  average_premium_retained_percent: number | null;
  total_option_realized_pnl: number | null;
  total_share_realized_pnl: number | null;
  assignment_tolerance: string;
  would_repeat_rate: number | null;
  satisfaction_counts: Record<string, number>;
  most_common_feedback_reasons: Counted[];
}

export interface LearnedProfile {
  profile: {
    profile_type: string;
    evidence: Evidence;
    observed_preferences: {
      most_selected_tickers: Counted[];
      inferred_risk_preference: {
        label: string;
        evidence_count: number;
        confidence: string;
      };
    };
    outcome_preferences: OutcomePreferences;
    interpretation_limits: string;
  };
  evidence_count: number;
  independent_trade_count: number;
  confidence: string;
}

export interface RecentLesson {
  ticker_symbol: string;
  contract_symbol: string;
  financial_status: string;
  assignment_status: string;
  lesson_type: string;
  summary: string;
  observed_at: string;
}

export interface OutcomePatterns {
  patterns: unknown[];
  driver_patterns: unknown[];
  recent_lessons: RecentLesson[];
}

export interface CompletedOutcome {
  completed_at: string | null;
  opening_order_id: string | null;
  contract_symbol: string | null;
  ticker_symbol: string | null;
  resolution_type: string | null;
  assigned: boolean | null;
  quantity: number | null;
  strike: number | null;
  expiration: string | null;
  opening_credit: number | null;
  closing_debit: number | null;
  option_realized_pnl: number | null;
  premium_retained_percent: number | null;
}

export interface LearningSummary {
  user_profile: LearnedProfile;
  outcome_patterns: OutcomePatterns;
  completed_outcomes: CompletedOutcome[];
  trade_feedback: unknown[];
  refresh_mode: string;
  scheduled_refresh_enabled: boolean;
}
