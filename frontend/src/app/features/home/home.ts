import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowRight, phosphorSignIn, phosphorUserPlus } from '@ng-icons/phosphor-icons/regular';
import { AuthService } from '../../core/auth/auth.service';
import { HeritagePhoto } from '../../shared/heritage-photo';
import { Logo } from '../../shared/logo';

@Component({
  selector: 'app-home',
  imports: [HeritagePhoto, Logo, NgIcon, RouterLink],
  providers: [provideIcons({ phosphorArrowRight, phosphorSignIn, phosphorUserPlus })],
  template: `
    <main class="relative grid min-h-dvh place-items-center overflow-hidden bg-stone-900 px-6 py-12">
      <app-heritage-photo />
      <section class="motion-safe:animate-rise-in relative z-10 flex max-w-3xl flex-col items-center gap-6 text-center text-white [text-shadow:0_2px_16px_rgb(0_0_0/0.45)]">
        <app-logo />
        <h1 class="text-5xl font-semibold leading-tight tracking-tight text-balance sm:text-6xl xl:text-7xl">Italy's heritage, on one map.</h1>
        <p class="max-w-xl text-lg text-white/90 sm:text-xl">
          Find a place, check it in Street View and register its heritage assets in a few clicks.
        </p>
        <div class="mt-2 flex flex-wrap justify-center gap-3 [text-shadow:none]">
          @if (auth.isLoggedIn()) {
            <a class="group btn btn-lg rounded-full border-0 bg-white px-7 text-stone-900 hover:bg-white/90" routerLink="/assets">Open the map<ng-icon name="phosphorArrowRight" size="1.25rem" class="transition-transform duration-200 ease-soft motion-safe:group-hover:translate-x-1" aria-hidden="true" /></a>
          } @else {
            <a class="btn btn-lg rounded-full border-0 bg-white px-7 text-stone-900 hover:bg-white/90" routerLink="/login" [queryParams]="{ mode: 'signup' }"><ng-icon name="phosphorUserPlus" size="1.25rem" aria-hidden="true" />Create account</a>
            <a class="glass btn btn-lg rounded-full px-7" routerLink="/login"><ng-icon name="phosphorSignIn" size="1.25rem" aria-hidden="true" />Sign in</a>
          }
        </div>
      </section>
    </main>
  `,
})
export class Home {
  protected readonly auth = inject(AuthService);
}
