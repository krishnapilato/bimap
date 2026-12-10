import { Component, inject, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorDownloadSimple, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../../shared/api-error';
import { CsvPreview, parseCsv, saveCsv } from '../../shared/csv';
import { Modal } from '../../shared/modal';
import { ToastService } from '../../shared/toast.service';
import { AssetsService } from './assets.service';

/** Only this much of the export is read for the preview. */
const PREVIEW_BYTES = 65_536;

/** The Download CSV button: it previews the export of every saved form, then saves it. */
@Component({
  selector: 'app-csv-export',
  imports: [Modal, NgIcon],
  providers: [provideIcons({ phosphorDownloadSimple, phosphorX })],
  host: { class: 'contents' },
  template: `
    <button type="button" class="tooltip tooltip-left btn btn-ghost btn-square btn-sm" [attr.data-tip]="exporting() ? 'Downloading…' : 'Download CSV'" aria-label="Download CSV" [disabled]="exporting()" (click)="download()">
      @if (exporting()) {
        <span class="loading loading-spinner loading-xs"></span>
      } @else {
        <ng-icon name="phosphorDownloadSimple" size="1rem" aria-hidden="true" />
      }
    </button>

    <dialog class="modal" [appModal]="preview() !== null" aria-labelledby="csv-title" (cancel)="close($event)">
      @if (preview(); as preview) {
        <div class="modal-box flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] min-w-0 max-w-5xl flex-col gap-5 overflow-hidden">
          <h2 id="csv-title" class="text-2xl font-semibold">Preview CSV export</h2>
          <p class="text-sm text-base-content/70">{{ preview.truncated ? 'Showing the first 10 rows. The download includes every saved form.' : 'Preview of the exported forms.' }} Choose Save CSV to confirm and select a location. Some browsers use their download-folder settings.</p>
          <div class="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-base-300">
            <table class="table table-sm min-w-max">
              <thead><tr>@for (header of preview.headers; track $index) { <th>{{ header }}</th> }</tr></thead>
              <tbody>
                @for (row of preview.rows; track $index) { <tr>@for (cell of row; track $index) { <td class="max-w-64 whitespace-pre-wrap break-words">{{ cell }}</td> }</tr> }
                @empty { <tr><td [attr.colspan]="preview.headers.length">No saved forms. The CSV contains its header.</td></tr> }
              </tbody>
            </table>
          </div>
          @if (saveError()) { <div role="alert" class="alert alert-error alert-soft">{{ saveError() }}</div> }
          <div class="modal-action shrink-0">
            <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="close()"><ng-icon name="phosphorX" size="1rem" aria-hidden="true" />Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="saving()" (click)="save()"><ng-icon name="phosphorDownloadSimple" size="1rem" aria-hidden="true" />{{ saving() ? 'Saving…' : 'Save CSV' }}</button>
          </div>
        </div>
      }
      <button type="button" class="modal-backdrop" aria-label="Close CSV preview" (click)="close()">Close</button>
    </dialog>
  `,
})
export class CsvExport {
  private readonly api = inject(AssetsService);
  private readonly toast = inject(ToastService);

  /** The download failed; the message is for the page to show. */
  readonly failed = output<string>();

  protected readonly exporting = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly preview = signal<(CsvPreview & { blob: Blob }) | null>(null);

  protected async download(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const csv = await firstValueFrom(this.api.exportForms());
      const text = await csv.slice(0, PREVIEW_BYTES).text();
      this.saveError.set('');
      this.preview.set({ ...parseCsv(text, 10, csv.size <= PREVIEW_BYTES), blob: csv });
    } catch (error) {
      this.failed.emit(apiError(error, 'Could not download the CSV. Try again.'));
    } finally {
      this.exporting.set(false);
    }
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    if (!this.saving()) this.preview.set(null);
  }

  protected async save(): Promise<void> {
    const preview = this.preview();
    if (!preview || this.saving()) return;
    this.saving.set(true);
    try {
      if (await saveCsv(preview.blob)) {
        this.preview.set(null);
        this.toast.show('CSV saved or passed to your browser for download.');
      }
    } catch (error) {
      this.saveError.set(apiError(error, 'Could not save the CSV. Try again.'));
    } finally {
      this.saving.set(false);
    }
  }
}
