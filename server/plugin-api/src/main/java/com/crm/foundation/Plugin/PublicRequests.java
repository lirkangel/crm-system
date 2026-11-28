package com.crm.foundation.Plugin;

/**
 * Request attributes Foundation sets on login-free plugin requests ({@code @PublicEndpoint}) before
 * the plugin's controller runs.
 */
public final class PublicRequests {

    /**
     * The client the request was rate-limited as, a {@code String}: the trusted proxy's {@code X-Client-IP}
     * (when it presents the matching secret) or else the remote address, IPv6 grouped by its /64 prefix.
     */
    public static final String CLIENT_KEY_ATTRIBUTE = "crm.public.clientKey";

    private PublicRequests() {
    }
}
