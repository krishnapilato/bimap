import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardRegistry } from './card-registry';
import { FloatingCard } from './floating-card';

@Component({
  imports: [FloatingCard],
  template: `<app-floating-card key="test" heading="Register an asset" menu="/assets"><p>Card body</p></app-floating-card>`,
})
class Host {}

describe('Floating card', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() { /* no layout in jsdom */ } disconnect() { /* nothing observed */ } });
  });
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const card = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-floating-card');
    if (!card) throw new Error('Missing card');
    await vi.waitFor(() => expect(card.style.visibility).toBe(''));
    const button = (label: string) => {
      const found = card.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      if (!found) throw new Error(`Missing button: ${label}`);
      return found;
    };
    return { fixture, card, button };
  }

  it('keeps its content while closed and has no other window control', async () => {
    const { fixture, card, button } = await render();
    const body = card.querySelector('p');
    expect(card.querySelectorAll('button[aria-label^="Close"]')).toHaveLength(1);

    button('Close Register an asset').click();
    await vi.waitFor(() => { fixture.detectChanges(); expect(card.getAttribute('aria-hidden')).toBe('true'); });
    expect(card.querySelector('p')).toBe(body);
    expect(body?.textContent).toBe('Card body');
  });

  it('moves with the arrow keys and stays inside its container', async () => {
    const { fixture, card, button } = await render();
    const handle = button('Move Register an asset card');
    const left = parseInt(card.style.left, 10);
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(parseInt(card.style.left, 10)).toBe(left + 16);

    for (let step = 0; step < 10; step++) handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true }));
    await fixture.whenStable();
    expect(card.style.top).toBe('12px');
  });

  it('starts centered, remembers where it is moved and goes back to the middle on a double click', async () => {
    const { fixture, card, button } = await render();
    const middle = { left: `${Math.round(innerWidth / 2)}px`, top: `${Math.round(Math.max(72, innerHeight / 2))}px` };
    expect({ left: card.style.left, top: card.style.top }).toEqual(middle);

    button('Move Register an asset card').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true }));
    await fixture.whenStable();
    expect(JSON.parse(localStorage.getItem('bimap-card:test') ?? '{}')).toMatchObject({ moved: true });

    card.querySelector('h2')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await fixture.whenStable();
    expect({ left: card.style.left, top: card.style.top }).toEqual(middle);
    expect(localStorage.getItem('bimap-card:test')).toBeNull();
  });

  it('closes and opens again from its menu route', async () => {
    const { fixture, card, button } = await render();
    button('Close Register an asset').click();
    await vi.waitFor(() => { fixture.detectChanges(); expect(card.getAttribute('aria-hidden')).toBe('true'); });
    expect(card.style.visibility).toBe('hidden');

    TestBed.inject(CardRegistry).reopen('/users');
    fixture.detectChanges();
    expect(card.getAttribute('aria-hidden')).toBe('true');

    TestBed.inject(CardRegistry).reopen('/assets');
    await vi.waitFor(() => { fixture.detectChanges(); expect(card.hasAttribute('aria-hidden')).toBe(false); });
  });
});
