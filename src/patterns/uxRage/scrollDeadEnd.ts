import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/scroll_dead_end.js
// SQL: event_ux_signals WHERE signal_type='exit_intent'
//   AND scroll_depth_at_exit >= 100 (SCROLL_DEPTH_AT_EXIT_MIN)
//   AND time_on_page_ms > 30000 (TIME_ON_PAGE_MIN_MS)
// Same event_name ('exit_intent') as exit_intent_burst — the opposite
// condition: read all the way to the bottom, stayed a while, still left
// without converting.
// MIN_OCCURRENCES=5, MIN_USERS=1, lookback=24h.
// Signature: scroll_dead_end|<url_pattern>
export const scrollDeadEnd: PatternScenario = {
  id: 'scroll-dead-end',
  name: 'Scroll dead end',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'Read all the way to the bottom of the page, stayed a while, then still left.',
  scenario:
    'A user reads the entire pricing FAQ page (scrolls to 100%), stays 50 seconds, but still leaves without clicking anything — the content didn\'t convert.',
  expectedBehavior:
    "Trodo's scroll_dead_end detector requires scroll_depth_at_exit >= 100 AND time_on_page_ms > 30000 — this event has scroll_depth=100 and time_on_page_ms=50000, both qualifying.",
  expectedSignal: 'UX Rage › Scroll dead end signal on /pricing/faq.',
  expectedSignalOccurrence: 'One occurrence: scrolled to 100%, stayed 50s, then exited.',
  verifyIn:
    'Product Analytics → UX Signals (or Issues → UX Rage → scroll_dead_end). Needs 5+ occurrences (any single user) within 24h to open as an Issue.',
  dashboardFields: [
    'category = ux_rage, pattern = scroll_dead_end',
    'signal_type = exit_intent, scroll_depth = 100 (>= 100)',
    'time_on_page_ms = 50000 (> 30000)',
    'url = /pricing/faq',
  ],
  buildEvents: () => [
    {
      eventName: 'exit_intent',
      eventCategory: 'navigation',
      autoEventData: {
        scroll_depth: 100,
        time_on_page_ms: 50_000,
        scroll_y: 3200,
        document_height: 3200,
      },
      pageData: {
        currentUrl: 'https://app.example.com/pricing/faq',
        pageTitle: 'Pricing FAQ — Example App',
        uri: '/pricing/faq',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
