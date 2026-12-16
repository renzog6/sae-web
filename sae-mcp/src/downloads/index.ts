import type { Config } from "../config.js";
import { createCleanup, type Cleanup } from "./cleanup.js";
import { LinkRegistry } from "./links.js";
import { DownloadStore } from "./store.js";

export interface Downloads {
  store: DownloadStore;
  links: LinkRegistry;
  cleanup: Cleanup;
  ttlMs: number;
  maxMb: number;
  publicUrl: string;
}

export function createDownloads(config: Config): Downloads {
  const ttlMs = config.SAE_DOWNLOAD_TTL_MIN * 60 * 1000;
  const store = new DownloadStore(config.SAE_DOWNLOAD_DIR, {
    file: parseInt(config.SAE_DOWNLOAD_FILE_MODE, 8),
    dir: parseInt(config.SAE_DOWNLOAD_DIR_MODE, 8),
  });
  const links = new LinkRegistry();
  const cleanup = createCleanup({ dir: store.dir, ttlMs, links });
  return { store, links, cleanup, ttlMs, maxMb: config.SAE_DOWNLOAD_MAX_MB, publicUrl: config.SAE_PUBLIC_URL };
}
