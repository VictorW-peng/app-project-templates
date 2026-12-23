import { createElement } from 'react';

import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'error',
  devOnly: true,
  routes: [
    {
      path: '/error',
      title: '错误页演示',
      component: async () => {
        const { ErrorPage } = await import('./ErrorPage');
        return { default: () => createElement(ErrorPage, { title: '应用错误', message: '受控演示错误。' }) };
      },
    },
  ],
});