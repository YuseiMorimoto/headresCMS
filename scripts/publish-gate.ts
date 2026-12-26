/**
 * 自動公開ゲート（docs/04 W7）。変更された記事だけを引数で受け取り、公開条件を検査する。
 * 既存記事まで検査すると、無関係な記事の不備で公開が止まるため対象を絞っている。
 *
 *   tsx scripts/publish-gate.ts content/posts/{cluster}/{id}.md ...
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";
import { checkUrl, type LinkRecord } from "./check-offers.ts";
import { loadLocalPosts } from "./lib/load-posts.ts";
import {
  checkBodySafety,
  checkVerificationRecord,
  extractExternalUrls,
  extractGoSlugs,
  findDuplicateKeywords,
  hasPlainFrontmatter,
  isBrokenStatus,
} from "./lib/publish-gate.ts";

const ARTICLE_PATH_RE = /^content\/posts\/([a-z0-9-]+)\/([a-z0-9-]+)\.md$/;
const REPORT_PATH = join(process.cwd(), "publish-gate-report.md");

async function findBrokenLinks(urls: string[]): Promise<string[]> {
  const results = await Promise.all(
    urls.map(async (url) => {
      let result = await checkUrl(url);
      // 一時的な失敗で公開を止めないよう1回だけ再試行する
      if (isBrokenStatus(result.status)) result = await checkUrl(url);
      return isBrokenStatus(result.status)
        ? `リンク切れ: ${url}（${result.status || result.error}）`
        : null;
    }),
  );
  return results.filter((r) => r !== null);
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) throw new Error("検査する記事のパスを指定してください");

  const errors: string[] = [];
  const add = (file: string, messages: string[]) => {
    errors.push(...messages.map((m) => `${file}: ${m}`));
  };

  // loadLocalPosts が gray-matter を通す前に、全対象の frontmatter 形式を確かめる
  const plain = files.filter((file) => {
    const ok = ARTICLE_PATH_RE.test(file) && hasPlainFrontmatter(readFileSync(file, "utf-8"));
    if (!ok) add(file, ["パスまたは frontmatter の形式が不正です（先頭行は --- のみ）"]);
    return ok;
  });

  if (plain.length === files.length) {
    const posts = loadLocalPosts();
    const links = JSON.parse(readFileSync("data/links.json", "utf-8")) as LinkRecord[];

    for (const file of plain) {
      const [, cluster, id] = ARTICLE_PATH_RE.exec(file)!;
      const { data, content } = matter(readFileSync(file, "utf-8"));
      const post = posts.find((p) => p.filePath === join(process.cwd(), file))!;

      // id / cluster の変更は旧 URL の消滅（=削除・統合）になるため自動公開しない
      if (data.id !== id || data.cluster !== cluster) {
        add(file, ["id / cluster がファイルパスと一致しません"]);
      }
      if (posts.filter((p) => p.id === post.id).length > 1) add(file, ["id が他の記事と重複しています"]);
      // 同一タイトル・同一テーマの重複公開を防ぐ（2026-12-26に同一タイトル2本が公開された再発防止）
      const normalizeTitle = (t: string) => t.replace(/[\s　【】\[\]（）()｜|・:：!！?？]/g, "").toLowerCase();
      const dupTitle = posts.find(
        (p) => p.filePath !== post.filePath && normalizeTitle(p.title) === normalizeTitle(post.title),
      );
      if (dupTitle) add(file, [`タイトルが既存記事「${dupTitle.title}」と重複しています`]);

      add(file, checkVerificationRecord(post.firsthand, new Date()));
      add(file, checkBodySafety(content));
      add(file, findDuplicateKeywords(post, posts));

      const slugs = [...new Set([...post.offers.map((o) => o.slug), ...extractGoSlugs(content)])];
      const urls = extractExternalUrls(`${content}\n${post.firsthand}`);
      for (const slug of slugs) {
        const link = links.find((l) => l.slug === slug);
        if (!link) add(file, [`案件 "${slug}" が data/links.json にありません`]);
        else if (link.active) urls.push(link.url);
      }
      add(file, await findBrokenLinks(urls));
    }
  }

  writeFileSync(
    REPORT_PATH,
    errors.length > 0 ? `${errors.map((e) => `- ${e}`).join("\n")}\n` : "- 記事の検査: 問題なし\n",
  );
  if (errors.length > 0) {
    for (const e of errors) console.error(`✗ ${e}`);
    process.exit(1);
  }
  console.log(`✓ 自動公開ゲート: ${files.length} 記事 問題なし`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  writeFileSync(REPORT_PATH, `- 記事の検査を実行できませんでした: ${message}\n`);
  console.error(err);
  process.exit(1);
});
