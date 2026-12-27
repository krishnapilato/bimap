package com.bimap.service;

import module java.base;

import com.webauthn4j.WebAuthnManager;
import com.webauthn4j.converter.AuthenticatorDataConverter;
import com.webauthn4j.converter.util.ObjectConverter;
import com.webauthn4j.credential.CredentialRecord;
import com.webauthn4j.credential.CredentialRecordImpl;
import com.webauthn4j.data.AuthenticationParameters;
import com.webauthn4j.data.attestation.statement.NoneAttestationStatement;
import com.webauthn4j.data.client.Origin;
import com.webauthn4j.data.extension.authenticator.RegistrationExtensionAuthenticatorOutput;
import com.webauthn4j.server.ServerProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;

@Service
public class PasskeyService {

    private static final Base64.Encoder BASE64 = Base64.getUrlEncoder().withoutPadding();

    private final WebAuthnManager webAuthn = WebAuthnManager.createNonStrictWebAuthnManager();
    private final Challenges challenges;
    private final String domain;
    private final Set<Origin> origins;
    private final Map<ByteBuffer, CredentialRecord> passkeys;

    public PasskeyService(Challenges challenges, @Value("${app.owner.domain}") String domain,
                          @Value("${app.frontend-url}") Set<String> origins, @Value("${app.owner.passkeys}") List<String> passkeys) {
        this.challenges = challenges;
        this.domain = domain;
        origins.forEach(origin -> check(origin, domain));
        this.origins = origins.stream().map(Origin::new).collect(Collectors.toUnmodifiableSet());
        this.passkeys = passkeys.stream().map(PasskeyService::read)
                .collect(Collectors.toUnmodifiableMap(passkey -> ByteBuffer.wrap(passkey.getAttestedCredentialData().getCredentialId()), Function.identity()));
    }

    public record Options(String challenge, String rpId, long timeout, String userVerification) { }

    public Options options() {
        return new Options(BASE64.encodeToString(challenges.issue()), domain, Challenges.VALIDITY.toMillis(), "required");
    }

    @SuppressWarnings("PMD.AvoidCatchingGenericException")
    public void verify(String response) {
        try {
            var answer = webAuthn.parseAuthenticationResponseJSON(response);
            var id = answer.getCredentialId();
            var passkey = id == null ? null : passkeys.get(ByteBuffer.wrap(id));
            var client = answer.getCollectedClientData();
            if (passkey == null || client == null || !challenges.isCurrent(client.getChallenge().getValue())) throw refused(null);
            var server = ServerProperty.builder().origins(origins).rpId(domain).challenge(client.getChallenge()).build();
            webAuthn.verify(answer, new AuthenticationParameters(server, passkey, null, true, true));
            if (!challenges.use(client.getChallenge().getValue())) throw refused(null);
        } catch (RuntimeException exception) {
            throw refused(exception);
        }
    }

    static void check(String origin, String domain) {
        var address = URI.create(origin);
        var host = Objects.requireNonNullElse(address.getHost(), "");
        var secure = "https".equals(address.getScheme()) || "http".equals(address.getScheme()) && "localhost".equals(host);
        var bare = origin.equals(address.getScheme() + "://" + address.getAuthority()) && address.getUserInfo() == null;
        if (!secure || !bare || !host.equals(domain) && !host.endsWith("." + domain)) {
            throw new IllegalStateException("app.frontend-url must hold only HTTPS origins of app.owner.domain (%s), not %s.".formatted(domain, origin));
        }
    }

    private static CredentialRecord read(String text) {
        var data = new AuthenticatorDataConverter(new ObjectConverter())
                .<RegistrationExtensionAuthenticatorOutput>convert(Base64.getUrlDecoder().decode(text.strip()));
        var credential = Objects.requireNonNull(data.getAttestedCredentialData(), "A passkey in app.owner.passkeys has no public key.");
        return new CredentialRecordImpl(new NoneAttestationStatement(), data.isFlagUV(), data.isFlagBE(), data.isFlagBS(), 0, credential,
                data.getExtensions(), null, null, null);
    }

    private static BadCredentialsException refused(Exception cause) {
        return new BadCredentialsException("The passkey was not accepted.", cause);
    }
}
