import { createHash } from "node:crypto";
import { BUNDLES, CATEGORIES, curatedIds } from "@/data/categories";
import { packageId } from "@/lib/catalog/ids";
import { indexById, toCompactCatalog } from "@/lib/catalog/compact";
import {
  CATALOG_FEATURED_PUBLIC_PATH,
  CATALOG_META_PUBLIC_PATH,
  CATALOG_PACKAGES_PREFIX,
} from "@/lib/catalog/paths";
import { normalizeCask, normalizeFormula, sortPackages } from "@/lib/catalog/normalize";
import {
  assertCaskArray,
  assertFormulaArray,
  parseAnalyticsCounts,
} from "@/lib/catalog/schema";
import {
  CATALOG_VERSION,
  type CatalogFile,
  type CatalogMeta,
  type PackageId,
} from "@/lib/catalog/types";

const FORMULA_URL = "https://formulae.brew.sh/api/formula.json";
const CASK_URL = "https://formulae.brew.sh/api/cask.json";
// "On request" leaves out formulae that only arrived as a dependency.
const FORMULA_ANALYTICS_URL =
  "https://formulae.brew.sh/api/analytics/install-on-request/365d.json";
const CASK_ANALYTICS_URL =
  "https://formulae.brew.sh/api/analytics/cask-install/365d.json";

const MAX_MISSING_CURATED_RATIO = 0.25;

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }

  return response.json();
}

// Search ranking depends on these counts, so a feed that is missing or has
// changed shape aborts the build and leaves the last good catalog in place.
async function fetchAnalytics(url: string): Promise<Map<string, number>> {
  const counts = parseAnalyticsCounts(await fetchJson(url));
  if (counts.size === 0) {
    throw new Error(`No install counts found in ${url}. Did the format change?`);
  }
  return counts;
}

export async function buildCatalog(): Promise<{
  catalog: CatalogFile;
  meta: Omit<CatalogMeta, "packagesFile">;
  /** Curated ids absent from Homebrew, left out of this build. */
  skippedCurated: PackageId[];
}> {
  const [formulaJson, caskJson, formulaAnalytics, caskAnalytics] =
    await Promise.all([
      fetchJson(FORMULA_URL),
      fetchJson(CASK_URL),
      fetchAnalytics(FORMULA_ANALYTICS_URL),
      fetchAnalytics(CASK_ANALYTICS_URL),
    ]);

  const formulae = assertFormulaArray(formulaJson);
  const casks = assertCaskArray(caskJson);
  const generatedAt = new Date().toISOString();
  const packages = [];

  for (const formula of formulae) {
    const pkg = normalizeFormula(
      formula,
      formulaAnalytics.get(formula.name) ?? 0,
    );
    if (pkg) {
      packages.push(pkg);
    }
  }

  for (const cask of casks) {
    const pkg = normalizeCask(cask, caskAnalytics.get(cask.token) ?? 0);
    if (pkg) {
      packages.push(pkg);
    }
  }

  const catalog: CatalogFile = {
    version: CATALOG_VERSION,
    generatedAt,
    packages: sortPackages(packages),
  };

  // A curated app can drop out when Homebrew deprecates, disables, or renames
  // it. The UI skips missing ids, so publish without it rather than leaving
  // the whole catalog stale. A large share missing, or a whole category or
  // bundle emptied, points at a bad upstream payload, so those still abort
  // before any upload.
  const byId = indexById(catalog.packages);
  const curated = curatedIds();
  const skippedCurated = curated.filter((id) => !byId.has(id));
  if (skippedCurated.length > curated.length * MAX_MISSING_CURATED_RATIO) {
    throw new Error(
      `${skippedCurated.length} of ${curated.length} curated packages missing from Homebrew catalog: ${skippedCurated.join(", ")}`,
    );
  }

  const emptiedGroups = [...CATEGORIES, ...BUNDLES]
    .filter((group) =>
      group.apps.every((app) => !byId.has(packageId(app.kind, app.token))),
    )
    .map((group) => group.id);
  if (emptiedGroups.length > 0) {
    throw new Error(
      `Curated groups with no packages left in Homebrew catalog: ${emptiedGroups.join(", ")} (missing: ${skippedCurated.join(", ")})`,
    );
  }

  if (skippedCurated.length > 0) {
    // Error level so it shows under Vercel's error filter even though the
    // publish succeeds. Remove or replace these ids in data/categories.ts.
    console.error(
      `[catalog] Skipping curated packages missing from Homebrew catalog (deprecated, disabled, or renamed?): ${skippedCurated.join(", ")}`,
    );
  }

  const formulaCount = catalog.packages.filter((pkg) => pkg.kind === "formula")
    .length;
  const caskCount = catalog.packages.length - formulaCount;

  const meta: Omit<CatalogMeta, "packagesFile"> = {
    version: CATALOG_VERSION,
    generatedAt,
    formulaCount,
    caskCount,
    packageCount: catalog.packages.length,
    source: {
      formula: FORMULA_URL,
      cask: CASK_URL,
    },
  };

  return { catalog, meta, skippedCurated };
}

export interface CatalogOutputFile {
  path: string;
  contents: string;
  /** Content-hashed, so it can be cached forever. */
  immutable: boolean;
}

/**
 * Files published for the site, in upload order. The full catalog is stored
 * under a content hash so browsers cache it until it changes; `meta.json`
 * points at it and goes last. `featured.json` holds only curated packages so
 * server rendering stays under the 2MB Next.js data cache limit.
 */
export function serializeCatalog(
  catalog: CatalogFile,
  baseMeta: Omit<CatalogMeta, "packagesFile">,
): { files: CatalogOutputFile[]; meta: CatalogMeta } {
  const packagesJson = JSON.stringify(toCompactCatalog(catalog));
  const hash = createHash("sha256").update(packagesJson).digest("hex").slice(0, 16);
  const meta: CatalogMeta = {
    ...baseMeta,
    packagesFile: `${CATALOG_PACKAGES_PREFIX}${hash}.json`,
  };

  const curated = new Set<string>(curatedIds());
  const featured: CatalogFile = {
    ...catalog,
    packages: catalog.packages.filter((pkg) => curated.has(pkg.id)),
  };

  return {
    meta,
    files: [
      { path: meta.packagesFile, contents: packagesJson, immutable: true },
      {
        path: CATALOG_FEATURED_PUBLIC_PATH,
        contents: JSON.stringify(toCompactCatalog(featured)),
        immutable: false,
      },
      {
        path: CATALOG_META_PUBLIC_PATH,
        contents: `${JSON.stringify(meta, null, 2)}\n`,
        immutable: false,
      },
    ],
  };
}
