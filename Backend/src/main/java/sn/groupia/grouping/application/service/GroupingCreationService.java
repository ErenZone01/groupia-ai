package sn.groupia.grouping.application.service;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.grouping.api.dto.CampaignView;
import sn.groupia.organization.api.OrganizationAccess;
import sn.groupia.organization.api.OrganizationPermission;
import sn.groupia.shared.api.ApiException;
import sn.groupia.shipping.api.dto.ShippingTerms;
import tools.jackson.databind.ObjectMapper;

/** An immutable receipt recovers creation; replay never restores an old campaign state. */
@Service
public class GroupingCreationService {
    public record Intent(
            String title, String description, Instant closesAt, ShippingTerms shippingTerms) {}

    private record Receipt(UUID campaignId, String fingerprint) {}

    private final GroupingService grouping;
    private final OrganizationAccess access;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Clock clock;

    public GroupingCreationService(
            GroupingService grouping,
            OrganizationAccess access,
            JdbcTemplate jdbc,
            ObjectMapper json,
            Clock clock) {
        this.grouping = grouping;
        this.access = access;
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    @Transactional
    public CampaignView create(UUID organizationId, UUID requestId, Intent intent) {
        // Authorization is checked even for an existing receipt and before querying its existence.
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_GROUPINGS);
        if (requestId == null) return createNew(organizationId, intent);
        String fingerprint = fingerprint(intent);
        // Transaction-scoped PostgreSQL lock also serializes the first request, before a row
        // exists.
        // A hash collision only delays an unrelated creation; the receipt key remains exact.
        jdbc.query(
                "select pg_advisory_xact_lock(hashtextextended(?,0))",
                rs -> {},
                "groupia:grouping-create:" + organizationId + ":" + requestId);
        var receipts =
                jdbc.query(
                        "select campaign_id,request_fingerprint from grouping_creation_receipts where organization_id=? and request_id=?",
                        (rs, row) ->
                                new Receipt(
                                        rs.getObject("campaign_id", UUID.class),
                                        rs.getString("request_fingerprint")),
                        organizationId,
                        requestId);
        if (!receipts.isEmpty()) {
            var receipt = receipts.getFirst();
            if (!receipt.fingerprint().equals(fingerprint))
                throw new ApiException(
                        409,
                        "GROUPING_CREATION_KEY_REUSED",
                        "Cette demande de création existe avec un autre contenu. Reprenez le groupage enregistré.");
            return grouping.get(organizationId, receipt.campaignId());
        }
        // The entitlement gate remains in create(): a replay never starts new business.
        var campaign = createNew(organizationId, intent);
        jdbc.update(
                "insert into grouping_creation_receipts (organization_id,request_id,campaign_id,request_fingerprint,created_at) values (?,?,?,?,?)",
                organizationId,
                requestId,
                campaign.id(),
                fingerprint,
                Timestamp.from(clock.instant()));
        return campaign;
    }

    private CampaignView createNew(UUID organizationId, Intent intent) {
        return grouping.create(
                organizationId,
                intent.title(),
                intent.description(),
                intent.closesAt(),
                intent.shippingTerms());
    }

    private String fingerprint(Intent intent) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(json.writeValueAsBytes(intent)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 unavailable", impossible);
        }
    }
}
