import { gcm } from '@noble/ciphers/aes';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
globalThis.NYCSIM_VENDOR_CRYPTO = { gcm, pbkdf2, sha256 };
