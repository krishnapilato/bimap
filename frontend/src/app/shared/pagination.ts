import { computed, linkedSignal, Signal } from '@angular/core';

/** Splits a list into pages of `size`; a new search goes back to the first page. */
export function paginate<T>(items: Signal<readonly T[]>, size: () => number, query: Signal<string>) {
  const total = computed(() => items().length);
  const pages = computed(() => Math.max(1, Math.ceil(total() / size())));
  const page = linkedSignal<{ query: string; pages: number }, number>({
    source: () => ({ query: query(), pages: pages() }),
    computation: (source, previous) => (previous?.source.query === source.query ? Math.min(previous.value, source.pages - 1) : 0),
  });
  const visible = computed(() => items().slice(page() * size(), (page() + 1) * size()));
  return { total, pages, page, visible };
}
