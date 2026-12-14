import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { ownerInterceptor } from './core/owner.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    environment.hashLocation ? provideRouter(routes, withComponentInputBinding(), withHashLocation()) : provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([ownerInterceptor])),
  ],
};
