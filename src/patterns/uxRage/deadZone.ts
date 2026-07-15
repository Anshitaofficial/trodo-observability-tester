import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/dead_zone.js
// SQL: event_ux_signals WHERE signal_type='dead_click' — no extra filter,
// every row qualifies. "Dead" (click on a non-interactive element; URL/DOM
// unchanged for 800ms) is decided client-side by the real SDK before send.
// MIN_OCCURRENCES=5, MIN_USERS=1, lookback=24h.
// Signature: dead_zone|<url_pattern>|<viewport_class>
export const deadZone: PatternScenario = {
  id: 'dead-zone',
  name: 'Dead zone',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'A click on an element that has no interactive handler — nothing happens.',
  scenario:
    'A user clicks what looks like a "Download Invoice" link on the billing page, but it is plain text with no click handler — nothing happens, no navigation, no DOM change.',
  expectedBehavior:
    "Trodo's dead_zone detector accepts every event_ux_signals row of signal_type='dead_click' unconditionally — this event alone qualifies as one occurrence.",
  expectedSignal: 'UX Rage › Dead zone signal on /billing (desktop viewport).',
  expectedSignalOccurrence: 'One occurrence: click on a non-interactive element with no effect.',
  verifyIn:
    'Product Analytics → UX Signals (or Issues → UX Rage → dead_zone). Needs 5+ occurrences (any single user) within 24h to open as an Issue.',
  dashboardFields: [
    'category = ux_rage, pattern = dead_zone',
    'signal_type = dead_click',
    'url = /billing, viewport_class = desktop',
  ],
  buildEvents: () => [
    {
      eventName: 'dead_click',
      eventCategory: 'engagement',
      autoEventData: {
        click_count: 1,
        time_span: 0,
        page_x: 210,
        page_y: 560,
        document_height: 1800,
        document_width: 1440,
      },
      pageData: {
        currentUrl: 'https://app.example.com/billing',
        pageTitle: 'Billing — Example App',
        uri: '/billing',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
