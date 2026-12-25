/**
 * 記事の自動公開ゲートの判定ロジック（docs/04 W7）。
 * ファイル・ネットワークに触れない純粋関数だけを置き、テストで固定する。
 */
import { NG_PATTERNS } from "../../src/ops/review.ts";
import { hasUnsafeHtml } from "../../src/ops/sanitize.ts";

export type KeywordPost = { id: string; targetKeywords: string[] };

/** 日本時間の YYYY-MM-DD。CI は UTC で動くため、確認日の未来判定がずれないよう固定する */
export function todayInJst(now: Date): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function toIsoDate(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // 2026-02-31 のような実在しない日付は繰り上がって別の日になる
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** firsthand は「公式情報を確認して試算した検証記録」。確認元・確認日・試算条件を必須とする */
export function checkVerificationRecord(firsthand: string, now: Date): string[] {
  const errors: string[] = [];

  if (firsthand.trim().length < 50) errors.push("firsthand が50文字未満です");
  if (!firsthand.includes("公式")) {
    errors.push("firsthand に確認元（公式料金ページ・公式ヘルプ等）の記載がありません");
  }

  const dates = [
    ...firsthand.matchAll(/確認日\s*[:：]?\s*(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/g),
  ].map((m) => toIsoDate(m[1]!, m[2]!, m[3]!));
  if (dates.length === 0) {
    errors.push("firsthand に「確認日: YYYY-MM-DD」がありません");
  } else if (dates.some((d) => d === null)) {
    errors.push("firsthand の確認日に実在しない日付があります");
  } else if (dates.some((d) => d! > todayInJst(now))) {
    errors.push("firsthand の確認日が未来の日付です");
  }

  if (!/試算条件\s*[:：]\s*\S{2,}/.test(firsthand)) {
    errors.push("firsthand に「試算条件: …」がありません");
  }

  const experience = NG_PATTERNS.find((p) => p.code === "untried_experience");
  if (experience?.pattern.test(firsthand)) {
    errors.push("firsthand に使用体験の表現があります。検証記録として書いてください");
  }
  return errors;
}

/** gray-matter は `---js` などの指定でコードを実行するため、素の YAML 以外を読み込む前に弾く */
export function hasPlainFrontmatter(raw: string): boolean {
  return /^---\r?\n/.test(raw);
}

export function checkBodySafety(body: string): string[] {
  return hasUnsafeHtml(body) || /<[a-z][^>]*\son[a-z]+\s*=/i.test(body)
    ? ["本文に script / iframe / イベント属性などの危険な HTML があります"]
    : [];
}

/** 語順・全半角・空白の違いだけのキーワードは同じ検索意図とみなす */
export function normalizeKeyword(keyword: string): string {
  return keyword
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export function findDuplicateKeywords(post: KeywordPost, all: KeywordPost[]): string[] {
  const errors: string[] = [];
  for (const keyword of new Set(post.targetKeywords.map(normalizeKeyword))) {
    const others = all.filter(
      (p) => p.id !== post.id && p.targetKeywords.some((k) => normalizeKeyword(k) === keyword),
    );
    if (others.length > 0) {
      errors.push(`キーワード「${keyword}」が ${others.map((p) => p.id).join(", ")} と重複しています`);
    }
  }
  return errors;
}

export function extractGoSlugs(body: string): string[] {
  return [...new Set([...body.matchAll(/\/go\/([a-z0-9-]+)/g)].map((m) => m[1]!))];
}

export function extractExternalUrls(text: string): string[] {
  // 日本語の句読点・括弧が URL の直後に続くため、ASCII の URL 文字だけを拾う
  const urls = text.match(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&*+,;=%]+/g) ?? [];
  return [...new Set(urls.map((u) => u.replace(/[.,;:!?\]]+$/, "")))];
}

/** 401/403/429 は bot 対策の応答であることが多く、リンク切れとは断定できない */
export function isBrokenStatus(status: number): boolean {
  return !(status >= 200 && status < 400) && ![401, 403, 429].includes(status);
}
