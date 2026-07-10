import { describe, it, expect, beforeAll } from "vitest";
import { encryptSecret, decryptSecret, hasEncryptionKey } from "./crypto";

beforeAll(() => {
  process.env.CREDENTIALS_ENC_KEY = "test-key-please-change";
});

describe("credential encryption", () => {
  it("round-trips a secret", () => {
    const enc = encryptSecret("hunter2");
    expect(enc.ciphertext).not.toContain("hunter2");
    expect(decryptSecret(enc)).toBe("hunter2");
  });

  it("produces a unique nonce each time", () => {
    const a = encryptSecret("same");
    const b = encryptSecret("same");
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it("fails to decrypt if the auth tag is tampered", () => {
    const enc = encryptSecret("secret");
    expect(() => decryptSecret({ ...enc, authTag: Buffer.from("0".repeat(16)).toString("base64") })).toThrow();
  });

  it("reports key presence", () => {
    expect(hasEncryptionKey()).toBe(true);
  });
});
