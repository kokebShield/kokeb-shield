// OWNER: Elsa & Sosi | TASK: B2
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

let sharedRoot: Root | null = null;
let ephemeralSessionCode: string | null = null;

export function setActiveSessionCode(code: string | null): void {
  ephemeralSessionCode = code;
}

export function getActiveSessionCode(): string | null {
  return ephemeralSessionCode;
}

export function clearActiveSessionCode(): void {
  ephemeralSessionCode = null;
}

export function getAppRoot(rootEl: HTMLElement): Root {
  if (!sharedRoot) sharedRoot = createRoot(rootEl);
  return sharedRoot;
}

export async function loadSecondaryModule(sessionCode?: string): Promise<void> {
  if (sessionCode) {
    setActiveSessionCode(sessionCode);
  }
  const { default: App } = await import('./app/index.js');
  const rootEl = document.getElementById('root');
  if (rootEl) getAppRoot(rootEl).render(createElement(App));
}

export async function loadOrganizationModule(onBackToCalendar: () => void): Promise<void> {
  const { mountOrganizationPortal } = await import('./org/mountOrg.js');
  const rootEl = document.getElementById('root');
  if (rootEl) mountOrganizationPortal(rootEl, onBackToCalendar);
}
