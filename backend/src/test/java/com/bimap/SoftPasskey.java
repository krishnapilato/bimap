package com.bimap;

import module java.base;

import java.security.Signature;

final class SoftPasskey {

    static final int PRESENT = 0x01;
    static final int VERIFIED = 0x04;

    private static final int HAS_KEY = 0x40;
    private static final Base64.Encoder BASE64 = Base64.getUrlEncoder().withoutPadding();

    private final byte[] id = "owner-passkey-1".getBytes(StandardCharsets.UTF_8);
    private final KeyPair keys;

    SoftPasskey() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"));
            keys = generator.generateKeyPair();
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException(exception);
        }
    }

    String registration() {
        var point = ((ECPublicKey) keys.getPublic()).getW();
        var key = concat(HexFormat.of().parseHex("a5010203262001215820"), coordinate(point.getAffineX()),
                HexFormat.of().parseHex("225820"), coordinate(point.getAffineY()));
        return BASE64.encodeToString(concat(authenticatorData("localhost", PRESENT | VERIFIED | HAS_KEY), new byte[16],
                ByteBuffer.allocate(Short.BYTES).putShort((short) id.length).array(), id, key));
    }

    String answer(String challenge, String origin, String domain, int flags) throws GeneralSecurityException {
        var client = """
                {"type":"webauthn.get","challenge":"%s","origin":"%s","crossOrigin":false}""".formatted(challenge, origin).getBytes(StandardCharsets.UTF_8);
        var data = authenticatorData(domain, flags);
        var signer = Signature.getInstance("SHA256withECDSA");
        signer.initSign(keys.getPrivate());
        signer.update(concat(data, sha256(client)));
        return """
                {"id":"%1$s","rawId":"%1$s","type":"public-key","clientExtensionResults":{},
                 "response":{"clientDataJSON":"%2$s","authenticatorData":"%3$s","signature":"%4$s"}}"""
                .formatted(BASE64.encodeToString(id), BASE64.encodeToString(client), BASE64.encodeToString(data), BASE64.encodeToString(signer.sign()));
    }

    private static byte[] authenticatorData(String domain, int flags) {
        return concat(sha256(domain.getBytes(StandardCharsets.UTF_8)), new byte[]{(byte) flags}, new byte[Integer.BYTES]);
    }

    private static byte[] coordinate(BigInteger value) {
        var bytes = value.toByteArray();
        var padded = new byte[32];
        var length = Math.min(bytes.length, padded.length);
        System.arraycopy(bytes, bytes.length - length, padded, padded.length - length, length);
        return padded;
    }

    private static byte[] sha256(byte[] content) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(content);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static byte[] concat(byte[]... parts) {
        var all = new ByteArrayOutputStream();
        for (var part : parts) all.writeBytes(part);
        return all.toByteArray();
    }
}
