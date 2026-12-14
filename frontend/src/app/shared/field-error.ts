import { Component, computed, input } from '@angular/core';
import { provideSignalFormsConfig } from '@angular/forms/signals';

/** The parts of a signal-forms field state this needs. */
export interface FieldStatus {
  touched(): boolean;
  invalid(): boolean;
  errors(): readonly { kind: string; message?: string }[];
}

/** Messages for validators that do not carry their own. */
const MESSAGES: Record<string, string> = {
  required: 'Required.',
  email: 'Enter a valid email address.',
  minLength: 'Too short.',
  maxLength: 'Too long.',
  min: 'Use 0 or more.',
};

/** Puts `input-error` on every `[formField]` of a component whose error the user should see. */
export const provideErrorClass = () => provideSignalFormsConfig({
  classes: { 'input-error': ({ state }) => state().touched() && state().invalid() },
});

/** After a failed submit, puts the cursor in the first field that needs fixing. */
export function focusFirstError(form: HTMLElement | undefined): void {
  setTimeout(() => form?.querySelector<HTMLElement>('input:is([aria-invalid="true"], .input-error):not([readonly])')?.focus());
}

/** The first error of a field, shown under it once the user has left it or tried to submit. */
@Component({
  selector: 'app-field-error',
  host: { class: 'contents' },
  template: `
    @if (message(); as message) {
      <p class="mt-1 px-1 text-xs text-error motion-safe:animate-pop-in" role="alert">{{ message }}</p>
    }
  `,
})
export class FieldError {
  readonly state = input.required<FieldStatus>();
  /** Replaces the message, for fields whose rule needs explaining. */
  readonly text = input('');

  protected readonly message = computed(() => {
    const state = this.state();
    if (!state.touched() || !state.invalid()) return '';
    const error = state.errors()[0];
    if (this.text()) return this.text();
    if (error?.message) return error.message;
    return MESSAGES[error?.kind ?? ''] ?? 'Check this field.';
  });
}
