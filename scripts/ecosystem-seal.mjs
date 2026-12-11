import { createCipheriv, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

function parseKey(value) {
  if (!value) throw new Error('ECO_ENCRYPTION_KEY is required.');
  const base64 = Buffer.from(value, 'base64url');
  if (base64.length === 32) return base64;
  const hex = Buffer.from(value, 'hex');
  if (hex.length === 32) return hex;
  throw new Error('ECO_ENCRYPTION_KEY must be a 32-byte base64url or hex value.');
}

const configText = await readFile('ecosystem.config.json', 'utf8');
const config = JSON.parse(configText);
const key = parseKey(process.env.ECO_ENCRYPTION_KEY);
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, iv);
const ciphertext = Buffer.concat([cipher.update(configText, 'utf8'), cipher.final()]);
const authTag = cipher.getAuthTag();

await writeFile(
  'ecosystem.sealed.json',
  `${JSON.stringify({
    algorithm: 'aes-256-gcm',
    repository: config.repository,
    iv: iv.toString('base64url'),
    authTag: authTag.toString('base64url'),
    ciphertext: ciphertext.toString('base64url'),
    encryptedAt: new Date().toISOString(),
  }, null, 2)}\n`,
);