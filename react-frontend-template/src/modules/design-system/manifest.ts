import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'design-system',
  devOnly: true,
  routes: [
    {
      path: '/app/design-system',
      title: '设计系统样板间',
      layout: 'fluid',
      component: () => import('./DesignSystemPage'),
    },
  ],
});
