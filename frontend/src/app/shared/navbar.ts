import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLogOut, lucideMap, lucideUsers } from '@ng-icons/lucide';
import { AuthService } from '../core/auth/auth.service';
import { closedMenus, FloatingCard } from './floating-card';

@Component({
  selector: 'app-navbar',
  imports: [NgIcon, RouterLink, RouterLinkActive],
  providers: [provideIcons({ lucideLogOut, lucideMap, lucideUsers })],
  template: `
    <nav class="flex items-center gap-1" aria-label="Main">
      <a class="btn btn-ghost btn-sm" routerLink="/assets" routerLinkActive #assets="routerLinkActive" [class.btn-active]="assets.isActive && !closedMenus().has('/assets')" ariaCurrentWhenActive="page" (click)="reopen('/assets')">
        <ng-icon name="lucideMap" size="1rem" aria-hidden="true" />Assets
      </a>
      @if (auth.isAdmin()) {
        <a class="btn btn-ghost btn-sm" routerLink="/users" routerLinkActive #users="routerLinkActive" [class.btn-active]="users.isActive && !closedMenus().has('/users')" ariaCurrentWhenActive="page" (click)="reopen('/users')">
          <ng-icon name="lucideUsers" size="1rem" aria-hidden="true" />Users
        </a>
      }
      <a class="btn btn-ghost btn-sm" routerLink="/logout">
        <ng-icon name="lucideLogOut" size="1rem" aria-hidden="true" />Sign out
      </a>
    </nav>
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly closedMenus = closedMenus;

  /** Opens the page's card again if it was closed into this menu item. */
  protected reopen(route: string): void {
    FloatingCard.reopen(route);
  }
}
