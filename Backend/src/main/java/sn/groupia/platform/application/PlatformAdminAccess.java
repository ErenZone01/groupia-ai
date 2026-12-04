package sn.groupia.platform.application;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import sn.groupia.platform.api.PlatformViews;
import sn.groupia.shared.api.ApiException;
import sn.groupia.shared.api.PlatformCurrentActor;

/** Rechecks a revocable grant on every request. Audit/limits commit before the read snapshot. */
@Component
public class PlatformAdminAccess {
    private final JdbcTemplate jdbc;
    private final PlatformCurrentActor actor;
    private final Clock clock;
    private final boolean enabled;
    private final boolean production;

    public PlatformAdminAccess(
            JdbcTemplate jdbc,
            PlatformCurrentActor actor,
            Clock clock,
            Environment environment,
            @Value("${groupia.platform.admin.enabled:false}") boolean enabled,
            @Value("${groupia.security.production:false}") boolean production) {
        this.jdbc = jdbc;
        this.actor = actor;
        this.clock = clock;
        this.enabled = enabled;
        this.production = production || environment.acceptsProfiles(Profiles.of("prod"));
    }

    public PlatformViews.Access access() {
        var user = actor.requireActiveUserId();
        return new PlatformViews.Access(granted(user) && mfaSatisfied(), production);
    }

    public void require(String action, UUID target) {
        var user = actor.requireActiveUserId();
        if (!granted(user) || !mfaSatisfied()) {
            audit(user, action, target, "DENIED");
            throw new ApiException(
                    403, "PLATFORM_ADMIN_FORBIDDEN", "Accès réservé à l’administration autorisée.");
        }
        var now = clock.instant();
        var attempts =
                jdbc.queryForObject(
                        """
                INSERT INTO platform_admin_read_limits(actor_id,window_start,attempts) VALUES (?,?,1)
                ON CONFLICT(actor_id) DO UPDATE SET
                  attempts=CASE WHEN platform_admin_read_limits.window_start=excluded.window_start
                    THEN platform_admin_read_limits.attempts+1 ELSE 1 END,
                  window_start=excluded.window_start RETURNING attempts
                """,
                        Integer.class,
                        user,
                        Timestamp.from(now.truncatedTo(ChronoUnit.MINUTES)));
        if (attempts != null && attempts > 120) {
            audit(user, action, target, "RATE_LIMITED");
            throw new ApiException(
                    429,
                    "PLATFORM_READ_LIMIT",
                    "Trop de consultations. Réessayez dans une minute.");
        }
        audit(user, action, target, "ALLOWED");
    }

    private boolean granted(UUID user) {
        return enabled
                && Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                """
                SELECT EXISTS(SELECT 1 FROM platform_admin_grants
                  WHERE user_id=? AND permission='PLATFORM_READ' AND revoked_at IS NULL AND granted_at<=?)
                """,
                                Boolean.class,
                                user,
                                Timestamp.from(clock.instant())));
    }

    private boolean mfaSatisfied() {
        if (!production) return true;
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken jwt)) return false;
        // Only server-signed claims count. The current login flow does not issue MFA claims:
        // production supervision therefore remains closed until MFA is integrated and tested.
        List<String> methods = jwt.getToken().getClaimAsStringList("amr");
        Instant authenticatedAt = jwt.getToken().getClaimAsInstant("auth_time");
        var now = clock.instant();
        return methods != null
                && methods.contains("mfa")
                && authenticatedAt != null
                && !authenticatedAt.isAfter(now)
                && authenticatedAt.isAfter(now.minusSeconds(900));
    }

    private void audit(UUID user, String action, UUID target, String outcome) {
        jdbc.update(
                """
                INSERT INTO platform_admin_read_audit(id,actor_id,action,target_id,outcome,recorded_at)
                VALUES (?,?,?,?,?,?)
                """,
                UUID.randomUUID(),
                user,
                action,
                target,
                outcome,
                Timestamp.from(clock.instant()));
    }
}
