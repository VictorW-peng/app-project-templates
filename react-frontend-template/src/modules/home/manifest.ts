import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'home',
  devOnly: false,
  routes: [
    {
      path: '/app',
      component: () => import('./HomePage').then((module) => ({ default: module.HomePage })),
      title: '产线工装台账',
    },
  ],
  nav: [{ label: '产线工装台账', path: '/app', permission: 'business:example:query' }],
});
