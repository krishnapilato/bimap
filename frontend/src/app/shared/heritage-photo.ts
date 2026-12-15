import { Component } from '@angular/core';

/**
 * The photograph behind the landing and sign-in pages: Punta della Dogana, Venice, at dawn,
 * dimmed so white text reads well on it. The licence accepts a link to the photograph's page
 * as credit. The API's landing page shows the same one (backend/src/main/resources/static).
 */
@Component({
  selector: 'app-heritage-photo',
  host: { class: 'absolute inset-0 bg-stone-900' },
  template: `
    <img class="size-full object-cover" src="images/venice-1920.webp" srcset="images/venice-960.webp 960w, images/venice-1920.webp 1920w" sizes="100vw" width="1920" height="1281" alt="" fetchpriority="high" />
    <div class="absolute inset-0 bg-linear-to-b from-black/35 via-black/40 to-black/70"></div>
    <a class="absolute right-edge bottom-edge z-10 inline-flex items-center gap-1.5 rounded-sm text-[0.6875rem] text-white/75 transition-colors hover:text-white" href="https://commons.wikimedia.org/wiki/File:Venezia_-_Punta_della_Dogana_-_2024-09-24_07-52-02_001.jpg"
      target="_blank" rel="noopener noreferrer" [title]="credit" [attr.aria-label]="'Wikicommons: ' + credit">
      <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M11 10.2a2.5 2.5 0 1 0 0 3.6M17.5 10.2a2.5 2.5 0 1 0 0 3.6" /></svg>Wikicommons
    </a>
  `,
})
export class HeritagePhoto {
  protected readonly credit = 'Punta della Dogana, Venice. Photo by Matteo Pappadopoli, CC BY-SA 4.0, resized';
}
