import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLogOut, lucideMap, lucideUsers } from '@ng-icons/lucide';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'app-navbar',
  imports: [NgIcon, RouterLink, RouterLinkActive],
  providers: [provideIcons({ lucideLogOut, lucideMap, lucideUsers })],
  template: `
    <nav class="flex items-center gap-1" aria-label="Main">
      <a class="tooltip tooltip-bottom btn btn-ghost btn-square btn-sm" data-tip="Assets" aria-label="Assets" routerLink="/assets" routerLinkActive="btn-active" ariaCurrentWhenActive="page">
        <ng-icon name="lucideMap" size="1.125rem" aria-hidden="true" />
      </a>
      @if (auth.isAdmin()) {
        <a class="tooltip tooltip-bottom btn btn-ghost btn-square btn-sm" data-tip="Users" aria-label="Users" routerLink="/users" routerLinkActive="btn-active" ariaCurrentWhenActive="page">
          <ng-icon name="lucideUsers" size="1.125rem" aria-hidden="true" />
        </a>
      }
      <a class="tooltip tooltip-bottom btn btn-ghost btn-square btn-sm" data-tip="Sign out" aria-label="Sign out" routerLink="/logout">
        <ng-icon name="lucideLogOut" size="1.125rem" aria-hidden="true" />
      </a>
    </nav>
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
}
