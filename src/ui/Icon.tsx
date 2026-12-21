import sprite from '@ds/dist/icons.svg?no-inline';

/** Where an icon of the design system's sprite is, by its name there. */
export const iconHref = (name: string) => `${sprite}#${name}`;

/** An icon from the design system's sprite. Decoration: the control around it is named. */
export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" aria-hidden="true">
      <use href={iconHref(name)} />
    </svg>
  );
}
