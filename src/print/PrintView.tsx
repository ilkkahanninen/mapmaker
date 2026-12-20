import { MapLayers } from '../canvas/MapLayers';
import { levelBounds } from '../model/geometry';
import { firstNumber, roomNumber } from '../model/links';
import type { Level, MapDoc } from '../model/types';
import { LinkList } from '../ui/Inspector';
import { Markdown } from '../ui/Markdown';
import { AdversaryBlock } from './AdversaryBlock';
import { EventTableBlock } from './EventTableBlock';

const PAGE = {
  A4: { size: 'A4', height: 297 },
  Letter: { size: 'letter', height: 279.4 },
} as const;
const MARGIN_MM = 14;

function LevelPages({ doc, level, index }: { doc: MapDoc; level: Level; index: number }) {
  const page = PAGE[doc.settings.pageSize];
  const b = levelBounds(level) ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const pad = 12;
  const viewBox = `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`;
  // A hair under the printable height so the map page never spills onto a blank page.
  const contentHeight = page.height - MARGIN_MM * 2 - 4;
  const multi = doc.levels.length > 1;
  const levelName = `Level ${index + 1}`;

  return (
    <div className="print-level">
      <section className="print-map-page" style={{ height: `${contentHeight}mm` }}>
        <header className="print-header">
          {multi && (
            <div className="kicker">
              {doc.title}, {levelName}
            </div>
          )}
          <h1>{multi ? level.name.trim() || levelName : doc.title}</h1>
          {level.intro.trim() && <Markdown source={level.intro} className="intro" />}
        </header>
        <div className="print-map">
          <svg viewBox={viewBox} preserveAspectRatio="xMidYMin meet">
            <MapLayers level={level} settings={doc.settings} firstNumber={firstNumber(doc, level.id)} />
          </svg>
        </div>
      </section>

      {level.eventTables.length > 0 && (
        <section className="print-events">
          {level.eventTables.map((t) => (
            <EventTableBlock key={t.id} table={t} />
          ))}
        </section>
      )}

      {level.rooms.length > 0 && (
        <section className="print-key">
          {level.rooms.map((room) => (
            <article key={room.id} className="key-entry">
              <h2>
                <span className="key-num">{roomNumber(doc, room.id)}</span>
                {room.name.trim() && <>: {room.name.trim()}</>}
              </h2>
              {room.description.trim() && <Markdown source={room.description} doc={doc} />}
              <LinkList doc={doc} room={room} hideEmpty />
              {room.adversaries.map((adv) => (
                <AdversaryBlock key={adv.id} adversary={adv} />
              ))}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

/** Print-only document: for each level, its map page followed by its room key. */
export function PrintView({ doc }: { doc: MapDoc }) {
  const page = PAGE[doc.settings.pageSize];
  return (
    <div className="print-root" data-ds-off>
      <style>{`@page { size: ${page.size}; margin: ${MARGIN_MM}mm; }`}</style>
      {doc.levels.map((level, i) => (
        <LevelPages key={level.id} doc={doc} level={level} index={i} />
      ))}
    </div>
  );
}
