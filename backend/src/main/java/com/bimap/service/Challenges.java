package com.bimap.service;

import module java.base;

import org.springframework.stereotype.Component;

@Component
class Challenges {

    static final Duration VALIDITY = Duration.ofMinutes(2);

    private static final int RANDOM_BYTES = 24;
    private static final int SIGNED_BYTES = RANDOM_BYTES + Long.BYTES;

    private final SecureRandom random = new SecureRandom();
    private final Map<ByteBuffer, Instant> used = new ConcurrentHashMap<>();
    private final SecretKeySpec key;
    private final Clock clock;

    Challenges(SecretKeySpec key, Clock clock) {
        this.key = key;
        this.clock = clock;
    }

    byte[] issue() {
        var nonce = new byte[RANDOM_BYTES];
        random.nextBytes(nonce);
        var signed = ByteBuffer.allocate(SIGNED_BYTES).put(nonce).putLong(clock.instant().plus(VALIDITY).getEpochSecond()).array();
        var signature = sign(signed);
        return ByteBuffer.allocate(signed.length + signature.length).put(signed).put(signature).array();
    }

    boolean isCurrent(byte[] challenge) {
        if (challenge.length <= SIGNED_BYTES) return false;
        var signed = Arrays.copyOf(challenge, SIGNED_BYTES);
        var genuine = MessageDigest.isEqual(sign(signed), Arrays.copyOfRange(challenge, SIGNED_BYTES, challenge.length));
        return genuine && clock.instant().getEpochSecond() <= expiry(signed);
    }

    boolean use(byte[] challenge) {
        var now = clock.instant();
        used.values().removeIf(expiry -> expiry.isBefore(now));
        return used.putIfAbsent(ByteBuffer.wrap(challenge.clone()), now.plus(VALIDITY)) == null;
    }

    private static long expiry(byte[] signed) {
        return ByteBuffer.wrap(signed).getLong(RANDOM_BYTES);
    }

    private byte[] sign(byte[] content) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(content);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
