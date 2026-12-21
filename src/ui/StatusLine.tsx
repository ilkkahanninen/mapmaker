import { memo } from 'react';
import { iconHref } from './Icon';

/**
 * The design system's status line: the page's one live region, empty from load. status.js writes the
 * messages into it, so React draws it once and never again.
 */
export const StatusLine = memo(function StatusLine() {
  return (
    <div>
      <div data-ds-status>
        <svg className="icon" data-tone="info" aria-hidden="true">
          <use href={iconHref('info-circle')} />
        </svg>
        <svg className="icon" data-tone="success" aria-hidden="true">
          <use href={iconHref('circle-check')} />
        </svg>
        <svg className="icon" data-tone="warning" aria-hidden="true">
          <use href={iconHref('alert-triangle')} />
        </svg>
        <svg className="icon" data-tone="danger" aria-hidden="true">
          <use href={iconHref('alert-circle')} />
        </svg>
        <p role="status"></p>
        <p role="alert"></p>
      </div>
    </div>
  );
});
