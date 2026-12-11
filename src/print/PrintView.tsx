import { MapLayers } from '../canvas/MapLayers';
import { docBounds } from '../model/geometry';
import { roomNumber } from '../model/links';
import type { MapDoc } from '../model/types';
import { LinkList } from '../ui/Inspector';
import { Markdown } from '../ui/Markdown';

const PAGE = {
  A4: { size: 'A4', height: 297 },
  Letter: { size: 'letter', height: 279.4 },
} as const;
const MARGIN_MM = 14;

/** Print-only document: the map on page one, then the room key. */
export function PrintView({ doc }: { doc: MapDoc }) {
  const page = PAGE[doc.settings.pageSize];
  const b = docBounds(doc) ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const pad = 12;
  const viewBox = `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`;
  // A hair under the printable height so the map page never spills onto a blank page.
  const contentHeight = page.height - MARGIN_MM * 2 - 4;

  return (
    <div className="print-root">
      <style>{`@page { size: ${page.size}; margin: ${MARGIN_MM}mm; }`}</style>

      <section className="print-map-page" style={{ height: `${contentHeight}mm` }}>
        <header className="print-header">
          <h1>{doc.title}</h1>
          {doc.intro.trim() && <Markdown source={doc.intro} className="intro" />}
        </header>
        <div className="print-map">
          <svg viewBox={viewBox} preserveAspectRatio="xMidYMin meet">
            <MapLayers doc={doc} />
          </svg>
        </div>
      </section>

      {doc.rooms.length > 0 && (
        <section className="print-key">
          {doc.rooms.map((room) => (
            <article key={room.id} className="key-entry">
              <h2>
                <span className="key-num">{roomNumber(doc, room.id)}</span>
                {room.name.trim() && <>: {room.name.trim()}</>}
              </h2>
              {room.description.trim() && <Markdown source={room.description} />}
              <LinkList doc={doc} room={room} hideEmpty />
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
