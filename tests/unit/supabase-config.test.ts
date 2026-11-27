// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getDataMode, getSupabaseConfig } from "@/lib/config/data-mode";

describe("Data Mode & Supabase Configuration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("defaults to 'supabase' when NEXT_PUBLIC_DATA_MODE is unset", () => {
    delete process.env.NEXT_PUBLIC_DATA_MODE;
    expect(getDataMode()).toBe("supabase");
  });

  it("returns 'local' when NEXT_PUBLIC_DATA_MODE=local in non-production", () => {
    process.env.NEXT_PUBLIC_DATA_MODE = "local";
    delete process.env.VERCEL_ENV;
    delete process.env.FLY_APP_NAME;
    expect(getDataMode()).toBe("local");
  });

  it("throws when NEXT_PUBLIC_DATA_MODE=local in production", () => {
    process.env.NEXT_PUBLIC_DATA_MODE = "local";
    process.env.VERCEL_ENV = "production";
    expect(() => getDataMode()).toThrow(/forbidden in production/i);
  });

  it("throws a clear error when Supabase URL or publishable key is missing", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    expect(() => getSupabaseConfig()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/
    );
  });

  it("throws when only NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    expect(() => getSupabaseConfig()).toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("returns validated config when both Supabase env vars are set", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_123";

    expect(getSupabaseConfig()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_123",
    });
  });
});
