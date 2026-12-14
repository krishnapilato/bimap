import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { email, form, FormField, FormRoot, maxLength, minLength, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorEnvelopeSimple, phosphorSignIn, phosphorUser, phosphorUserPlus } from '@ng-icons/phosphor-icons/regular';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { HeritagePhoto } from '../../shared/heritage-photo';
import { Logo } from '../../shared/logo';
import { PasswordInput } from '../../shared/password-input';
import { FieldError } from '../../shared/field-error';
import { apiError } from '../../shared/api-error';
import { EMAIL, NAME_MESSAGE, PERSON_NAME, passwordError, singleLine, textError } from '../../shared/validation';

const ERRORS: Record<number, string> = {
  0: 'Cannot reach the server.',
  401: 'Wrong email or password.',
  409: 'This email is already registered.',
};

@Component({
  selector: 'app-login',
  imports: [FieldError, HeritagePhoto, Logo, FormField, FormRoot, NgIcon, PasswordInput, RouterLink],
  providers: [provideIcons({ phosphorEnvelopeSimple, phosphorSignIn, phosphorUser, phosphorUserPlus })],
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly mode = input<string>();
  readonly returnUrl = input<string>();

  protected readonly signup = linkedSignal(() => this.mode() === 'signup');
  protected readonly demo = environment.demo;
  protected readonly error = signal('');
  private readonly account = signal({ name: '', surname: '', email: '', password: '' });

  protected readonly form = form(
    this.account,
    (account) => {
      required(account.name, { when: () => this.signup() });
      required(account.surname, { when: () => this.signup() });
      maxLength(account.name, 100);
      maxLength(account.surname, 100);
      validate(account.name, ({ value }) => textError(value(), PERSON_NAME, NAME_MESSAGE));
      validate(account.surname, ({ value }) => textError(value(), PERSON_NAME, NAME_MESSAGE));
      required(account.email);
      email(account.email);
      validate(account.email, ({ value }) => textError(value().trim(), EMAIL, 'Enter a valid email address.'));
      maxLength(account.email, 256);
      required(account.password);
      minLength(account.password, 8, { when: () => this.signup() });
      validate(account.password, ({ value }) => passwordError(value()));
    },
    {
      submission: {
        action: () => this.send(),
        // Each field shows its own message.
        onInvalid: () => this.error.set(''),
      },
    },
  );

  protected select(signup: boolean): void {
    if (this.form().submitting()) return;
    this.signup.set(signup);
    this.error.set('');
  }

  private async send(): Promise<undefined> {
    const { password, ...account } = this.account();
    const [name, surname, email] = [singleLine(account.name), singleLine(account.surname), account.email.trim()];
    const session = this.signup()
      ? this.auth.signup({ name, surname, email, password })
      : this.auth.login({ email, password });
    try {
      await firstValueFrom(session);
      const destination = safeReturnUrl(this.returnUrl(), this.auth.isAdmin());
      await this.router.navigateByUrl(destination);
    } catch (error) {
      this.error.set(
        apiError(error, error instanceof HttpErrorResponse ? ERRORS[error.status] ?? 'Something went wrong. Try again.' : 'Something went wrong. Try again.'),
      );
    }
    return undefined;
  }
}

export function safeReturnUrl(value: string | undefined, administrator: boolean): string {
  const path = value?.split(/[?#]/, 1)[0];
  return path === '/users' && administrator ? path : '/assets';
}
