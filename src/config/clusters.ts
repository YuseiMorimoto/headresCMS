export type Cluster = {
  id: string;
  name: string;
  description: string;
  pillarSlug: string;
  order: number;
};

export const CLUSTERS: Cluster[] = [
  {
    id: "pricing",
    name: "料金・手数料比較",
    description:
      "BASE・STORES・カラーミーショップ・Shopifyなど、ネットショップ構築サービスの料金と手数料を、月商別の負担額で比較します。",
    pillarSlug: "netshop-pricing-comparison",
    order: 1,
  },
];

export const clusterById = new Map(CLUSTERS.map((c) => [c.id, c]));
