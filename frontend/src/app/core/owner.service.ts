import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

const PASSKEY = `${environment.apiUrl}/auth/passkey`;

/** The owner's session. Visitors never need one: it only raises the limits on files. */
@Injectable({ providedIn: 'root' })
export class OwnerService {
  private readonly http = inject(HttpClient);
  /** Kept in memory only: a reload signs the owner out. */
  private readonly current = signal<string | null>(null);
  readonly token = this.current.asReadonly();
  readonly signedIn = computed(() => this.current() !== null);
  private expiry?: ReturnType<typeof setTimeout>;

  /** Asks the device for a passkey of this site, and the API whether it is the owner's. */
  async signIn(): Promise<void> {
    const options = await firstValueFrom(this.http.get<PublicKeyCredentialRequestOptionsJSON>(PASSKEY));
    const passkey = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
    const { token, expiresIn } = await firstValueFrom(this.http.post<{ token: string; expiresIn: number }>(PASSKEY, (passkey as PublicKeyCredential).toJSON()));
    clearTimeout(this.expiry);
    this.expiry = setTimeout(() => this.signOut(), expiresIn * 1000);
    this.current.set(token);
  }

  signOut(): void {
    clearTimeout(this.expiry);
    this.current.set(null);
  }
}

/** Sends the owner's token to the API, and only there. */
export const ownerInterceptor: HttpInterceptorFn = (request, next) => {
  const owner = inject(OwnerService);
  const token = owner.token();
  if (!token || !request.url.startsWith(`${environment.apiUrl}/`)) return next(request);
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) owner.signOut();
      return throwError(() => error);
    }),
  );
};

/** The owner's page shows nothing without a session; the API refuses it too. */
export const ownerGuard: CanActivateFn = () => inject(OwnerService).signedIn() || inject(Router).createUrlTree(['/explore']);
