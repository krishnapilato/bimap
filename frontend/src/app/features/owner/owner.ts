import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise } from '@ng-icons/phosphor-icons/regular';
import { Api } from '../../core/api';
import { FloatingCard } from '../../shared/floating-card';
import { count } from '../explore/labels';

/** The owner's view of the API: how it is doing and which limits apply. They are changed in its configuration. */
@Component({
  selector: 'app-owner',
  imports: [DatePipe, FloatingCard, NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise })],
  template: `
    <h1 class="sr-only">Owner</h1>
    <app-floating-card heading="Owner" menu="/owner" width="var(--window-narrow)">
      <button cardActions type="button" class="btn btn-ghost btn-xs" (click)="status.reload()"><ng-icon name="phosphorArrowClockwise" size="0.875rem" aria-hidden="true" />Refresh</button>
      @if (status.error()) {
        <p role="alert" class="text-sm text-base-content/70">The status could not be loaded.</p>
      } @else if (now(); as now) {
        <div class="flex flex-col gap-4 text-sm">
          <dl class="grid grid-cols-[1fr_auto] gap-y-1.5 text-right text-sm tabular-nums [&>dt]:text-left">
            <dt class="text-base-content/70">Data edition</dt><dd>{{ now.source.modified | date: 'd MMM y' }}</dd>
            <dt class="text-base-content/70">Records</dt><dd>{{ count(now.source.records) }}</dd>
            <dt class="text-base-content/70">API started</dt><dd>{{ now.started | date: 'd MMM, HH:mm' }}</dd>
            <dt class="text-base-content/70">Requests answered</dt><dd>{{ count(now.requests.served) }}</dd>
            <dt class="text-base-content/70">Requests refused</dt><dd>{{ count(now.requests.refused) }}</dd>
          </dl>
          <table class="data-table tabular-nums">
            <thead><tr><th>Limit</th><th class="w-24 text-right">Visitors</th><th class="w-24 text-right">You</th></tr></thead>
            <tbody>
              <tr><th scope="row">Requests a minute</th><td class="text-right">{{ count(now.limits.requestsPerMinute) }}</td><td class="text-right">none</td></tr>
              <tr><th scope="row">Requests a day, each visitor</th><td class="text-right">{{ count(now.limits.clientPerDay) }}</td><td class="text-right">none</td></tr>
              <tr><th scope="row">Requests a day, all visitors</th><td class="text-right">{{ count(now.limits.requestsPerDay) }}</td><td class="text-right">none</td></tr>
              <tr><th scope="row">Working time a day, in seconds</th><td class="text-right">{{ count(now.limits.secondsPerDay) }}</td><td class="text-right">none</td></tr>
              <tr><th scope="row">Data a day, before compression</th><td class="text-right">{{ count(now.limits.bytesPerDay / 1e6) }} MB</td><td class="text-right">none</td></tr>
              <tr><th scope="row">Points in a file</th><td class="text-right">{{ count(now.limits.visitor.spots) }}</td><td class="text-right">{{ count(now.limits.owner.spots) }}</td></tr>
              <tr><th scope="row">Rows in an export</th><td class="text-right">{{ count(now.limits.visitor.rows) }}</td><td class="text-right">{{ count(now.limits.owner.rows) }}</td></tr>
            </tbody>
          </table>
          <p class="text-xs text-base-content/70">Limits are set in the API's configuration, under app.limits. The data is read-only for everyone.</p>
        </div>
      } @else {
        <div class="skeleton h-64 w-full" role="status" aria-label="Loading"></div>
      }
    </app-floating-card>
  `,
})
export class Owner {
  private readonly api = inject(Api);
  protected readonly count = count;
  protected readonly status = rxResource({ stream: () => this.api.owner() });
  protected readonly now = computed(() => (this.status.hasValue() ? this.status.value() : undefined));
}
