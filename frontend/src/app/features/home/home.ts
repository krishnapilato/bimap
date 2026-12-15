import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowRight } from '@ng-icons/phosphor-icons/regular';
import { HeritagePhoto } from '../../shared/heritage-photo';
import { Logo } from '../../shared/logo';

@Component({
  selector: 'app-home',
  imports: [HeritagePhoto, Logo, NgIcon, RouterLink],
  providers: [provideIcons({ phosphorArrowRight })],
  template: `
    <main class="relative grid min-h-dvh place-items-center overflow-hidden bg-stone-900 px-6 py-12">
      <app-heritage-photo />
      <section class="motion-safe:animate-rise-in relative z-10 flex max-w-3xl flex-col items-center gap-6 text-center text-white [text-shadow:0_2px_16px_rgb(0_0_0/0.45)]">
        <app-logo />
        <h1 class="text-5xl font-semibold leading-tight tracking-tight text-balance sm:text-6xl xl:text-7xl">Italy's heritage, on one map</h1>
        <p class="max-w-xl text-lg text-white/90 sm:text-xl">
          Over 120,000 records from the State's own catalogue: search a place, draw an area or upload your list.
        </p>
        <div class="mt-2 flex flex-wrap justify-center gap-3 [text-shadow:none]">
          <a class="group btn btn-lg rounded-full border-0 bg-white px-7 text-stone-900 hover:bg-white/90" routerLink="/explore">Open the map<ng-icon name="phosphorArrowRight" size="1.25rem" class="transition-transform duration-200 ease-soft motion-safe:group-hover:translate-x-1" aria-hidden="true" /></a>
        </div>
      </section>
    </main>
  `,
})
export class Home {}
