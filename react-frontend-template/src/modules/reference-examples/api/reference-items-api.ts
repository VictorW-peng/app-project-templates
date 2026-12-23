import {
  referenceItemDraftSchema,
  referenceItemPageSchema,
  referenceItemSchema,
  type ReferenceItem,
  type ReferenceItemDraft,
  type ReferenceItemFilter,
  type ReferenceItemPage,
} from '../model/reference-item';

export interface ReferenceHttpClient {
  get<T>(path: string, init?: RequestInit): Promise<T>;
  post<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  put<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  delete<T>(path: string, init?: RequestInit): Promise<T>;
}

export interface ReferenceItemsApi {
  list(filter: ReferenceItemFilter): Promise<ReferenceItemPage>;
  create(draft: ReferenceItemDraft): Promise<ReferenceItem>;
  update(id: string, draft: ReferenceItemDraft): Promise<ReferenceItem>;
  deleteItem(id: string): Promise<void>;
}

export function createReferenceItemsHttpApi(client: ReferenceHttpClient): ReferenceItemsApi {
  return {
    async list(filter) {
      const search = new URLSearchParams({
        keyword: filter.keyword,
        status: filter.status,
        page: String(filter.page),
        pageSize: String(filter.pageSize),
      });
      const body = await client.get<unknown>(`/reference-items?${search.toString()}`);
      return referenceItemPageSchema.parse(body);
    },
    async create(draft) {
      const body = await client.post<unknown>(
        '/reference-items',
        referenceItemDraftSchema.parse(draft),
      );
      return referenceItemSchema.parse(body);
    },
    async update(id, draft) {
      const body = await client.put<unknown>(
        `/reference-items/${encodeURIComponent(id)}`,
        referenceItemDraftSchema.parse(draft),
      );
      return referenceItemSchema.parse(body);
    },
    async deleteItem(id) {
      await client.delete<unknown>(`/reference-items/${encodeURIComponent(id)}`);
    },
  };
}

const seedItems: ReferenceItem[] = [
  ['人员在岗监控', 'analysis', 'enabled', '张明'],
  ['设备巡检助手', 'automation', 'enabled', '李华'],
  ['制度知识问答', 'knowledge', 'enabled', '王芳'],
  ['合同风险识别', 'analysis', 'disabled', '赵强'],
  ['生产日报生成', 'automation', 'enabled', '陈晨'],
  ['质量标准检索', 'knowledge', 'enabled', '周敏'],
  ['能耗异常分析', 'analysis', 'disabled', '孙伟'],
  ['会议纪要整理', 'automation', 'enabled', '吴静'],
].map(([name, category, status, owner], index) =>
  referenceItemSchema.parse({
    id: `demo-${index + 1}`,
    name,
    category,
    status,
    owner,
    updatedAt: new Date(Date.UTC(2026, 7, 8 - index, 2, 30)).toISOString(),
  }),
);

export function createReferenceItemsDemoApi(
  initialItems: ReferenceItem[] = seedItems,
): ReferenceItemsApi {
  let items = initialItems.map((item) => ({ ...item }));

  return {
    async list(filter) {
      const keyword = filter.keyword.trim().toLocaleLowerCase();
      const filtered = items.filter((item) => {
        const matchesKeyword =
          !keyword ||
          [item.name, item.owner].some((value) => value.toLocaleLowerCase().includes(keyword));
        const matchesStatus = filter.status === 'all' || item.status === filter.status;
        return matchesKeyword && matchesStatus;
      });
      const start = (filter.page - 1) * filter.pageSize;

      return referenceItemPageSchema.parse({
        items: filtered.slice(start, start + filter.pageSize),
        total: filtered.length,
        page: filter.page,
        pageSize: filter.pageSize,
      });
    },
    async create(draft) {
      const parsedDraft = referenceItemDraftSchema.parse(draft);
      const item = referenceItemSchema.parse({
        ...parsedDraft,
        id: `demo-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      });
      items = [item, ...items];
      return item;
    },
    async update(id, draft) {
      const current = items.find((item) => item.id === id);
      if (!current) throw new Error('未找到需要编辑的样例记录。');

      const item = referenceItemSchema.parse({
        ...referenceItemDraftSchema.parse(draft),
        id,
        updatedAt: new Date().toISOString(),
      });
      items = items.map((candidate) => (candidate.id === id ? item : candidate));
      return item;
    },
    async deleteItem(id) {
      items = items.filter((item) => item.id !== id);
    },
  };
}
