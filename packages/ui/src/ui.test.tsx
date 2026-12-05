import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeProvider.js';
import { Button } from './components/Button.js';
import { Card } from './components/Card.js';
import { SagePanel } from './components/SagePanel.js';
import { StepFlow } from './components/StepFlow.js';
import { StickyHelplineBar } from './components/StickyHelplineBar.js';
import { SyntheticBadge } from './components/SyntheticBadge.js';
import { TrafficLightChip } from './components/TrafficLightChip.js';

describe('@safe-path/ui', () => {
  it('renders a 48px-class button', () => {
    render(<Button>Continue</Button>);
    expect(screen.getByRole('button', { name: 'Continue' }).className).toContain('min-h-tap');
  });

  it('keeps theme and large text in memory and off localStorage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    function Toggle() {
      const { setLargeText } = useTheme();
      return <button onClick={() => setLargeText(true)}>Larger</button>;
    }
    const { container } = render(
      <ThemeProvider>
        <Toggle />
      </ThemeProvider>,
    );
    expect((container.firstElementChild as HTMLElement).getAttribute('data-theme')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Larger' }));
    expect(document.documentElement.getAttribute('data-large-text')).toBe('true');
    expect((container.firstElementChild as HTMLElement).getAttribute('data-large-text')).toBe(
      'true',
    );
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('honours a controlled light theme', () => {
    render(
      <ThemeProvider theme="light">
        <span>Desk</span>
      </ThemeProvider>,
    );
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('renders an eyebrow, title, and danger top border', () => {
    const { container } = render(
      <Card variant="danger" eyebrow="If you are in danger" title="Helplines">
        <p>991</p>
      </Card>,
    );
    expect(screen.getByText('If you are in danger')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Helplines' })).toBeTruthy();
    expect((container.querySelector('section') as HTMLElement).style.borderTopColor).toBe(
      'var(--danger)',
    );
    expect((container.querySelector('section') as HTMLElement).style.borderTopWidth).toBe('3px');
  });

  it('names the three privacy states', () => {
    render(
      <div>
        <TrafficLightChip state="local" />
        <TrafficLightChip state="consent" />
        <TrafficLightChip state="public" />
      </div>,
    );
    expect(screen.getByText('Never leaves this phone')).toBeTruthy();
    expect(screen.getByText('Shared only with your consent')).toBeTruthy();
    expect(screen.getByText('Public information')).toBeTruthy();
  });

  it('renders the sage callout, steps, helpline note, and synthetic pill', () => {
    render(
      <div>
        <SagePanel>Not monitored.</SagePanel>
        <StepFlow steps={['Now', 'Questions', 'Plan']} currentIndex={1} />
        <StickyHelplineBar />
        <SyntheticBadge />
      </div>,
    );
    expect(screen.getByText('Not monitored.')).toBeTruthy();
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Questions');
    expect(screen.getByRole('link', { name: '991 Police' }).className).toContain('min-h-tap');
    expect(screen.getByText("Note: Calls appear in your phone's call history.")).toBeTruthy();
    expect(screen.getByText('SYNTHETIC DEMO')).toBeTruthy();
  });
});
