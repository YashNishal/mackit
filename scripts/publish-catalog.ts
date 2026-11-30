import { publishCatalog } from "@/lib/catalog/publish";

const { meta, skippedCurated } = await publishCatalog();
console.log(
  `Published ${meta.packageCount} packages (${meta.caskCount} apps, ${meta.formulaCount} CLI tools)`,
);
if (skippedCurated.length > 0) {
  console.log(`Skipped curated packages: ${skippedCurated.join(", ")}`);
}
