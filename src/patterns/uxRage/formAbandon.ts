import type { PatternScenario } from '../../types'

// Live detector: backend/services/issues/patterns/ux_rage/form_abandon.js
// SQL: event_ux_signals u JOIN events e ... WHERE u.signal_type='form_abandoned'
//   AND u.fields_filled_count > 0
// A form_abandoned row with 0 touched fields does NOT qualify (that's really
// an exit_intent) — fields_filled_count must be > 0.
// MIN_OCCURRENCES=5, MIN_USERS=1, lookback=24h.
// Signature: form_abandon|<url_pattern>|<form>
export const formAbandon: PatternScenario = {
  id: 'form-abandon',
  name: 'Form abandon',
  kind: 'ux-event',
  category: 'UX Rage',
  description: 'Started filling a form (>=1 field) and left without submitting.',
  scenario:
    'A user starts the checkout shipping form, fills in 2 of 5 fields (name and address), then navigates away without completing it.',
  expectedBehavior:
    "Trodo's form_abandon detector requires fields_filled_count > 0 in addition to signal_type='form_abandoned' — this event has fields_filled_count=2, so it qualifies.",
  expectedSignal: 'UX Rage › Form abandon signal on /checkout, form=shipping-form.',
  expectedSignalOccurrence: 'One occurrence: 2 of 5 fields filled, then abandoned after 45s.',
  verifyIn:
    'Product Analytics → UX Signals (or Issues → UX Rage → form_abandon). Needs 5+ occurrences (any single user) within 24h to open as an Issue.',
  dashboardFields: [
    'category = ux_rage, pattern = form_abandon',
    'signal_type = form_abandoned, fields_filled_count = 2 (> 0)',
    'form_id = shipping-form, total_fields_count = 5',
    'url = /checkout',
  ],
  buildEvents: () => [
    {
      eventName: 'form_abandoned',
      eventCategory: 'form',
      autoEventData: {
        form_id: 'shipping-form',
        last_active_field_id: 'address-line-1',
        last_active_field_type: 'text',
        filled_fields: ['full-name', 'address-line-1'],
        fields_filled_count: 2,
        total_fields_count: 5,
        time_on_form_ms: 45_000,
      },
      pageData: {
        currentUrl: 'https://app.example.com/checkout',
        pageTitle: 'Checkout — Example App',
        uri: '/checkout',
        screenHeight: 900,
        screenWidth: 1440,
        viewportHeight: 900,
        viewportWidth: 1440,
        dpi: 2,
      },
    },
  ],
}
