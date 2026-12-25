import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkBodySafety,
  checkVerificationRecord,
  extractExternalUrls,
  extractGoSlugs,
  findDuplicateKeywords,
  hasPlainFrontmatter,
  isBrokenStatus,
} from "./lib/publish-gate.ts";
import { buildFirsthand } from "../src/ops/pricing.ts";

const now = new Date("2026-12-25T16:00:00Z"); // JST では 12-26
const record = (date: string) =>
  `確認元: 公式料金ページ・公式ヘルプ\n確認日: ${date}\n試算条件: 月商10万円、平均単価3,000円、決済はクレジットカードのみで計算しました。`;

describe("検証記録", () => {
  it("確認元・確認日・試算条件が揃えば通る", () => {
    assert.deepEqual(checkVerificationRecord(record("2026-12-26"), now), []);
    assert.deepEqual(checkVerificationRecord(record("2026年12月1日"), now), []);
  });
  it("未来日・実在しない日付を拒否する", () => {
    assert.match(checkVerificationRecord(record("2026-12-27"), now).join(), /未来/);
    assert.match(checkVerificationRecord(record("2026-02-31"), now).join(), /実在しない/);
  });
  it("体験談だけの記述を拒否する", () => {
    const text = "実際に使ってみたところ、とても使いやすく満足しました。".repeat(3);
    assert.equal(checkVerificationRecord(text, now).length, 4);
  });
  it("プログラムが作る firsthand は必ず通る", () => {
    const text = buildFirsthand([
      {
        planId: "p", seats: 1, monthlyMinor: 1000, annualTotalMinor: 12000, currency: "JPY",
        taxIncluded: true, asOf: "2026-12-20T00:00:00Z", sourceUrl: "https://example.com/pricing",
      },
    ]);
    assert.deepEqual(checkVerificationRecord(text, now), []);
  });
});

describe("記事の検査", () => {
  it("語順・全半角違いのキーワード重複を検出し、自分自身は除く", () => {
    const a = { id: "a", targetKeywords: ["BASE 手数料"] };
    assert.equal(findDuplicateKeywords(a, [a, { id: "b", targetKeywords: ["手数料 base"] }]).length, 1);
    assert.equal(findDuplicateKeywords(a, [a, { id: "b", targetKeywords: ["BASE 手数料 計算"] }]).length, 0);
  });
  it("実行可能な frontmatter と危険な HTML を拒否する", () => {
    assert.equal(hasPlainFrontmatter("---js\n{}\n---"), false);
    assert.equal(hasPlainFrontmatter("---\nid: a\n---"), true);
    assert.equal(checkBodySafety('<img src="x" onerror="a()">').length, 1);
    assert.equal(checkBodySafety("## 見出し\n<table><tr><td>1</td></tr></table>").length, 0);
  });
  it("URL と案件 slug を取り出す", () => {
    assert.deepEqual(extractExternalUrls("出典 https://example.com/a。次"), ["https://example.com/a"]);
    assert.deepEqual(extractGoSlugs("[x](/go/offer-a/) [y](/go/offer-a/)"), ["offer-a"]);
  });
  it("404 と接続失敗だけでなく 5xx も切れとみなし、bot 対策応答は除く", () => {
    assert.deepEqual([404, 0, 500, 200, 403].map(isBrokenStatus), [true, true, true, false, false]);
  });
});
