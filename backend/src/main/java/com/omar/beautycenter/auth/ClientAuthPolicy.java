package com.omar.beautycenter.auth;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class ClientAuthPolicy implements PasswordEncoder {
    private static final String LONG = "{bcrypt-sha256}";
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(12);
    private final boolean offline;

    public ClientAuthPolicy(Environment env) {
        offline = env.matchesProfiles("prod-local & !demo") &&
                env.getProperty("app.security.offline-password-policy", Boolean.class, false);
    }
    public boolean offline() { return offline; }
    private static String digest(byte[] bytes) {
        try {
            return Base64.getEncoder().encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
    public String encode(CharSequence raw) {
        byte[] bytes = raw.toString().getBytes(StandardCharsets.UTF_8);
        return offline && bytes.length > 72 ? LONG + bcrypt.encode(digest(bytes)) : bcrypt.encode(raw);
    }
    public boolean matches(CharSequence raw, String hash) {
        byte[] bytes = raw.toString().getBytes(StandardCharsets.UTF_8);
        if (offline && hash.startsWith(LONG)) return bcrypt.matches(digest(bytes), hash.substring(LONG.length()));
        return bytes.length <= 72 && bcrypt.matches(raw, hash);
    }
}
