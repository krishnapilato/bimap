import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Waiting } from './waiting';

describe('Waiting for a view', () => {
  const view = (ready: Promise<void>, unavailable = false) => ({ ready, unavailable: signal(unavailable), link: signal('https://www.google.com/maps/@43,11') });

  beforeEach(() => {
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) { this.open = true; },
      close(this: HTMLDialogElement) { this.open = false; },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(Waiting);
    await fixture.whenStable();
    return { fixture, waiting: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
  }

  it('says what is loading and goes away when it is ready', async () => {
    const { fixture, waiting, element } = await render();
    let done: () => void = () => undefined;
    const answer = waiting.until('Street View', view(new Promise((resolve) => { done = resolve; })));
    await fixture.whenStable();
    expect(element.querySelector('dialog')?.open).toBe(true);
    expect(element.textContent).toContain('Loading Street View…');
    done();
    expect(await answer).toBe(true);
    expect(element.querySelector('dialog')?.open).toBe(false);
  });

  it('is given up with Cancel or Escape', async () => {
    const { waiting, element } = await render();
    const never = view(new Promise<void>(() => undefined));
    const clicked = waiting.until('the 3D view', never);
    element.querySelector('button')?.click();
    expect(await clicked).toBe(false);

    const escaped = waiting.until('the 3D view', never);
    element.querySelector('dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(await escaped).toBe(false);
    expect(element.querySelector('dialog')?.open).toBe(false);
  });

  it('stays to say that a view can never load, with a way to the same place', async () => {
    const { fixture, waiting, element } = await render();
    const answer = waiting.until('the 3D view', view(Promise.resolve(), true));
    await fixture.whenStable();
    expect(element.querySelector('dialog')?.open).toBe(true);
    expect(element.querySelector('h2')?.textContent).toContain("isn't set up here");
    expect(element.querySelector('a')?.href).toBe('https://www.google.com/maps/@43,11');
    element.querySelector('button')?.click();
    expect(await answer).toBe(false);
  });
});
