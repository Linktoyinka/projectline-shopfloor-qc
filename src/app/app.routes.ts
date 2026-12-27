import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Today | Shop Floor QC', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
  { path: 'receive', title: 'Receive | Shop Floor QC', loadComponent: () => import('./features/receive/receive').then((m) => m.Receive) },
  { path: 'tags', title: 'Lot tags | Shop Floor QC', loadComponent: () => import('./features/lots/lot-tags').then((m) => m.LotTags) },
  { path: '**', redirectTo: '' },
];
