import { CdkDrag } from '@angular/cdk/drag-drop';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CardRegistry } from './card-registry';
import { FloatingCard } from './floating-card';

const POSITION = 'bimap-card-position:/assets';

@Component({
  imports: [FloatingCard],
  template: `<app-floating-card heading="Register an asset" menu="/assets" width="27rem"><p>Card body</p></app-floating-card>`,
})
class Host {}

describe('Floating card', () => {
  let layout: () => void;
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { constructor(changed: () => void) { layout = changed; } observe() { /* the test says when */ } disconnect() { /* nothing observed */ } });
  });
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  /** jsdom has no layout: the card's middle place is 200 by 100 pixels from the corner of the tab. */
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element = fixture.debugElement.query(By.directive(FloatingCard));
    const card = element.nativeElement as HTMLElement;
    const position = () => element.query(By.directive(CdkDrag)).injector.get(CdkDrag).getFreeDragPosition();
    const frame = card.querySelector<HTMLElement>('[cdkDrag]');
    if (frame) frame.getBoundingClientRect = () => new DOMRect(200 + position().x, 100 + position().y, 300, 200);
    const button = (label: string) => {
      const found = card.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      if (!found) throw new Error(`Missing button: ${label}`);
      return found;
    };
    const press = (key: string, shiftKey = false) => button('Move Register an asset card').dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey }));
    return { fixture, card, position, button, press };
  }

  it('keeps its content while closed and opens again from its own menu route', async () => {
    const { fixture, card, button } = await render();
    const registry = TestBed.inject(CardRegistry);
    const body = card.querySelector('p');
    expect(registry.openMenu()).toBe('/assets');

    button('Close Register an asset').click();
    await fixture.whenStable();
    expect(card.getAttribute('aria-hidden')).toBe('true');
    expect(card.querySelector('p')).toBe(body);
    expect(registry.openMenu()).toBeNull();

    registry.reopen('/users');
    await fixture.whenStable();
    expect(card.getAttribute('aria-hidden')).toBe('true');

    registry.reopen('/assets');
    await fixture.whenStable();
    expect(card.hasAttribute('aria-hidden')).toBe(false);
  });

  it('moves with the arrow keys, up to the edges of the tab', async () => {
    const { position, press } = await render();
    expect(position()).toEqual({ x: 0, y: 0 });
    press('ArrowRight');
    for (let step = 0; step < 50; step++) press('ArrowUp', true);
    expect(position()).toEqual({ x: 16, y: -100 });
  });

  it('remembers where it was left until a double click puts it back in the middle', async () => {
    const first = await render();
    first.press('ArrowLeft', true);
    expect(JSON.parse(localStorage.getItem(POSITION) ?? '{}')).toEqual({ x: 136, y: 100 });
    first.fixture.destroy();

    const { card, position } = await render();
    layout();
    expect(position()).toEqual({ x: -64, y: 0 });
    card.querySelector('h2')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(position()).toEqual({ x: 0, y: 0 });
    expect(localStorage.getItem(POSITION)).toBeNull();
  });
});
