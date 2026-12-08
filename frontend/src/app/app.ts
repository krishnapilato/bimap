import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './shared/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  host: { '(document:contextmenu)': 'blockContextMenu($event)' },
})
export class App {
  protected readonly toast = inject(ToastService);

  /** No right-click menu in the app, except in text fields so that pasting still works. */
  protected blockContextMenu(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('input, textarea, [contenteditable]')) event.preventDefault();
  }
}