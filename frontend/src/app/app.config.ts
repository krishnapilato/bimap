import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation, withViewTransitions } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { ownerInterceptor } from './core/owner.service';
import { quotaInterceptor } from './core/quota';
import { still } from './shared/still';

/** Only leaving the landing page is a passage (see tailwind.css); inside, the windows move on their own. */
const entrance = withViewTransitions({
  skipInitialTransition: true,
  onViewTransitionCreated: ({ transition }) => { if (still() || !document.querySelector('app-home')) transition.skipTransition(); },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    environment.hashLocation ? provideRouter(routes, withComponentInputBinding(), entrance, withHashLocation()) : provideRouter(routes, withComponentInputBinding(), entrance),
    provideHttpClient(withInterceptors([ownerInterceptor, quotaInterceptor])),
  ],
};
