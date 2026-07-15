import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/slow_lcp.js
// SQL: event_page_performance WHERE lcp_ms IS NOT NULL AND lcp_ms > 4000
//   (LCP_SLOW_MS). severity_bucket = 'terrible' if lcp_ms >= 8000
//   (LCP_TERRIBLE_MS) else 'poor'.
// Note: event_page_performance has no width column, so viewport_class always
// resolves to 'unknown' for this pattern specifically (explicit code comment).
// MIN_OCCURRENCES=5, MIN_USERS=1, lookback=24h.
// Signature: slow_lcp|<url_pattern>|<severity>  (this IS one of the few
// ux_rage patterns whose signature DOES carry a classifier).
export const slowLcp: PatternScenario = {
  id: 'slow-lcp',
  name: 'Slow LCP',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'Largest Contentful Paint is over the "poor" Core Web Vitals threshold.',
  scenario:
    'The product dashboard\'s largest contentful paint takes 8.5 seconds to render — well into "terrible" territory (>=8000ms), not just "poor" (>4000ms).',
  expectedBehavior:
    "Trodo's slow_lcp detector requires lcp_ms > 4000 — this event's lcp=8500 both qualifies and lands in the 'terrible' severity bucket (>= 8000).",
  expectedSignal: 'UX Rage › Slow LCP signal on /dashboard, severity=terrible.',
  expectedSignalOccurrence: 'One occurrence: LCP = 8500ms (terrible, >= 8000ms).',
  verifyIn:
    'Product Analytics → Web Vitals (or Issues → UX Rage → slow_lcp). Needs 5+ occurrences (any single user) within 24h to open as an Issue.',
  dashboardFields: [
    'category = ux_rage, pattern = slow_lcp',
    'signature = slow_lcp|/dashboard|terrible',
    'lcp_ms = 8500 (> 4000, terrible >= 8000)',
    'url = /dashboard, viewport_class = unknown (no width column on this table)',
  ],
  buildEvents: () => [
    {
      eventName: 'page_performance',
      eventCategory: 'performance',
      autoEventData: {
        lcp: 8500,
        cls: 0.12,
        fcp: 2100,
        ttfb: 900,
        inp: 340,
        slowest_resources: [
          { url: 'https://app.example.com/assets/dashboard-hero.png', duration_ms: 6200 },
        ],
      },
      pageData: {
        currentUrl: 'https://app.example.com/dashboard',
        pageTitle: 'Dashboard — Example App',
        uri: '/dashboard',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
