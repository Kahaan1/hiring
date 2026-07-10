import crypto from "node:crypto";

/**
 * AES-256-GCM encryption for board credentials at rest.
 *
 * The key comes from CREDENTIALS_ENC_KEY (any string; we SHA-256 it to a 32-byte
 * key so operators can use a passphrase or a base64 key). Ciphertext, nonce and
 * auth tag are stored separately (see board_credentials). The database never
 * sees plaintext, and the key lives only in the server/worker environment.
 */

export interface Encrypted {
  ciphertext: string; // base64
  nonce: string; // base64 (12-byte IV)
  authTag: string; // base64
}

function key(): Buffer {
  const secret = process.env.CREDENTIALS_ENC_KEY;
  if (!secret) {
    throw new Error("CREDENTIALS_ENC_KEY is not set — required to store board credentials.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSecret(plaintext: string): Encrypted {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    ciphertext: enc.toString("base64"),
    nonce: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptSecret(payload: Encrypted): string {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(payload.nonce, "base64"),
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, "base64"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}

/** True when a credential-encryption key is configured. */
export function hasEncryptionKey(): boolean {
  return Boolean(process.env.CREDENTIALS_ENC_KEY);
}
