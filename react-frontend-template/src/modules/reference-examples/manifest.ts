import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'reference-examples',
  devOnly: true,
  routes: [{ path: '/app/reference-examples', component: () => import('./ReferenceExamplesPage').then((module) => ({ default: module.ReferenceExamplesPage })), title: '开发样例' }],
  nav: [{ label: '开发样例', path: '/app/reference-examples' }],
});