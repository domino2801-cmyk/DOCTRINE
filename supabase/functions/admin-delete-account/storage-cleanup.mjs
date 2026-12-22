export const ACCOUNT_STORAGE_BUCKETS = Object.freeze([
  "anc-submissions",
  "candidate-fiches",
  "doctrine-candidate-cv",
  "guide-document-proposals"
]);

const PAGE_SIZE = 1000;
const REMOVE_BATCH_SIZE = 1000;

function assertSafeSegment(value) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value === "." ||
    value === ".." ||
    value.includes("/") ||
    value.includes("\\")
  ) {
    throw new Error("Unsafe Storage path segment.");
  }
  return value;
}

function isFile(entry) {
  return Boolean(entry?.id || entry?.metadata);
}

/**
 * Lists only objects below the exact UUID folder. It never lists a bucket root
 * and never constructs a path from an email, pseudo, or client-supplied path.
 */
export async function collectAccountStoragePaths(storage, bucket, userId) {
  const root = assertSafeSegment(userId);
  const paths = new Set();
  const visitedFolders = new Set();

  async function walk(folder) {
    if (visitedFolders.has(folder)) return;
    visitedFolders.add(folder);

    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await storage
        .from(bucket)
        .list(folder, {
          limit: PAGE_SIZE,
          offset,
          sortBy: { column: "name", order: "asc" }
        });

      if (error) {
        throw new Error(`Storage listing failed for ${bucket}/${folder}: ${error.message || "unknown error"}`);
      }

      const entries = Array.isArray(data) ? data : [];
      for (const entry of entries) {
        const name = assertSafeSegment(entry?.name);
        const objectPath = `${folder}/${name}`;

        if (isFile(entry)) {
          paths.add(objectPath);
        } else {
          await walk(objectPath);
        }
      }

      if (entries.length < PAGE_SIZE) break;
    }
  }

  await walk(root);
  return [...paths].sort();
}

/**
 * Deletes through the official Storage API in supported batches. All paths
 * are collected before the first deletion so listing errors cannot cause a
 * partially discovered cleanup.
 */
export async function removeAccountStorageObjects(storage, userId, buckets = ACCOUNT_STORAGE_BUCKETS) {
  const plan = [];

  // Validate and enumerate every bucket before deleting anything. If any
  // listing fails, the account's Storage objects remain untouched.
  for (const bucket of buckets) {
    if (!ACCOUNT_STORAGE_BUCKETS.includes(bucket)) {
      throw new Error(`Storage bucket is not allowlisted: ${bucket}`);
    }
    plan.push({
      bucket,
      paths: await collectAccountStoragePaths(storage, bucket, userId)
    });
  }

  const results = [];
  let totalRemoved = 0;

  for (const item of plan) {
    let removed = 0;
    for (let index = 0; index < item.paths.length; index += REMOVE_BATCH_SIZE) {
      const batch = item.paths.slice(index, index + REMOVE_BATCH_SIZE);
      const { error } = await storage.from(item.bucket).remove(batch);
      if (error) {
        throw new Error(`Storage removal failed for ${item.bucket}: ${error.message || "unknown error"}`);
      }
      removed += batch.length;
      totalRemoved += batch.length;
    }
    results.push({ bucket: item.bucket, removed });
  }

  return { complete: true, removed: totalRemoved, buckets: results };
}
