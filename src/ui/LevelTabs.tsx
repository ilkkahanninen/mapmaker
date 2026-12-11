import { firstNumber, levelLabel } from '../model/links';
import { addLevel } from '../store/actions';
import { currentLevel, useStore } from '../store/store';

/** Sheet-style tabs under the map for switching levels (PageUp / PageDown also work). */
export function LevelTabs() {
  const doc = useStore((s) => s.doc);
  const current = useStore(currentLevel);
  const setLevel = useStore((s) => s.setLevel);

  return (
    <nav className="level-tabs" aria-label="Levels">
      {doc.levels.map((level, i) => {
        const first = firstNumber(doc, level.id);
        const n = level.rooms.length;
        const range = n === 0 ? '' : n === 1 ? `${first}` : `${first}–${first + n - 1}`;
        const named = level.name.trim();
        return (
          <button
            key={level.id}
            className={`level-tab ${level.id === current.id ? 'active' : ''}`}
            aria-current={level.id === current.id ? 'page' : undefined}
            title={`${levelLabel(doc, level)}${range ? ` · rooms ${range}` : ''}`}
            onClick={() => setLevel(level.id)}
          >
            <span className="level-num">L{i + 1}</span>
            {named && <span className="level-name">{named}</span>}
            {range && <span className="level-range">{range}</span>}
          </button>
        );
      })}
      <button className="level-tab add" title="Add a level" aria-label="Add a level" onClick={addLevel}>
        +
      </button>
    </nav>
  );
}
