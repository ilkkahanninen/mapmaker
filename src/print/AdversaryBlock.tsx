import type { Adversary } from '../model/types';
import { Markdown } from '../ui/Markdown';

/**
 * An adversary's stat block as printed after its room in the key:
 * name, then stats, description and abilities separated by thin rules.
 */
export function AdversaryBlock({ adversary }: { adversary: Adversary }) {
  const { name, stats, description, abilities } = adversary;
  return (
    <section className="adversary">
      <h3 className="adversary-name">{name.trim() || 'Adversary'}</h3>
      {stats.trim() && <p className="adversary-stats">{stats.trim()}</p>}
      {description.trim() && <Markdown source={description} className="adversary-description" />}
      {abilities.trim() && <Markdown source={abilities} className="adversary-abilities" />}
    </section>
  );
}
