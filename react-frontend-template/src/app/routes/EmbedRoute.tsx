import { HomePage } from '../../modules/home/HomePage';
import { EmbedShell } from '../shells/EmbedShell';

/** iframe 嵌入形态的容器路由；仅在 embedMode=iframe 时由路由生成器注册。 */
export function EmbedRoute() {
  return (
    <EmbedShell>
      <HomePage />
    </EmbedShell>
  );
}