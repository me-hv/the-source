import { isLocalDataMode } from "@/lib/config/data-mode";
import type { ArchiveRepository } from "./types";
import { LocalArchiveRepository } from "./local-repository";
import { SupabaseArchiveRepository } from "./supabase-repository";

let localArchiveRepo: LocalArchiveRepository | null = null;
let supabaseArchiveRepo: SupabaseArchiveRepository | null = null;

export function getArchiveRepository(): ArchiveRepository {
  if (isLocalDataMode()) {
    if (!localArchiveRepo) {
      localArchiveRepo = new LocalArchiveRepository();
    }
    return localArchiveRepo;
  }

  if (!supabaseArchiveRepo) {
    supabaseArchiveRepo = new SupabaseArchiveRepository();
  }
  return supabaseArchiveRepo;
}

export type { ArchiveRepository } from "./types";
