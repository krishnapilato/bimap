import { Observable } from 'rxjs';
import { ToastService } from '../../shared/toast.service';
import { LoginResponse } from './auth.models';

interface SessionWarning {
  /** When the session ends, in milliseconds since the epoch. */
  expires: number;
  toast: ToastService;
  /** Asks the server for a fresh token. */
  refresh: () => Observable<LoginResponse>;
  /** Puts the fresh session in place; false if the user has meanwhile signed out or in again. */
  adopt: (session: LoginResponse) => boolean;
}

/** Tells the user the session is about to end and offers to keep it going. */
export function warnSessionEnding({ expires, toast, refresh, adopt }: SessionWarning): void {
  const minutes = Math.max(1, Math.round((expires - Date.now()) / 60_000));
  toast.show(`Your session ends in ${minutes} minute${minutes === 1 ? '' : 's'}.`, {
    duration: Math.max(0, expires - Date.now()),
    action: {
      label: 'Stay signed in',
      run: () => refresh().subscribe({
        next: (session) => { if (adopt(session)) toast.show('You stay signed in.'); },
        error: () => toast.show('Could not extend the session. Save your work and sign in again.'),
      }),
    },
  });
}
