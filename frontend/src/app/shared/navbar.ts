import { Component, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorGauge, phosphorListMagnifyingGlass, phosphorMapTrifold, phosphorSignOut } from '@ng-icons/phosphor-icons/regular';
import { OwnerService } from '../core/owner.service';
import { CardRegistry } from './card-registry';

const PAGES = [
  { path: '/explore', label: 'Explore', icon: 'phosphorMapTrifold' },
  { path: '/list', label: 'Check places', icon: 'phosphorListMagnifyingGlass' },
];
const OWNER_PAGE = { path: '/owner', label: 'Owner', icon: 'phosphorGauge' };

@Component({
  selector: 'app-navbar',
  imports: [NgIcon, RouterLink, RouterLinkActive],
  providers: [provideIcons({ phosphorGauge, phosphorListMagnifyingGlass, phosphorMapTrifold, phosphorSignOut })],
  template: `
    <nav class="drops flex items-center gap-1" aria-label="Main">
      @for (page of pages(); track page.path) {
        @if (!$first) {
          <span class="mx-0.5 h-5 w-px bg-black/10" aria-hidden="true"></span>
        }
        <a class="btn btn-ghost btn-sm" [routerLink]="page.path" routerLinkActive #link="routerLinkActive" [class.btn-active]="link.isActive && cards.openMenu() === page.path" ariaCurrentWhenActive="page" (click)="cards.reopen(page.path)">
          <ng-icon [name]="page.icon" [attr.name]="page.icon" size="1rem" aria-hidden="true" />{{ page.label }}
        </a>
      }
      @if (owner.signedIn()) {
        <span class="mx-0.5 h-5 w-px bg-black/10" aria-hidden="true"></span>
        <button type="button" class="btn btn-ghost btn-sm" (click)="signOut.emit()">
          <ng-icon name="phosphorSignOut" size="1rem" aria-hidden="true" />Sign out
        </button>
      }
    </nav>
  `,
})
export class Navbar {
  protected readonly owner = inject(OwnerService);
  protected readonly cards = inject(CardRegistry);
  protected readonly pages = computed(() => (this.owner.signedIn() ? [...PAGES, OWNER_PAGE] : PAGES));
  /** Sign out was chosen; the toolbar asks to confirm it. */
  readonly signOut = output();
}
