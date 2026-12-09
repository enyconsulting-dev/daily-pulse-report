import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashStaffPassword, verifyStaffPassword } from "../../lib/staffPassword";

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
});
