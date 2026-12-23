import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'integration-demo',
  devOnly: false,
  routes: [{ path: '/app/integrations', component: () => import('./IntegrationDemoPage').then((module) => ({ default: module.IntegrationDemoPage })), title: '平台接入' }],
  nav: [{ label: '平台接入', path: '/app/integrations' }],
});