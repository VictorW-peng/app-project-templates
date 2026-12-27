import { defineModule } from '../../app/modules/module-contract';
export default defineModule({
  id: 'members',
  routes: [
    {
      path: '/admin/members',
      title: '成员管理',
      managementPermission: 'system:user:list',
      component: () => import('./MembersPage'),
    },
  ],
});
