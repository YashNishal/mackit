import type { Metadata } from "next";
import { SetupApp } from "@/components/setup/setup-app";
import { resolveBundles, resolveCategories } from "@/data/categories";
import { indexById } from "@/lib/catalog/compact";
import {
  loadCatalogMeta,
  loadFeaturedCatalog,
  loadInstallerMetaFromDisk,
} from "@/lib/catalog/load";
import { catalogUrl } from "@/lib/catalog/paths";
import { pageMetadata } from "@/lib/site";

// Same safety net as the home page; the weekly cron revalidates on publish.
export const revalidate = 86400;

export const metadata: Metadata = pageMetadata({
  title: "Help me choose",
  description:
    "Answer five quick questions about how you use your Mac, get apps that fit, and install them all with one command.",
  path: "/setup",
});

export default async function SetupPage() {
  const [catalog, meta, installer] = await Promise.all([
    loadFeaturedCatalog(),
    loadCatalogMeta(),
    loadInstallerMetaFromDisk(),
  ]);
  const packages = indexById(catalog.packages);

  return (
    <SetupApp
      featured={resolveCategories(packages)}
      bundles={resolveBundles(packages)}
      catalogUrl={catalogUrl(meta.packagesFile)}
      installer={installer}
    />
  );
}
