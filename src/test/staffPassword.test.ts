import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getStaffGlobalPassword, hashStaffPassword, verifyStaffPassword } from "../../lib/staffPassword";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("staff password storage", () => {
  it("verifies a scrypt hash without accepting a different password", async () => {
    const storedHash = await hashStaffPassword("correct horse battery");

    await expect(verifyStaffPassword("correct horse battery", storedHash))
      .resolves.toEqual({ valid: true });
    await expect(verifyStaffPassword("incorrect password", storedHash))
      .resolves.toEqual({ valid: false });
  });

  it("upgrades a valid legacy SHA-256 hash to scrypt", async () => {
    const legacyHash = createHash("sha256").update("legacy-password").digest("hex");
    const verification = await verifyStaffPassword("legacy-password", legacyHash);

    expect(verification.valid).toBe(true);
    expect(verification.upgradedHash).toMatch(/^scrypt\$/);
    await expect(verifyStaffPassword("legacy-password", verification.upgradedHash ?? null))
      .resolves.toEqual({ valid: true });
  });

  it("rejects malformed or unsupported stored hashes", async () => {
    await expect(verifyStaffPassword("password", "scrypt$invalid$bad"))
      .resolves.toEqual({ valid: false });
    await expect(verifyStaffPassword("password", "unsupported"))
      .resolves.toEqual({ valid: false });
  });

  it("accepts a configured global password without a staff hash", async () => {
    const globalPassword = "T3st6!";
    vi.stubEnv("STAFF_GLOBAL_PASSWORD", globalPassword);
    vi.stubEnv("VERCEL_ENV", "preview");
    const config = getStaffGlobalPassword();

    expect(config.error).toBeUndefined();
    await expect(verifyStaffPassword(globalPassword, null, config.password))
      .resolves.toEqual({ valid: true });
    await expect(verifyStaffPassword("not-the-global-password", null, config.password))
      .resolves.toEqual({ valid: false });
  });

  it("rejects a global password longer than 6 characters", () => {
    vi.stubEnv("STAFF_GLOBAL_PASSWORD", "too-long");
    vi.stubEnv("VERCEL_ENV", "preview");

    expect(getStaffGlobalPassword()).toMatchObject({
      error: "STAFF_GLOBAL_PASSWORD must be at most 6 characters for testing",
    });
  });

  it("rejects the global password in Vercel Production", () => {
    vi.stubEnv("STAFF_GLOBAL_PASSWORD", "T3st6!");
    vi.stubEnv("VERCEL_ENV", "production");

    expect(getStaffGlobalPassword()).toMatchObject({
      error: "STAFF_GLOBAL_PASSWORD is only permitted in non-production deployments",
    });
  });
});
