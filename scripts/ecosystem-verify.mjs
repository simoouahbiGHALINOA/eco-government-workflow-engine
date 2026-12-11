import { createDecipheriv } from 'node:crypto';
import { readFile } from 'node:fs/promises';

function parseKey(value) {
  if (!value) throw new Error('ECO_ENCRYPTION_KEY is required.');
  const base64 = Buffer.from(value, 'base64url');
  if (base64.length === 32) return base64;
  const hex = Buffer.from(value, 'hex');
  if (hex.length === 32) return hex;
  throw new Error('ECO_ENCRYPTION_KEY must be a 32-byte base64url or hex value.');
}

const config = JSON.parse(await readFile('ecosystem.config.json', 'utf8'));
const sealed = JSON.parse(await readFile('ecosystem.sealed.json', 'utf8'));
if (sealed.algorithm !== 'aes-256-gcm') throw new Error('Unsupported sealed-config algorithm.');
if (sealed.repository !== config.repository) throw new Error('Sealed repository mismatch.');

const decipher = createDecipheriv('aes-256-gcm', parseKey(process.env.ECO_ENCRYPTION_KEY), Buffer.from(sealed.iv, 'base64url'));
decipher.setAuthTag(Buffer.from(sealed.authTag, 'base64url'));
const plaintext = Buffer.concat([
  decipher.update(Buffer.from(sealed.ciphertext, 'base64url')),
  decipher.final(),
]).toString('utf8');
const decrypted = JSON.parse(plaintext);
if (decrypted.repository !== config.repository) throw new Error('Decrypted repository mismatch.');
console.log(`Verified encrypted ecosystem configuration for ${config.repository}.`);