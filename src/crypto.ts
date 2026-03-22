import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getKey(): Buffer {
  const keyEnv = process.env.MOOD_JOURNAL_ENCRYPT_KEY;
  if (!keyEnv) {
    // Generate a deterministic fallback key from a fixed seed for development
    // In production, always set MOOD_JOURNAL_ENCRYPT_KEY
    return crypto.scryptSync('default-dev-key-change-in-prod', 'salt', 32);
  }

  // Try hex first (64 chars = 32 bytes)
  if (/^[0-9a-fA-F]{64}$/.test(keyEnv)) {
    return Buffer.from(keyEnv, 'hex');
  }

  // Try base64 (44 chars = 32 bytes base64 encoded)
  const buf = Buffer.from(keyEnv, 'base64');
  if (buf.length === 32) {
    return buf;
  }

  // Derive key using scrypt if the value doesn't fit the expected formats
  return crypto.scryptSync(keyEnv, 'mood-journal-salt', 32);
}

export function encrypt(text: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv) as crypto.CipherGCM;
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Format: base64(iv + authTag + ciphertext)
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return combined.toString('base64');
}

export function decrypt(encoded: string): string {
  const key = getKey();
  const combined = Buffer.from(encoded, 'base64');
  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv) as crypto.DecipherGCM;
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
