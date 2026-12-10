import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'login', loadComponent: () => import('./features/login/login').then((m) => m.Login) },
  {
    path: 'logout',
    loadComponent: () => import('./features/login/logout').then((m) => m.Logout),
    canActivate: [authGuard],
  },
  // The map stays in place while its cards change between assets and users.
  {
    path: '',
    loadComponent: () => import('./features/workspace/workspace').then((m) => m.Workspace),
    canActivate: [authGuard],
    children: [
      { path: 'assets', loadComponent: () => import('./features/assets/assets').then((m) => m.Assets) },
      { path: 'users', loadComponent: () => import('./features/users/users').then((m) => m.Users), canActivate: [adminGuard] },
    ],
  },
  { path: 'main', redirectTo: 'assets' },
  { path: 'street-view', redirectTo: 'assets' },
  { path: 'streetview', redirectTo: 'assets' },
  { path: 'listuser', redirectTo: 'users' },
  { path: '**', redirectTo: '' },
];
