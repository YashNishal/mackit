import { fromCompactCatalog } from "@/lib/catalog/compact";
import { CATALOG_META_PUBLIC_PATH, CATALOG_PACKAGES_PREFIX } from "@/lib/catalog/paths";
import type { CatalogMeta, CatalogPackage, CompactCatalog } from "@/lib/catalog/types";

/**
 * Loads the full catalog in the browser. A page that was cached for a long time
 * can point at a version that has since been pruned, so a 404 falls back to
 * whichever version is current.
 */
export async function fetchCatalogPackages(url: string): Promise<CatalogPackage[]> {
  let response = await fetch(url);
  const prefixAt = url.lastIndexOf(CATALOG_PACKAGES_PREFIX);

  if (response.status === 404 && prefixAt >= 0) {
    const base = url.slice(0, prefixAt);
    const meta = await fetch(`${base}${CATALOG_META_PUBLIC_PATH}`, { cache: "no-cache" });
    if (meta.ok) {
      const { packagesFile } = (await meta.json()) as CatalogMeta;
      response = await fetch(`${base}${packagesFile}`);
    }
  }

  if (!response.ok) {
    throw new Error(`Catalog request failed: ${response.status}`);
  }
  return fromCompactCatalog((await response.json()) as CompactCatalog).packages;
}
