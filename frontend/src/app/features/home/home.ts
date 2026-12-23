import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowRight } from '@ng-icons/phosphor-icons/regular';
import { HeritagePhoto } from '../../shared/heritage-photo';
import { Logo } from '../../shared/logo';
import { Tips } from '../../shared/tips';

@Component({
  selector: 'app-home',
  imports: [HeritagePhoto, Logo, NgIcon, RouterLink, Tips],
  providers: [provideIcons({ phosphorArrowRight })],
  template: `
    <main class="relative grid min-h-dvh place-items-center overflow-hidden bg-stone-900 px-6 py-12">
      <app-heritage-photo />
      <section class="greeting [view-transition-name:hero] relative z-10 flex max-w-3xl flex-col items-center gap-6 text-center text-white [text-shadow:0_2px_16px_rgb(0_0_0/0.45)]">
        <app-logo />
        <h1 class="text-5xl font-semibold leading-tight tracking-tight text-balance sm:text-6xl xl:text-7xl">
          @for (word of title; track $index) { <span class="inline-block">{{ word }}</span>&ngsp; }
        </h1>
        <p class="max-w-xl text-lg text-white/90 sm:text-xl">
          Over 120,000 records from the State's own catalogue: search a place, draw an area or upload your list.
        </p>
        <div class="mt-2 flex flex-wrap justify-center gap-3 [text-shadow:none]">
          <a class="btn btn-lg rounded-full border-0 bg-white px-7 text-stone-900 hover:bg-white/90" routerLink="/explore">Open the map<ng-icon name="phosphorArrowRight" size="1.25rem" aria-hidden="true" /></a>
        </div>
      </section>
    </main>
    <app-tips />
  `,
})
export class Home {
  /** Word by word, as it comes in. */
  protected readonly title = "Italy's heritage, on one map".split(' ');
}
