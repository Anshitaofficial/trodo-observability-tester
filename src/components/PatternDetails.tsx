import type { PatternScenario } from '../types'

export function PatternDetails({ pattern }: { pattern: PatternScenario }) {
  return (
    <div className="panel">
      <div className="panel-head">Pattern description &amp; scenario</div>
      <div className="panel-body">
        <h2 className="detail-name">{pattern.name}</h2>
        <span className="detail-cat">{pattern.category}</span>

        <div className="field">
          <div className="field-label">Pattern description</div>
          <div className="field-value dim">{pattern.description}</div>
        </div>

        <div className="field">
          <div className="field-label">Scenario</div>
          <div className="field-value">{pattern.scenario}</div>
        </div>

        <div className="field">
          <div className="field-label">Expected behaviour</div>
          <div className="field-value dim">{pattern.expectedBehavior}</div>
        </div>

        <div className="expected-box">
          <div className="field-label">✷ Expected signal</div>
          <div className="field-value">{pattern.expectedSignal}</div>
        </div>

        <div className="expected-box">
          <div className="field-label">◆ Expected signal occurrence</div>
          <div className="field-value">{pattern.expectedSignalOccurrence}</div>
        </div>

        <div className="field">
          <div className="field-label">Where to verify in Trodo</div>
          <div className="field-value dim">{pattern.verifyIn}</div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <div className="field-label">Dashboard fields that should match</div>
          <div className="badge-list">
            {pattern.dashboardFields.map((f) => (
              <span className="badge" key={f}>
                {f}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
