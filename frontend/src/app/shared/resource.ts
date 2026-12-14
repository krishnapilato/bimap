import { linkedSignal, ResourceRef, Signal } from '@angular/core';

/** The latest value of a resource, kept on screen while the next one loads. */
export function latest<T>(resource: ResourceRef<T | undefined>): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
}
