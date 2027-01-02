import { Component, DestroyRef, ElementRef, inject } from '@angular/core';

/** How long the pointer rests before the first tip; the next ones, going along a toolbar, come at once, and so do the map's tools. */
const WAIT = 400;
const WARM = 300;
/** Between a tip and what it is about, and between a tip and the edge of the tab. */
const GAP = 8;
/** What stands this close to the left edge, such as the zoom, has its tip on the right. */
const LEFT_BAR = 80;

/**
 * Every `title` of the app, Leaflet's included, in one style of its own instead of the browser's.
 * The key in `aria-keyshortcuts` shows beside the text.
 */
@Component({
  selector: 'app-tips',
  template: '',
  host: {
    class: 'tip',
    popover: 'manual',
    'aria-hidden': 'true',
    '(document:pointerover)': 'point($event)',
    '(document:pointerout)': '!$event.relatedTarget && leave()',
    '(document:focusin)': 'focus($event)',
    '(document:focusout)': 'leave()',
    '(document:pointerdown)': 'hide()',
    '(document:keydown)': 'hide()',
    '(document:wheel)': 'hide()',
  },
})
export class Tips {
  private readonly tip = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private owner: HTMLElement | null = null;
  /** The title held back from the browser while the pointer is over its owner. */
  private held = '';
  private timer = 0;
  private hiddenAt = -WARM;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  protected point({ target, buttons, pointerType }: PointerEvent): void {
    if (buttons || pointerType === 'touch' || !(target instanceof Element) || this.owner?.contains(target)) return;
    this.leave();
    const owner = target.closest<HTMLElement>('[title]');
    if (!owner?.title) return;
    this.owner = owner;
    this.held = owner.title;
    owner.removeAttribute('title');
    this.wait(owner, this.held);
  }

  protected focus({ target }: FocusEvent): void {
    if (!(target instanceof HTMLElement) || !target.title || !target.matches(':focus-visible')) return;
    this.leave();
    this.wait(target, target.title);
  }

  /** Puts the tip away, and gives its owner the title back. */
  protected leave(): void {
    this.hide();
    if (this.held && !this.owner?.title) this.owner?.setAttribute('title', this.held);
    this.owner = null;
    this.held = '';
  }

  protected hide(): void {
    clearTimeout(this.timer);
    if (!this.tip.matches(':popover-open')) return;
    this.tip.hidePopover();
    this.hiddenAt = performance.now();
  }

  private wait(owner: HTMLElement, text: string): void {
    // A name already readable in full needs no tip.
    if (owner.textContent.trim() === text && owner.scrollWidth <= owner.clientWidth) return;
    this.timer = window.setTimeout(() => this.show(owner, text), owner.closest('.map-tools') || performance.now() - this.hiddenAt < WARM ? 0 : WAIT);
  }

  private show(owner: HTMLElement, text: string): void {
    if (!owner.isConnected) return;
    const key = owner.getAttribute('aria-keyshortcuts');
    this.tip.replaceChildren(text, ...(key ? [Object.assign(document.createElement('kbd'), { className: 'kbd kbd-xs', textContent: key.replace('Escape', 'Esc') })] : []));
    this.tip.showPopover();
    const at = owner.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = this.tip;
    // The map's tools stand in rows: the tip goes beside them all, over none.
    const bar = owner.closest('.map-tools')?.getBoundingClientRect() ?? at;
    const beside = bar !== at || at.right < LEFT_BAR;
    const below = at.bottom + GAP + height <= innerHeight;
    const left = beside ? bar.right + GAP : Math.max(GAP, Math.min(at.left + (at.width - width) / 2, innerWidth - width - GAP));
    const under = below ? at.bottom + GAP : at.top - GAP - height;
    this.tip.style.left = `${left}px`;
    this.tip.style.top = `${beside ? at.top + (at.height - height) / 2 : under}px`;
  }
}
