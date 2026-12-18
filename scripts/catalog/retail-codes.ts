import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalRetailCode } from "../../shared/src/discovery.ts";
import { catalogBevId, CATALOG_DIR, type BevRow } from "./catalog.ts";

interface Mapping {
  slug: string;
  code: string;
  pack: string;
  source: string;
}

export function validateRetailCodes(rows: BevRow[], codes: Mapping[], migration: string): string[] {
  const slugs = new Set(rows.map((row) => row.slug));
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const { slug, code, pack, source } of codes) {
    if (!slugs.has(slug)) errors.push(`Unknown product ${slug}`);
    if (canonicalRetailCode(code) !== code || !code || seen.has(code)) errors.push(`Bad or repeated code ${code}`);
    if (!pack?.trim() || !/^https:\/\/[^/]+\/.+/.test(source)) errors.push(`Missing evidence for ${code}`);
    if (!migration.includes(`('${code}', '${catalogBevId(slug)}'::uuid)`)) errors.push(`Seed mismatch for ${code}`);
    seen.add(code);
  }
  const values = migration.match(/\('\d+', '[a-f0-9-]+'::uuid\)/g) ?? [];
  if (!codes.length || values.length !== codes.length) errors.push("Retail code count differs from seed");
  return errors;
}

export function checkRetailSeed(rows: BevRow[]): string[] {
  const codes = JSON.parse(readFileSync(join(CATALOG_DIR, "retail-codes-20261218.json"), "utf8"));
  const migration = readFileSync(
    new URL("../../supabase/migrations/20261218000300_catalog_quality.sql", import.meta.url),
    "utf8",
  );
  return validateRetailCodes(rows, codes, migration);
}
