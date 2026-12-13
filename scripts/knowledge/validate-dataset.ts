import path from "node:path";
import { loadAndValidateDataset } from "./datasetLoader.ts";

function main(): void {
  const args = new Set(process.argv.slice(2));
  const requireAllVerified = args.has("--require-all-verified");
  const jsonOutput = args.has("--json");
  const datasetDirArg = process.argv.find((a) => a.startsWith("--dir="));
  const baseDir = datasetDirArg
    ? path.resolve(process.cwd(), datasetDirArg.slice("--dir=".length))
    : path.resolve(process.cwd(), "data/knowledge/v1");

  const result = loadAndValidateDataset(baseDir, { requireAllVerified });
  const errors = result.issues.filter((i) => i.severity === "error");
  const warnings = result.issues.filter((i) => i.severity === "warning");

  if (jsonOutput) {
    console.log(
      JSON.stringify(
        {
          valid: errors.length === 0,
          milestone: result.manifest.milestone,
          datasetVersion: result.manifest.datasetVersion,
          stats: result.stats,
          errorCount: errors.length,
          warningCount: warnings.length,
          issues: result.issues,
        },
        null,
        2
      )
    );
  } else {
    console.log(
      `CyberNexus Dataset Validation (${result.manifest.milestone} v${result.manifest.datasetVersion})`
    );
    console.log(`Source directory: ${result.baseDir}`);
    console.log(
      `Totals: ${String(result.stats.domainCount)} domains | ${String(result.stats.conceptCount)} concepts (${String(result.stats.mainConceptCount)} main, ${String(result.stats.subConceptCount)} sub, max depth ${String(result.stats.maxDepth)}) | ${String(result.stats.relationshipCount)} relationships | ${String(result.stats.resourceCount)} resources (${String(result.stats.verifiedResourceCount)} verified, ${String(result.stats.needsReviewResourceCount)} needs_review, ${String(result.stats.unverifiedResourceCount)} unverified)`
    );

    if (warnings.length > 0) {
      console.warn(`\nWarnings (${String(warnings.length)}):`);
      for (const w of warnings.slice(0, 25)) {
        console.warn(`  [WARN] ${w.file} (${w.recordId}) [${w.code}]: ${w.message}`);
      }
      if (warnings.length > 25) {
        console.warn(`  ... and ${String(warnings.length - 25)} more warnings.`);
      }
    }

    if (errors.length > 0) {
      console.error(`\nValidation Errors (${String(errors.length)}):`);
      for (const err of errors) {
        console.error(`  [ERR] ${err.file} (${err.recordId}) [${err.code}]: ${err.message}`);
      }
    } else {
      console.log("\nValidation PASSED with 0 errors.");
    }
  }

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

main();
