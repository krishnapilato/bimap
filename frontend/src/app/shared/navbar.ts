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
      <a class="btn btn-ghost btn-sm" routerLink="/assets" routerLinkActive #assets="routerLinkActive" [class.btn-active]="assets.isActive && cards.openMenu() === '/assets'" ariaCurrentWhenActive="page" (click)="cards.reopen('/assets')">
        <ng-icon name="phosphorMapTrifold" size="1rem" aria-hidden="true" />Assets
      </a>
      @if (auth.isAdmin()) {
        <a class="btn btn-ghost btn-sm" routerLink="/users" routerLinkActive #users="routerLinkActive" [class.btn-active]="users.isActive && cards.openMenu() === '/users'" ariaCurrentWhenActive="page" (click)="cards.reopen('/users')">
          <ng-icon name="phosphorUsers" size="1rem" aria-hidden="true" />Users
        </a>
      }
      <span class="mx-0.5 h-5 w-px bg-black/10" aria-hidden="true"></span>
      <button type="button" class="btn btn-ghost btn-sm" (click)="signOut.emit()">
        <ng-icon name="phosphorSignOut" size="1rem" aria-hidden="true" />Sign out
      </button>
    </nav>
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly cards = inject(CardRegistry);
  /** Sign out was chosen; the toolbar asks to confirm it. */
  readonly signOut = output();
}
