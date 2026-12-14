import { Component, input, model, output, signal } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorEye, phosphorEyeSlash, phosphorLock } from '@ng-icons/phosphor-icons/regular';

/**
 * Password field with a show/hide button, usable with `[formField]`. Browsers ignore "off" on
 * passwords; "new-password" is what keeps them from filling in a saved one.
 */
@Component({
  selector: 'app-password-input',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorEye, phosphorEyeSlash, phosphorLock })],
  host: { class: 'block' },
  template: `
    <label class="input w-full pr-1.5" [class.input-lg]="size() === 'lg'" [class.input-error]="invalid() && touched()">
      <ng-icon name="phosphorLock" class="shrink-0 text-base-content/45" [size]="size() === 'lg' ? '1.25rem' : '1rem'" aria-hidden="true" />
      <input #field class="grow" [type]="visible() ? 'text' : 'password'" [value]="value()" [attr.aria-label]="label()" [placeholder]="placeholder()"
        autocomplete="new-password" [disabled]="disabled()" [required]="required()" [attr.aria-invalid]="invalid() && touched()"
        autocapitalize="none" spellcheck="false" (input)="value.set(field.value)" (blur)="touch.emit()" />
      <button type="button" class="btn btn-ghost btn-square btn-sm text-base-content/60 hover:text-base-content"
        [disabled]="disabled()" [attr.aria-label]="visible() ? 'Hide password' : 'Show password'" [attr.aria-pressed]="visible()"
        [title]="visible() ? 'Hide password' : 'Show password'" (click)="visible.set(!visible())">
        <ng-icon [name]="visible() ? 'phosphorEyeSlash' : 'phosphorEye'" size="1.125rem" aria-hidden="true" />
      </button>
    </label>
  `,
})
export class PasswordInput implements FormValueControl<string> {
  readonly value = model('');
  readonly label = input('Password');
  readonly placeholder = input('Password');
  readonly size = input<'md' | 'lg'>('md');
  readonly disabled = input(false);
  readonly required = input(false);
  readonly invalid = input(false);
  readonly touched = input(false);
  readonly touch = output();
  protected readonly visible = signal(false);
}
