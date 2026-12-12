import type { EventTable } from '../model/types';
import { Markdown } from '../ui/Markdown';

/** A level's random event table as printed at the start of its key. */
export function EventTableBlock({ table }: { table: EventTable }) {
  return (
    <section className="event-table">
      <h3 className="event-title">
        <span>{table.title.trim() || 'Random events'}</span>
        <span className="event-die">d{table.die}</span>
      </h3>
      {table.trigger.trim() && <p className="event-trigger">{table.trigger.trim()}</p>}
      <table>
        <tbody>
          {table.entries.map((entry, i) => (
            <tr key={i}>
              <th scope="row">{i + 1}</th>
              <td>{entry.trim() && <Markdown source={entry} inline />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
