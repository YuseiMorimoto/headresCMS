# 16. 記事の入稿ルール（記事作成ツール向け）

記事を作成・投稿するツール（muse など）と人が守る手順。公開の条件の詳細は [`docs/04` W7](04-pipeline.md)。

## 投稿の手順

1. `main` から新しいブランチを作る（このリポジトリ内。フォークからの PR は公開されない）
2. `content/posts/{cluster}/{id}.md` を追加または更新する。**記事以外のファイルは変更しない**
3. `main` 宛ての PR を作る。Draft にしない
4. チェックを全て通ると自動で公開される。失敗すると `[publish-gate]` の Issue に理由が出る。同じブランチを直して push すると再検査される

ツールが GitHub Actions の `GITHUB_TOKEN` で PR を作ると、チェックが起動しない。GitHub App か、このリポジトリだけに限定した fine-grained token（Contents と Pull requests の書き込み）を使う。

## 使えるクラスタ

| cluster | 内容 | ピラー記事の id |
|---|---|---|
| `pricing` | 料金・手数料比較 | `netshop-pricing-comparison` |

**クラスタの1本目は必ずピラー記事**（表の id、`isPillar: true`）。ピラーがない状態で他の記事を入れるとビルドが失敗する。クラスタの追加は設定変更なので自動公開の対象外（`src/config/clusters.ts`）。

## ファイルの形式

```md
---
id: netshop-pricing-comparison
title: 10〜60文字
description: 40〜120文字
cluster: pricing
articleType: comparison
isPillar: true
targetKeywords: ["ネットショップ 料金 比較"]
publishedAt: YYYY-MM-DDT00:00:00Z
updatedAt: YYYY-MM-DDT00:00:00Z
offers: []
firsthand: |
  確認元: 公式料金ページ、公式ヘルプ（ページ名）
  確認日: YYYY-MM-DD
  試算条件: 月商、平均単価、決済手段など
  試算結果と、そこから言えること
noindex: false
---

本文（Markdown。見出しは H2 から）
```

- `id` と `cluster` はファイルパスと一致させる。公開後は変えない
- `articleType` は `comparison` / `review` / `guide`。見出し構成は [`docs/05`](05-content-templates.md)
- `targetKeywords` は1〜3個。他の記事と同じキーワードは使えない

## 書いてはいけないこと

- 実際に確認していない確認日・料金・試算条件
- 使用体験を装った文章、創作した口コミ・事例
- アフィリエイトの遷移先URL。案件は `offers` に `data/links.json` の slug を書く。案件の追加は自動公開の対象外
- `script` / `iframe` / イベント属性を含む HTML
