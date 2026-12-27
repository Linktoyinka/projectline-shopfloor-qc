import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Today | Shop Floor QC', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
  { path: '**', redirectTo: '' },
];
