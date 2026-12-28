/**
 * What HELIOS has learned from this account's own completed trades.
 *
 * Everything here is descriptive: it reports what happened, and deliberately
 * avoids phrasing that would read as advice. Low evidence is shown rather than
 * hidden, because a confident-looking dashboard built on eleven trades would be
 * more misleading than an honest empty state.
 */

import { useLearning } from "./useLearning";
import { currency, humanize, percent, ratioAsPercent, shortDate } from "./format";
import type { Counted, LearningSummary, RecentLesson } from "./types";

function StatTile(props: { label: string; value: string; hint: string; tone?: "pos" | "neg" }) {
  return (
    <div className="lx-tile">
      <span className="lx-tile-label">{props.label}</span>
      <strong className={`lx-tile-value${props.tone ? ` lx-${props.tone}` : ""}`}>
        {props.value}
      </strong>
      <span className="lx-tile-hint">{props.hint}</span>
    </div>
  );
}

function TickerBar(props: { item: Counted; max: number }) {
  const width = props.max > 0 ? Math.round((props.item.count / props.max) * 100) : 0;
  return (
    <li className="lx-bar-row">
      <span className="lx-bar-name">{props.item.value}</span>
      <span className="lx-bar-track">
        <span className="lx-bar-fill" style={{ width: `${width}%` }} />
      </span>
      <span className="lx-bar-count">{props.item.count}</span>
    </li>
  );
}

function LessonRow(props: { lesson: RecentLesson }) {
  const { lesson } = props;
  const tone =
    lesson.financial_status === "profitable"
      ? "lx-pos"
      : lesson.financial_status.includes("losing")
        ? "lx-neg"
        : "";

  return (
    <li className="lx-lesson">
      <div className="lx-lesson-head">
        <span className="lx-ticker">{lesson.ticker_symbol}</span>
        <span className={`lx-chip ${tone}`}>{humanize(lesson.financial_status)}</span>
        <span className="lx-lesson-date">{shortDate(lesson.observed_at)}</span>
      </div>
      <p className="lx-lesson-text">{lesson.summary}</p>
    </li>
  );
}

function Dashboard(props: { data: LearningSummary; onReload: () => void }) {
  const { user_profile, outcome_patterns, completed_outcomes } = props.data;
  const { evidence, observed_preferences, outcome_preferences, interpretation_limits } =
    user_profile.profile;

  const tickers = observed_preferences.most_selected_tickers;
  const busiest = tickers.reduce((highest, item) => Math.max(highest, item.count), 0);
  const lessons = outcome_patterns.recent_lessons.slice(0, 6);
  const realized = outcome_preferences.total_option_realized_pnl;

  return (
    <div className="lx">
      {/* The panel's <h1> and description live in index.html with every other page
          header, so this row carries only what the data decides. */}
      <header className="lx-head">
        <span className={`lx-confidence lx-conf-${user_profile.confidence}`}>
          {humanize(user_profile.confidence)} confidence
        </span>
        <button className="lx-reload" type="button" onClick={props.onReload}>
          Refresh
        </button>
      </header>

      <div className="lx-tiles">
        <StatTile
          label="Realized option P/L"
          value={currency(realized)}
          hint={`${evidence.completed_trade_outcomes} completed trades`}
          tone={realized === null ? undefined : realized >= 0 ? "pos" : "neg"}
        />
        <StatTile
          label="Average premium retained"
          value={percent(outcome_preferences.average_premium_retained_percent)}
          hint="Share of the credit kept at close"
        />
        <StatTile
          label="Assignment rate"
          value={ratioAsPercent(outcome_preferences.assignment_rate)}
          hint="Puts that ended in assignment"
        />
        <StatTile
          label="Orders placed"
          value={String(evidence.placed_orders)}
          hint={`${evidence.discarded_candidates} candidates discarded`}
        />
      </div>

      <div className="lx-cols">
        <section className="lx-card">
          <h3 className="lx-card-title">Most selected tickers</h3>
          {tickers.length === 0 ? (
            <p className="lx-empty">No placed orders yet.</p>
          ) : (
            <ul className="lx-bars">
              {tickers.map((item) => (
                <TickerBar key={item.value} item={item} max={busiest} />
              ))}
            </ul>
          )}
        </section>

        <section className="lx-card">
          <h3 className="lx-card-title">Evidence behind these numbers</h3>
          <dl className="lx-facts">
            <div><dt>Decisions recorded</dt><dd>{evidence.total_decisions}</dd></div>
            <div><dt>Orders placed</dt><dd>{evidence.placed_orders}</dd></div>
            <div><dt>Candidates discarded</dt><dd>{evidence.discarded_candidates}</dd></div>
            <div><dt>Trades completed</dt><dd>{evidence.completed_trade_outcomes}</dd></div>
            <div><dt>Written feedback</dt><dd>{evidence.explicit_trade_feedback}</dd></div>
          </dl>
          {evidence.explicit_trade_feedback === 0 && (
            <p className="lx-note">
              No written feedback yet, so preference figures stay unknown no matter how many
              trades close.
            </p>
          )}
        </section>
      </div>

      <section className="lx-card">
        <h3 className="lx-card-title">Recent lessons</h3>
        {lessons.length === 0 ? (
          <p className="lx-empty">
            Nothing observed yet. Lessons appear once positions are open and the daily
            observation runs.
          </p>
        ) : (
          <ul className="lx-lessons">
            {lessons.map((lesson) => (
              <LessonRow
                key={`${lesson.contract_symbol}-${lesson.observed_at}`}
                lesson={lesson}
              />
            ))}
          </ul>
        )}
      </section>

      <p className="lx-limits">
        {interpretation_limits} Based on {completed_outcomes.length} closed trade
        {completed_outcomes.length === 1 ? "" : "s"}.
      </p>
    </div>
  );
}

export default function LearningDashboard(props: { active: boolean }) {
  const { state, reload } = useLearning(props.active);

  if (state.status === "idle" || state.status === "loading") {
    return (
      <div className="lx lx-centered">
        <p className="lx-empty">Reading what HELIOS has learned...</p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="lx lx-centered">
        <p className="lx-error">{state.message}</p>
        <button className="lx-reload" type="button" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }

  return <Dashboard data={state.data} onReload={reload} />;
}
