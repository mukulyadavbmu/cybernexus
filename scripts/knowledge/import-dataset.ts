import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types.ts";
import { loadLocalEnvFile } from "./envLoader.ts";
import { runDatasetImport } from "./importerEngine.ts";

function getArgValue(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

async function main(): Promise<void> {
  loadLocalEnvFile();

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  const adminEmail = (getArgValue("--email=") ?? process.env.CYBERNEXUS_ADMIN_EMAIL)?.trim();
  const adminPassword =
    getArgValue("--password=") ?? process.env.CYBERNEXUS_ADMIN_PASSWORD ?? undefined;

  if (!supabaseUrl || !publishableKey) {
    console.error(
      "Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (configure in .env.local or environment)."
    );
    process.exitCode = 1;
    return;
  }

  if (!adminEmail || !adminPassword) {
    console.error(
      "Missing administrator credentials. Set CYBERNEXUS_ADMIN_EMAIL and CYBERNEXUS_ADMIN_PASSWORD (never with VITE_ prefix) or pass --email=... --password=..."
    );
    process.exitCode = 1;
    return;
  }

  const dryRun = process.argv.includes("--dry-run");
  const jsonOut = process.argv.includes("--json");
  const domainSlug = getArgValue("--domain=");
  const waveRaw = getArgValue("--wave=");
  const wave =
    waveRaw === "m12.1" || waveRaw === "m12.2" || waveRaw === "m12.3" ? waveRaw : undefined;
  const dirArg = getArgValue("--dir=");
  const baseDir = dirArg ? path.resolve(process.cwd(), dirArg) : undefined;

  const client = createClient<Database>(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { error: signInError } = await client.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });
  if (signInError) {
    console.error(`Administrator authentication failed: ${signInError.message}`);
    process.exitCode = 1;
    return;
  }

  try {
    const report = await runDatasetImport(client, {
      baseDir,
      dryRun,
      domainSlug,
      wave,
    });

    if (jsonOut) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(
        `CyberNexus Dataset Import ${report.dryRun ? "[DRY-RUN]" : "[APPLIED]"} — ${report.milestone} v${report.datasetVersion}`
      );
      console.log(`Actor Admin ID: ${report.actorUserId}`);
      console.log(
        `Concepts: eval=${String(report.concepts.evaluated)} created=${String(report.concepts.created)} updated=${String(report.concepts.updated)} skipped=${String(report.concepts.skipped)} preserved=${String(report.concepts.conflictPreserved)} rejected=${String(report.concepts.rejected)}`
      );
      console.log(
        `Memberships: +${String(report.memberships.inserted)} skipped=${String(report.memberships.skipped)} | Aliases: +${String(report.aliases.inserted)} skipped=${String(report.aliases.skipped)}`
      );
      console.log(
        `Relationships: eval=${String(report.relationships.evaluated)} created=${String(report.relationships.created)} skipped=${String(report.relationships.skipped)} rejected=${String(report.relationships.rejected)}`
      );
      console.log(
        `Resources: eval=${String(report.resources.evaluated)} created=${String(report.resources.created)} updated=${String(report.resources.updated)} verified=${String(report.resources.verified)} needs_review=${String(report.resources.needsReview)} skipped=${String(report.resources.skipped)} preserved=${String(report.resources.conflictPreserved)} rejected=${String(report.resources.rejected)}`
      );
      console.log(
        `Concept-Resources: upserted=${String(report.conceptResources.upserted)} skipped=${String(report.conceptResources.skipped)} rejected=${String(report.conceptResources.rejected)}`
      );

      if (report.conflicts.length > 0) {
        console.warn(`\nPreserved Conflicts (${String(report.conflicts.length)}):`);
        for (const c of report.conflicts) {
          console.warn(`  [PRESERVED] ${c.entityType} '${c.slug}' (${c.existingId}): ${c.reason}`);
        }
      }
      if (report.failures.length > 0) {
        console.error(`\nFailures (${String(report.failures.length)}):`);
        for (const f of report.failures) {
          console.error(`  [FAILED] ${f.entityType} '${f.slug}' at ${f.stage}: ${f.reason}`);
          console.error(`           Recovery: ${f.recoveryHint}`);
        }
      }
    }

    if (report.failures.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await client.auth.signOut().catch(() => undefined);
  }
}

void main();
