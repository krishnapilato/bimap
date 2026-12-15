import { createECDH, createHash, createPrivateKey } from 'node:crypto';

/** The site the tests run on. */
export const DOMAIN = 'localhost';

const sha256 = (text: string) => createHash('sha256').update(text).digest();

/**
 * The owner's passkey in the tests. Its key is worked out from a phrase, so the repository holds
 * no private key: the API gets `registration` as its configuration, Chrome gets the rest.
 */
function testPasskey() {
  const secret = sha256('BiMap end-to-end tests');
  const point = createECDH('prime256v1');
  point.setPrivateKey(secret);
  const x = point.getPublicKey().subarray(1, 33);
  const y = point.getPublicKey().subarray(33);
  const id = Buffer.from('bimap-e2e-owner');
  const jwk = { kty: 'EC', crv: 'P-256', d: secret.toString('base64url'), x: x.toString('base64url'), y: y.toString('base64url') };
  // Authenticator data as WebAuthn lays it out: the site, the flags (present, verified, with a key),
  // a counter, the authenticator's model, the id and the public key in COSE form.
  const registration = Buffer.concat([
    sha256(DOMAIN), Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), Buffer.from([0, id.length]), id,
    Buffer.from('a5010203262001215820', 'hex'), x, Buffer.from('225820', 'hex'), y,
  ]);
  return {
    credentialId: id.toString('base64'),
    privateKey: createPrivateKey({ key: jwk, format: 'jwk' }).export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    registration: registration.toString('base64url'),
  };
}

export const PASSKEY = testPasskey();
