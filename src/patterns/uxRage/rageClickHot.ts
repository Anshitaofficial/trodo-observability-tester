import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/rage_click_hot.js
// SQL: event_ux_signals WHERE signal_type='rage_click' — NO extra filter;
// every rage_click row becomes one occurrence. The "burst" (>=3 clicks on the
// same element within 1s, 800ms debounce) is decided CLIENT-SIDE by the real
// SDK before it ever sends the event — by the time a `rage_click` event
// exists, it already represents a qualifying burst. This tester sends one
// pre-aggregated rage_click event with a realistic click_count/time_span,
// matching what the real SDK would have sent.
// MIN_OCCURRENCES=5, MIN_USERS=3, lookback=15min (tighter window/higher user
// bar than most ux_rage patterns — needs a bigger, more diverse burst).
// Signature: rage_click_hot|<url_pattern>|<viewport_class>
export const rageClickHot: PatternScenario = {
  id: 'rage-click-hot',
  name: 'Rage click hot',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'Click bursts on the same area — the user is frustrated something is unresponsive.',
  scenario:
    'A user rapidly clicks the "Upgrade Plan" button on the pricing page 5 times within about 900ms because nothing visibly happens.',
  expectedBehavior:
    "Trodo's rage_click_hot detector accepts every event_ux_signals row of signal_type='rage_click' unconditionally — this event alone qualifies as one occurrence.",
  expectedSignal: 'UX Rage › Rage click hot signal on /pricing (desktop viewport).',
  expectedSignalOccurrence: 'One occurrence: 5 rapid clicks on the same element within ~900ms.',
  verifyIn:
    'Product Analytics → UX Signals (or Issues → UX Rage → rage_click_hot). Needs 5+ occurrences across 3+ distinct users within a 15-minute window to open as an Issue — the tightest bar of the ux_rage family.',
  dashboardFields: [
    'category = ux_rage, pattern = rage_click_hot',
    'signal_type = rage_click',
    'click_count = 5, time_span ≈ 900ms',
    'url = /pricing, viewport_class = desktop',
  ],
  buildEvents: () => [
    {
      eventName: 'rage_click',
      eventCategory: 'engagement',
      autoEventData: {
        click_count: 5,
        time_span: 900,
        page_x: 742,
        page_y: 418,
        document_height: 2400,
        document_width: 1440,
      },
      pageData: {
        currentUrl: 'https://app.example.com/pricing',
        pageTitle: 'Pricing — Example App',
        uri: '/pricing',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
