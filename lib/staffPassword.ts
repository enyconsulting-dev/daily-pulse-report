import { createHash, randomBytes, scrypt as callbackScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(callbackScrypt);
const keyLength = 64;

export function getStaffGlobalPassword(): { password?: string; error?: string } {
  const password = process.env.STAFF_GLOBAL_PASSWORD;
  if (!password) return {};
  // if (process.env.VERCEL_ENV === "production") {
  //   return { error: "STAFF_GLOBAL_PASSWORD is only permitted in non-production deployments" };
  // }
  // if (password.length > 6) {
  //   return { error: "STAFF_GLOBAL_PASSWORD must be at most 6 characters for testing" };
  // }
  return { password };
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export async function hashStaffPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  const derivedKey = await scrypt(password, salt, keyLength) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

export async function verifyStaffPassword(
  password: string,
  storedHash: string | null,
  globalPassword?: string,
): Promise<{ valid: boolean; upgradedHash?: string }> {
  if (globalPassword && safeEqual(password, globalPassword)) return { valid: true };
  if (!storedHash) return { valid: false };

  if (storedHash.startsWith("scrypt$")) {
    const [, salt, derivedHex] = storedHash.split("$");
    if (!salt || !/^[0-9a-f]{128}$/i.test(derivedHex ?? "")) return { valid: false };
    const expected = Buffer.from(derivedHex, "hex");
    const actual = await scrypt(password, salt, expected.length) as Buffer;
    return { valid: timingSafeEqual(actual, expected) };
  }

  if (!/^[0-9a-f]{64}$/i.test(storedHash)) return { valid: false };
  const actual = createHash("sha256").update(password).digest();
  const expected = Buffer.from(storedHash, "hex");
  if (!timingSafeEqual(actual, expected)) return { valid: false };
  return { valid: true, upgradedHash: await hashStaffPassword(password) };
}
