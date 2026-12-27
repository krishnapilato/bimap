import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

/** The most requests the site sends in a minute: a little under what the API allows, so they stop here and cost nothing. */
const PER_MINUTE = 100;
const MINUTE = 60_000;

let sent: number[] = [];
let refusal: { error: HttpErrorResponse; until: number } | undefined;

/** Keeps in the browser the requests the API would refuse: past the site's own share, or until the time the API gave. The owner has no limit. */
export const quotaInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(`${environment.apiUrl}/`) || request.headers.has('Authorization')) return next(request);
  const now = Date.now();
  sent = sent.filter((at) => now - at < MINUTE);
  const oldest = sent[0];
  if (oldest !== undefined && sent.length >= PER_MINUTE) {
    refuse(new HttpErrorResponse({ status: 429, url: request.url, error: { detail: 'Too many requests. Try again in a minute.' } }), oldest + MINUTE);
  }
  if (refusal && now < refusal.until) {
    const { error } = refusal;
    return throwError(() => error);
  }
  sent.push(now);
  return next(request).pipe(catchError((error: unknown) => {
    const wait = error instanceof HttpErrorResponse && error.status === 429 ? Number(error.headers.get('Retry-After')) : 0;
    if (wait > 0) refuse(error as HttpErrorResponse, Date.now() + wait * 1000);
    return throwError(() => error);
  }));
};

function refuse(error: HttpErrorResponse, until: number): void {
  refusal = { error, until };
}
