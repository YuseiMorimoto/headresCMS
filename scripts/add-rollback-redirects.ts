/**
 * 新規記事の公開を取り消すと URL が消えるため、クラスタページへの301を追加する
 * （AGENTS.md「記事を削除する変更では同じ変更で301を追加する」）。
 */
import { readFileSync, writeFileSync } from "node:fs";

type Redirect = { from: string; to: string; code: 301; reason?: string; date?: string };

const PATH = "data/redirects.json";
const redirects = JSON.parse(readFileSync(PATH, "utf-8")) as Redirect[];

for (const file of process.argv.slice(2)) {
  const match = /^content\/posts\/([a-z0-9-]+)\/([a-z0-9-]+)\.md$/.exec(file);
  if (!match) throw new Error(`記事のパスではありません: ${file}`);
  const from = `/c/${match[1]}/${match[2]}/`;
  if (redirects.some((r) => r.from === from)) continue;
  redirects.push({
    from,
    to: `/c/${match[1]}/`,
    code: 301,
    reason: "公開のロールバック",
    date: new Date().toISOString().slice(0, 10),
  });
}

writeFileSync(PATH, `${JSON.stringify(redirects, null, 2)}\n`);
