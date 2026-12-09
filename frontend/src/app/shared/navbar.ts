import { Component, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorMapTrifold, phosphorSignOut, phosphorUsers } from '@ng-icons/phosphor-icons/regular';
import { AuthService } from '../core/auth/auth.service';
import { CardRegistry } from './card-registry';

@Component({
  selector: 'app-navbar',
  imports: [NgIcon, RouterLink, RouterLinkActive],
  providers: [provideIcons({ phosphorMapTrifold, phosphorSignOut, phosphorUsers })],
  template: `
    <nav class="flex items-center gap-1" aria-label="Main">
      <a class="btn btn-ghost btn-sm" routerLink="/assets" routerLinkActive #assets="routerLinkActive" [class.btn-active]="assets.isActive && !closedMenus().has('/assets')" ariaCurrentWhenActive="page" (click)="reopen('/assets')">
        <ng-icon name="phosphorMapTrifold" size="1rem" aria-hidden="true" />Assets
      </a>
      @if (auth.isAdmin()) {
        <a class="btn btn-ghost btn-sm" routerLink="/users" routerLinkActive #users="routerLinkActive" [class.btn-active]="users.isActive && !closedMenus().has('/users')" ariaCurrentWhenActive="page" (click)="reopen('/users')">
          <ng-icon name="phosphorUsers" size="1rem" aria-hidden="true" />Users
        </a>
      }
      <button type="button" class="btn btn-ghost btn-sm" (click)="signOut.emit()">
        <ng-icon name="phosphorSignOut" size="1rem" aria-hidden="true" />Sign out
      </button>
    </nav>
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  private readonly cards = inject(CardRegistry);
  protected readonly closedMenus = this.cards.closedMenus;
  /** Sign out was chosen; the toolbar asks to confirm it. */
  readonly signOut = output();

  /** Opens the page's card again if it was closed into this menu item. */
  protected reopen(route: string): void {
    this.cards.reopen(route);
  }
}
