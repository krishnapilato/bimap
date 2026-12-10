import { HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, Injector, provideBrowserGlobalErrorListeners, runInInjectionContext } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { from, switchMap } from 'rxjs';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';

/** The demo build answers API calls itself; its code loads only there, on the first request. */
const lazyDemoInterceptor: HttpInterceptorFn = (request, next) => {
  const injector = inject(Injector);
  return from(import('./core/demo/demo.interceptor')).pipe(
    switchMap(({ demoInterceptor }) => runInInjectionContext(injector, () => demoInterceptor(request, next))),
  );
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    environment.demo
      ? provideRouter(routes, withComponentInputBinding(), withHashLocation())
      : provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([environment.demo ? lazyDemoInterceptor : authInterceptor])),
  ],
};
