import { Routes } from '@angular/router';
import { ownerGuard } from './core/owner.service';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  // The map stays in place while its cards change.
  {
    path: '',
    loadComponent: () => import('./features/workspace/workspace').then((m) => m.Workspace),
    children: [
      { path: 'explore', loadComponent: () => import('./features/explore/explore').then((m) => m.Explore) },
      { path: 'list', loadComponent: () => import('./features/list/list').then((m) => m.List) },
      { path: 'owner', loadComponent: () => import('./features/owner/owner').then((m) => m.Owner), canActivate: [ownerGuard] },
    ],
  },
  { path: 'assets', redirectTo: 'explore' },
  { path: '**', redirectTo: '' },
];
