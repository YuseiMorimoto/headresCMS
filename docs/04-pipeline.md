# 04. 自動化パイプライン仕様

## 原則

**記事の追加・更新は、W7 の自動チェックを全て通過したら自動でマージ・公開する。**
サイト設定の変更、案件の追加、記事の削除・統合、`PUBLIC_INDEXABLE` の切替は対象外で、運営者が手動で反映する。

## ワークフロー一覧

| ID | ファイル | トリガ | 出力 |
|---|---|---|---|
| W1 | `deploy.yml` | push(main) / repository_dispatch | 本番デプロイ |
| W2 | `gsc-report.yml` | 毎週月曜 06:00 JST | リライト候補レポート（Issue） |
| W3 | （廃止） | — | AI下書き生成。課金を発生させないため削除した |
| W4 | `linkcheck.yml` | 毎週土曜 03:00 JST | リンク切れレポート（Issue） |
| W5 | `cannibalization.yml` | 毎月1日 | キーワード重複レポート（Issue） |
| W6 | `export.yml` | 毎週日曜 04:00 JST / 手動 | 全記事のMarkdownエクスポート（コミット） |
| W7 | `publish-articles.yml` | PR | 記事PRの自動検査・マージ・公開。失敗時は Issue |
| W8 | `rollback-article.yml` | 手動 | 自動公開した記事の取り消し |

## W1: deploy.yml

```yaml
name: deploy
on:
  push:
    branches: [main]
  repository_dispatch:
    types: [content-published]
jobs:
  deploy:
    runs-on: ubuntu-latest
    concurrency:
      group: deploy
      cancel-in-progress: true
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: '22.12'
          cache: npm
      - run: npm ci
      - run: npx astro check
      - run: npm run build
        env:
          MICROCMS_SERVICE_DOMAIN: ${{ secrets.MICROCMS_SERVICE_DOMAIN }}
          MICROCMS_API_KEY: ${{ secrets.MICROCMS_API_KEY }}
          PUBLIC_SITE_URL: ${{ vars.PUBLIC_SITE_URL }}
          PUBLIC_IMAGE_BASE: ${{ vars.PUBLIC_IMAGE_BASE }}
      - run: npx wrangler deploy
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

要件:
- `concurrency` で同時デプロイを防ぐ（CMSの連続更新でビルドが多重起動するため）
- microCMS の Webhook は `repository_dispatch` を叩く。**Webhook 署名を検証するプロキシ Worker を経由させる**（GitHub のトークンを microCMS の管理画面に直接置かない）
- ビルド失敗時は前回のデプロイを維持する（wrangler は成功時のみ反映されるので追加実装は不要）

## W2: gsc-report.yml

Search Console API から直近28日のデータを取得し、以下を抽出して Issue を作る。

| 分類 | 抽出条件 | アクション |
|---|---|---|
| あと一歩 | 平均掲載順位 11〜30位、表示回数 100以上 | 既存記事のリライト |
| CTR不足 | 平均掲載順位 1〜10位、CTR が順位別中央値の60%未満 | title / description の改善 |
| 未カバー | 表示はあるが対応記事がないクエリ | 新規記事の候補 |
| 下落 | 前28日比で順位が5以上下落 | 要調査 |

出力形式: 1 Issue に上位20件をチェックリストで列挙。ラベル `rewrite` / `new-article`。

**API の割当を考慮して1日1回以上は叩かない。** 取得結果は `data/gsc/{YYYY-MM-DD}.json` としてコミットし、前週比較の元データにする。

## W3: 廃止（AI下書き生成）

このリポジトリから AI API を呼び出さない方針にしたため、ワークフローと生成スクリプトを削除した。記事はサイトの外で作成する。

## W4: linkcheck.yml

- `lychee` で `dist/` 内の全リンクを検査
- **`/go/` は Worker 経由なので、KV の `url` を別途直接検査する**（`scripts/check-offers.ts`）
- 404 / 410 / ドメイン失効を検知したら Issue を作成し、該当 offerSlug を列挙
- 検知した案件は `active: false` に落とす作業を手動で行う（自動で落とさない）

## W5: cannibalization.yml

- 全記事の `targetKeywords` を突き合わせ、完全一致・部分一致の重複を検出
- GSC データで「同一クエリに対して複数URLが表示されている」ケースを抽出
- 統合候補として Issue 化

300記事規模ではこれが最も効く。100記事を超えたら必ず有効化する。

## W6: export.yml

`CONTENT_SOURCE=microcms` のときだけ動く。Git を正本にしている間は、公開チェックを通らない書き戻しになるため止める。

CMS へのロックインを解除するための保険。**Phase 1 で実装する**（後回しにしない）。

`scripts/export-content.ts` が CMS の全記事を取得し、`content/posts/{cluster}/{slug}.md` として書き出す。

出力形式は frontmatter + 本文の Markdown とし、**そのまま `CONTENT_SOURCE=local` でビルドできる状態**にする。

```md
---
id: example-slug
title: 記事タイトル
description: 説明文
cluster: example-a
articleType: comparison
isPillar: false
targetKeywords: ["キーワード1", "キーワード2"]
publishedAt: 2026-09-01T00:00:00Z
updatedAt: 2026-09-15T00:00:00Z
heroImage:
  url: https://img.example.com/xxx.webp
  width: 1200
  height: 630
  alt: 代替テキスト
offers:
  - slug: offer-a
    label: 公式サイトを見る
firsthand: |
  確認元: 公式料金ページ・公式ヘルプ
  確認日: 2026-09-15
  試算条件: 月商10万円、平均単価3,000円、クレジットカード決済のみ
noindex: false
---

本文（HTML から Markdown へ変換）
```

要件:

- リッチエディタの HTML を Markdown へ変換する（`turndown` 等）
- 変換で情報が落ちる要素（テーブル、カスタムブロック）は HTML のまま残す
- 差分があった場合のみコミットする
- **エクスポート結果でビルドが通ることを CI で検証する**（`CONTENT_SOURCE=local npm run build`）。ここまでやらないと保険として機能しない
- 画像は R2 にあるため、URL参照のまま。ファイルの複製はしない

このワークフローが緑である限り、CMS が停止しても `CONTENT_SOURCE=local` に切り替えるだけでサイトを維持できる。

## W7: publish-articles.yml

対象は `content/posts/` の追加・更新（と対応する `data/approvals/`）**だけ**を含む、同一リポジトリの PR。それ以外の変更が1つでも混ざれば公開せず Issue で知らせる。フォークからの PR は対象にしない。

| 条件 | 検査 |
|---|---|
| astro check / build | そのまま実行 |
| PR表記、案件リンクの `rel="sponsored nofollow noopener"`、アフィリエイト直リンクなし | `verify-content.ts` |
| `firsthand` に確認元（公式）・確認日・試算条件 | `publish-gate.ts` |
| 案件が `data/links.json` に存在 | `publish-gate.ts` |
| リンク切れなし | lychee（ページ内リンク）、`publish-gate.ts`（案件URL・出典URL）。401/403/429 は bot 対策とみなし切れに数えない |
| キーワード重複なし | `publish-gate.ts`。語順・全半角・空白の違いは同じとみなす。部分一致は止めず W5 で報告する |

- 検査中に main が進んだら、最新の main で検査し直す
- 本番の `CONTENT_SOURCE` が `local` でない間は、マージしても公開されないため止めて Issue で知らせる
- 公開履歴は squash コミットと `published/{日時}-pr{番号}` タグに残る
- 止め方: PR を Draft にする、`held` / `needs-fix` / `rejected` ラベルを付ける、Variables の `AUTO_PUBLISH` を `false` にする（全体停止）
- デプロイに失敗した場合は `deploy.yml` が Issue を作る。サイトは直前の状態のまま

## W8: rollback-article.yml

Actions の画面から実行する。PR 番号を空欄にすると直近の自動公開を戻す。記事の更新は前の版に戻り、新規記事は削除されてクラスタページへの301が `data/redirects.json` に入る。同じURLで出し直すときは、先にその301を消す PR をマージする。

## 通知

Issue 作成時に GitHub の通知で足りる。Slack 連携は必要になってから追加する。
デプロイ失敗は `deploy.yml` が Issue を作る。それ以外の失敗は GitHub の標準通知で検知する。外部通知は今回実装しない。

## 受け入れ条件

- [ ] W1 が push で発火し、5分以内にデプロイが完了する
- [ ] W1 が同時実行されない
- [ ] W2 が Issue を作成し、4分類が含まれている
- [ ] W4 が KV の遷移先URLも検査対象に含む
- [ ] W6 が全記事を Markdown として書き出す
- [ ] W6 の出力で `CONTENT_SOURCE=local npm run build` が成功する
- [ ] W7 が、記事の追加・更新だけの PR を全チェック通過後に公開する
- [ ] W7 が、チェック失敗時と対象外の変更を含む PR では公開せず Issue を作る
- [ ] W8 で直近の公開を取り消せる
