import type { PatternCategory, PatternScenario } from '../types'
import { CATEGORIES, patternsByCategory } from '../patterns'

const DOT_CLASS: Record<PatternCategory, string> = {
  'Tool Failure': 'tf',
  'Tool Misuse': 'tm',
  'Response Quality': 'rq',
  'UX Rage': 'ux',
  'Generation Quality': 'gq',
  'Custom Fixtures': 'cf',
}

interface Props {
  patterns: PatternScenario[]
  selectedId: string
  onSelect: (id: string) => void
  disabled?: boolean
}

export function PatternSelector({ patterns, selectedId, onSelect, disabled }: Props) {
  // Global numbering follows registry order.
  const numberOf = (id: string) => patterns.findIndex((p) => p.id === id) + 1

  return (
    <div className="panel">
      <div className="panel-head">
        <span>Pattern selector</span>
        <span className="mono">{patterns.length} detectors</span>
      </div>
      <div className="selector-scroll">
        {CATEGORIES.map((cat) => {
          const group = patternsByCategory(cat)
          return (
            <div className="cat-group" key={cat}>
              <div className="cat-label">
                <span>{cat}</span>
                <span>{group.length}</span>
              </div>
              {group.map((p) => (
                <button
                  key={p.id}
                  className={`pattern-item ${p.id === selectedId ? 'active' : ''}`}
                  onClick={() => onSelect(p.id)}
                  disabled={disabled}
                >
                  <span className="num">{String(numberOf(p.id)).padStart(2, '0')}</span>
                  <span className={`dot ${DOT_CLASS[cat]}`} />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
