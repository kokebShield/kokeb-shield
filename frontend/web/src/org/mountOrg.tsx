import { PortalApp } from '@safe-path/portal';
import { StrictMode } from 'react';
import { getAppRoot } from '../boot.js';

export function mountOrganizationPortal(rootEl: HTMLElement, onBackToCalendar: () => void): void {
  getAppRoot(rootEl).render(
    <StrictMode>
      <PortalApp embedded onBackToCalendar={onBackToCalendar} />
    </StrictMode>,
  );
}
