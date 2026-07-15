import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/exit_intent_burst.js
// SQL: event_ux_signals WHERE signal_type='exit_intent'
//   AND time_on_page_ms < 15000 (FAST_EXIT_MAX_MS)
//   AND (scroll_depth_at_exit IS NULL OR scroll_depth_at_exit < 25) (SHALLOW_SCROLL_MAX)
// Same event_name ('exit_intent') as scroll_dead_end below — the two
// detectors are distinguished purely by the VALUES of scroll_depth/
// time_on_page_ms, not by a different signal_type.
// MIN_OCCURRENCES=10, MIN_USERS=1, lookback=24h.
// Signature: exit_intent_burst|<url_pattern>  (no viewport classifier).
export const exitIntentBurst: PatternScenario = {
  id: 'exit-intent-burst',
  name: 'Exit intent burst',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'A fast bounce — low time on page, low scroll depth, then exit.',
  scenario:
    'A user lands on the landing page, barely scrolls (8% depth), and leaves after only 6 seconds.',
  expectedBehavior:
    "Trodo's exit_intent_burst detector requires time_on_page_ms < 15000 AND scroll_depth < 25 — this event has time_on_page_ms=6000 and scroll_depth=8, both comfortably qualifying.",
  expectedSignal: 'UX Rage › Exit intent burst signal on /landing.',
  expectedSignalOccurrence: 'One occurrence: 6s on page, 8% scroll depth, then exit.',
  verifyIn:
    'Product Analytics → UX Signals (or Issues → UX Rage → exit_intent_burst). Needs 10+ occurrences (any single user) within 24h to open as an Issue.',
  dashboardFields: [
    'category = ux_rage, pattern = exit_intent_burst',
    'signal_type = exit_intent, time_on_page_ms = 6000 (< 15000)',
    'scroll_depth = 8 (< 25)',
    'url = /landing',
  ],
  buildEvents: () => [
    {
      eventName: 'exit_intent',
      eventCategory: 'navigation',
      autoEventData: {
        scroll_depth: 8,
        time_on_page_ms: 6_000,
        scroll_y: 120,
        document_height: 3200,
      },
      pageData: {
        currentUrl: 'https://app.example.com/landing',
        pageTitle: 'Welcome — Example App',
        uri: '/landing',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
