import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { disabled, email, form, FormField, FormRoot, maxLength, minLength, required, validate } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorCaretLeft, phosphorCaretRight, phosphorFloppyDisk, phosphorMagnifyingGlass, phosphorPaperPlaneTilt, phosphorPencilSimpleLine, phosphorTrash, phosphorUserPlus, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { FloatingCard } from '../../shared/floating-card';
import { listOf } from '../../shared/resource';
import { ToastService } from '../../shared/toast.service';
import { Role, ROLES, User } from './user.models';
import { UsersService } from './users.service';
import { apiError } from '../../shared/api-error';
import { Modal } from '../../shared/modal';
import { PasswordInput } from '../../shared/password-input';
import { FieldError, focusFirstError } from '../../shared/field-error';
import { shortcutKey } from '../../shared/shortcuts';
import { pageIndex } from '../../shared/pagination';
import { EMAIL, NAME_MESSAGE, PERSON_NAME, passwordError, singleLine, textError } from '../../shared/validation';

const PAGE_SIZE = 5;
/** How long a deletion can be undone before it is sent to the server. */
const UNDO_DELAY = 6000;
const EMPTY = { name: '', surname: '', email: '', password: '', role: 'USER' as Role, enabled: true };

@Component({
  selector: 'app-users',
  imports: [FormField, FormRoot, FieldError, FloatingCard, Modal, NgIcon, PasswordInput],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorCaretLeft, phosphorCaretRight, phosphorFloppyDisk, phosphorMagnifyingGlass, phosphorPaperPlaneTilt, phosphorPencilSimpleLine, phosphorTrash, phosphorUserPlus, phosphorX })],
  templateUrl: './users.html',
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class Users {
  private readonly userService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly roles = ROLES;

  protected readonly users = rxResource({ stream: () => this.userService.findAll(), defaultValue: [] });
  private readonly loaded = listOf(this.users);
  /** Users deleted on screen whose deletion has not been sent yet, or has just been sent. */
  private readonly hidden = signal<ReadonlySet<number>>(new Set());
  private readonly pendingDeletes = new Map<number, { user: User; timer: ReturnType<typeof setTimeout> }>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly accounts = computed(() => {
    const hidden = this.hidden();
    return this.loaded().filter((user) => !hidden.has(user.id));
  });
  protected readonly query = signal('');
  private readonly matches = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.accounts().filter((user) => `${user.name} ${user.surname} ${user.email}`.toLowerCase().includes(query));
  });
  protected readonly total = computed(() => this.matches().length);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  protected readonly page = pageIndex(this.query, this.pages);
  protected readonly visible = computed(() => this.matches().slice(this.page() * PAGE_SIZE, (this.page() + 1) * PAGE_SIZE));

  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<User | null>(null);
  protected readonly emailing = signal<User | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  private readonly account = signal({ ...EMPTY });
  protected readonly form = form(
    this.account,
    (account) => {
      required(account.name);
      required(account.surname);
      required(account.email);
      maxLength(account.name, 100);
      maxLength(account.surname, 100);
      maxLength(account.email, 256);
      email(account.email);
      validate(account.name, ({ value }) => textError(value(), PERSON_NAME, NAME_MESSAGE));
      validate(account.surname, ({ value }) => textError(value(), PERSON_NAME, NAME_MESSAGE));
      validate(account.email, ({ value }) => textError(value().trim(), EMAIL, 'Enter a valid email address.'));
      required(account.password, { when: () => !this.editing() });
      minLength(account.password, 8);
      validate(account.password, ({ value }) => passwordError(value()));
      disabled(account.enabled, { when: () => this.editing()?.id === this.auth.user()?.id });
    },
    {
      submission: {
        action: () => this.save(),
        // Each field shows its own message.
        onInvalid: () => {
          this.error.set('');
          focusFirstError(this.formElement()?.nativeElement);
        },
      },
    },
  );

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('userForm');

  constructor() {
    // Leaving the page sends any deletion still waiting for its undo time.
    this.destroyRef.onDestroy(() => {
      for (const { user, timer } of this.pendingDeletes.values()) {
        clearTimeout(timer);
        void this.sendDelete(user);
      }
    });
  }

  protected shortcut(event: KeyboardEvent): void {
    const key = shortcutKey(event);
    if (key === 'n') this.openForm();
    else if (key === '/') this.searchInput()?.nativeElement.focus();
    else return;
    event.preventDefault();
  }

  protected clearSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (input) input.value = '';
    this.query.set('');
  }

  protected openForm(user: User | null = null): void {
    this.editing.set(user);
    this.account.set(user ? { name: user.name, surname: user.surname, email: user.email, password: '', role: user.role, enabled: user.enabled } : { ...EMPTY });
    this.form().reset();
    this.error.set('');
    this.formOpen.set(true);
  }

  protected close(): void {
    if (this.busy() || this.form().submitting()) return;
    this.formOpen.set(false);
    this.emailing.set(null);
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  /** Removes the user at once and lets the deletion be undone for a few seconds before sending it. */
  protected remove(user: User): void {
    if (this.pendingDeletes.has(user.id)) return;
    this.setHidden(user.id, true);
    const timer = setTimeout(() => {
      this.pendingDeletes.delete(user.id);
      void this.sendDelete(user);
    }, UNDO_DELAY);
    this.pendingDeletes.set(user.id, { user, timer });
    this.toast.show(`${user.name} ${user.surname} was deleted.`, { duration: UNDO_DELAY, action: { label: 'Undo', run: () => this.undoDelete(user) } });
  }

  private undoDelete(user: User): void {
    const pending = this.pendingDeletes.get(user.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingDeletes.delete(user.id);
    this.setHidden(user.id, false);
    this.toast.show(`${user.name} ${user.surname} was kept.`);
  }

  private async sendDelete(user: User): Promise<void> {
    try {
      await firstValueFrom(this.userService.delete(user.id));
      if (!this.destroyRef.destroyed) this.users.reload();
    } catch (error) {
      this.setHidden(user.id, false);
      this.toast.show(apiError(error, `Could not delete ${user.name} ${user.surname}. Try again.`));
    }
  }

  private setHidden(id: number, hidden: boolean): void {
    this.hidden.update((ids) => {
      const next = new Set(ids);
      if (hidden) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected async sendWelcomeEmail(user: User): Promise<void> {
    await this.run(this.userService.sendWelcomeEmail(user.id), `Welcome email sent to ${user.email}.`);
  }

  private async save(): Promise<undefined> {
    const { password, ...account } = this.account();
    const user = { ...account, name: singleLine(account.name), surname: singleLine(account.surname), email: account.email.trim() };
    const request = { ...user, password: password || null };
    const editing = this.editing();
    try {
      const saved = await firstValueFrom(editing ? this.userService.update(request, editing.id) : this.userService.save(request));
      this.formOpen.set(false);
      if (saved.id === this.auth.user()?.id) {
        if (password) {
          this.auth.logout('Your password changed. Sign in again.');
          return undefined;
        }
        this.auth.updateUser(saved);
        if (!this.auth.isAdmin()) {
          await this.router.navigate(['/assets']);
          return undefined;
        }
      }
      this.users.reload();
      this.toast.show(editing ? 'Changes saved.' : `${user.name} ${user.surname} was added.`);
    } catch (error) {
      this.error.set(apiError(error, error instanceof HttpErrorResponse && error.status === 409 ? 'This email is already registered.' : 'Could not save the user. Try again.'));
    }
    return undefined;
  }

  private async run(request: Observable<unknown>, success: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(request);
      this.users.reload();
      this.toast.show(success);
      this.emailing.set(null);
    } catch (error) {
      this.error.set(apiError(error, 'Something went wrong. Try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
