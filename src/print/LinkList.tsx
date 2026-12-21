import { displayArrow, levelLabel, roomLinks, roomTitle } from '../model/links';
import type { MapDoc, Room } from '../model/types';

/** A room's links in the printed key: corridors on its level (8-way arrows) and links to other levels (⇊ / ⇈). */
export function LinkList({ doc, room }: { doc: MapDoc; room: Room }) {
  const links = roomLinks(doc, room.id);
  if (!links.length) return null;
  return (
    <ul className="links">
      {links.map((l) => {
        const levelName = l.kind === 'level' ? levelLabel(doc, l.level) : '';
        const via = [levelName, l.label, ...l.features].filter(Boolean).join(', ');
        return (
          <li key={l.id} className={l.kind}>
            <span className="arrow" title={l.kind === 'level' ? 'To another level' : undefined}>
              {displayArrow(l.arrow)}
            </span>{' '}
            <span className="ref">{roomTitle(doc, l.room)}</span>
            {via && <span className="via"> ({via})</span>}
          </li>
        );
      })}
    </ul>
  );
}
