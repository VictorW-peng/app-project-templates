import { defineModule } from '../../app/modules/module-contract';
export default defineModule({
  id: 'roles',
  routes: [
    {
      path: '/admin/roles',
      title: '角色与权限',
      managementPermission: 'system:role:list',
      component: () => import('./RolesPage'),
    },
  ],
});
