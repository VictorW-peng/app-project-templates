import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'home',
  devOnly: false,
  routes: [{ path: '/app', component: () => import('./HomePage').then((module) => ({ default: module.HomePage })), title: '应用首页' }],
  nav: [{ label: '应用首页', path: '/app' }],
});