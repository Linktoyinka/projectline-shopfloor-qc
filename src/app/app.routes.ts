import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Today | Shop Floor QC', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
  { path: 'receive', title: 'Receive | Shop Floor QC', loadComponent: () => import('./features/receive/receive').then((m) => m.Receive) },
  { path: 'inspect', title: 'Inspect | Shop Floor QC', loadComponent: () => import('./features/inspect/inspect-queue').then((m) => m.InspectQueue) },
  { path: 'inspect/:id', title: 'Inspect lot | Shop Floor QC', loadComponent: () => import('./features/inspect/inspect-lot').then((m) => m.InspectLot) },
  { path: 'lots', title: 'Lots | Shop Floor QC', loadComponent: () => import('./features/lots/lot-list').then((m) => m.LotList) },
  { path: 'lots/:id', title: 'Lot | Shop Floor QC', loadComponent: () => import('./features/lots/lot-detail').then((m) => m.LotDetail) },
  { path: 'tags', title: 'Lot tags | Shop Floor QC', loadComponent: () => import('./features/lots/lot-tags').then((m) => m.LotTags) },
  { path: 'sync', title: 'SAP sync | Shop Floor QC', loadComponent: () => import('./features/sync/sync-page').then((m) => m.SyncPage) },
  { path: '**', redirectTo: '' },
];
