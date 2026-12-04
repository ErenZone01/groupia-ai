package sn.groupia.directsales.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.catalog.api.CatalogVariants;
import sn.groupia.directsales.api.DirectSalesAvailability;
import sn.groupia.media.api.PublicProductMediaQueries;
import sn.groupia.organization.api.OrganizationAccess;
import sn.groupia.organization.api.OrganizationAvailability;
import sn.groupia.organization.api.OrganizationPermission;
import sn.groupia.shared.api.ApiException;
import sn.groupia.subscription.api.SubscriptionEntitlements;

/** Direct sales are independent of groupings: no pseudo-campaign or implicit checkout. */
@Service
@Transactional(readOnly = true)
public class DirectStorefrontService implements DirectSalesAvailability {
    private final JdbcTemplate jdbc;
    private final CatalogVariants catalog;
    private final PublicProductMediaQueries media;
    private final OrganizationAccess access;
    private final OrganizationAvailability organizations;
    private final SubscriptionEntitlements entitlements;
    private final Clock clock;

    public DirectStorefrontService(
            JdbcTemplate jdbc,
            CatalogVariants catalog,
            PublicProductMediaQueries media,
            OrganizationAccess access,
            OrganizationAvailability organizations,
            SubscriptionEntitlements entitlements,
            Clock clock) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.media = media;
        this.access = access;
        this.organizations = organizations;
        this.entitlements = entitlements;
        this.clock = clock;
    }

    public record Offer(
            UUID id,
            UUID variantId,
            long priceXof,
            boolean published,
            long version,
            String productName,
            String description,
            Map<String, String> attributes,
            String saleUnit,
            boolean usable,
            String imageUrl,
            Long stockAvailable,
            long stockVersion,
            UUID productId,
            String publicationStatus,
            boolean archived,
            List<sn.groupia.media.api.dto.PublicProductImage> images) {}

    public record Storefront(
            UUID publicIdentifier, String displayName, String currency, List<Offer> offers) {}

    private record Store(UUID id, UUID organizationId, UUID publicIdentifier, String name) {}

    private record OfferRow(
            UUID id,
            UUID variantId,
            long price,
            boolean published,
            long version,
            Long stockAvailable,
            long stockVersion,
            Boolean wasPublished,
            boolean archived) {}

    private final org.springframework.jdbc.core.RowMapper<Store> storeMapper =
            (rs, rowNum) ->
                    new Store(
                            rs.getObject("id", UUID.class),
                            rs.getObject("organization_id", UUID.class),
                            rs.getObject("public_identifier", UUID.class),
                            rs.getString("display_name"));

    private final org.springframework.jdbc.core.RowMapper<OfferRow> offerMapper =
            (rs, rowNum) ->
                    new OfferRow(
                            rs.getObject("id", UUID.class),
                            rs.getObject("product_variant_id", UUID.class),
                            rs.getLong("price_xof"),
                            rs.getBoolean("published"),
                            rs.getLong("version"),
                            rs.getObject("stock_available", Long.class),
                            rs.getLong("stock_version"),
                            rs.getObject("was_published", Boolean.class),
                            rs.getBoolean("archived"));

    private List<Store> findByOrganization(UUID organizationId) {
        return jdbc.query(
                "select id, organization_id, public_identifier, display_name"
                        + " from direct_storefronts where organization_id = ?",
                storeMapper,
                organizationId);
    }

    @Override
    public boolean hasPublishedOffers(UUID organizationId) {
        var stores = findByOrganization(organizationId);
        return !stores.isEmpty()
                && organizations.isActive(organizationId)
                && !project(stores.getFirst(), true).offers().isEmpty();
    }

    public Storefront manager(UUID organizationId) {
        access.requirePermission(organizationId, OrganizationPermission.VIEW_CATALOG);
        var stores = findByOrganization(organizationId);
        return stores.isEmpty()
                ? new Storefront(null, null, "XOF", List.of())
                : project(stores.getFirst(), false);
    }

    @Transactional
    public Storefront setName(UUID organizationId, String rawName) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        String name = cleanName(rawName);
        Instant now = clock.instant();
        // The unique organization constraint enforces one stable public link per shop.
        jdbc.update(
                "insert into direct_storefronts"
                        + " (id,organization_id,public_identifier,display_name,created_at,updated_at)"
                        + " values (?,?,?,?,?,?)"
                        + " on conflict (organization_id) do update"
                        + " set display_name = excluded.display_name, updated_at = excluded.updated_at",
                UUID.randomUUID(),
                organizationId,
                UUID.randomUUID(),
                name,
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now));
        return manager(organizationId);
    }

    @Transactional
    public Storefront add(UUID organizationId, UUID variantId, long priceXof) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        requirePrice(priceXof);
        var store = requireStore(organizationId, true);
        var variant = catalog.findByIds(organizationId, Set.of(variantId)).get(variantId);
        if (variant == null || !variant.usable()) {
            throw new ApiException(
                    409, "DIRECT_PRODUCT_UNAVAILABLE", "Cette variante n'est pas disponible.");
        }
        // Serialize creations for a given store; cap and uniqueness stay correct concurrently.
        var count =
                jdbc.queryForObject(
                        "select count(*) from direct_offers where storefront_id = ?",
                        Integer.class,
                        store.id());
        if (count != null && count >= 100) {
            throw new ApiException(
                    409, "DIRECT_LIMIT_REACHED", "Maximum 100 offres de vente directe.");
        }
        var now = clock.instant();
        try {
            jdbc.update(
                    "insert into direct_offers"
                            + " (id,organization_id,storefront_id,product_variant_id,price_xof,"
                            + " published,version,created_at,updated_at)"
                            + " values (?,?,?,?,?,false,0,?,?)",
                    UUID.randomUUID(),
                    organizationId,
                    store.id(),
                    variantId,
                    priceXof,
                    java.sql.Timestamp.from(now),
                    java.sql.Timestamp.from(now));
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "DIRECT_OFFER_EXISTS", "Cette variante est déjà proposée.");
        }
        return manager(organizationId);
    }

    public enum StockMode {
        LIMITED,
        UNLIMITED
    }

    public record BatchOffer(UUID variantId, Long priceXof, StockMode stockMode, Long available) {}

    /**
     * One store lock and transaction for the entire batch, including its durable replay receipt.
     */
    @Transactional
    public Storefront addBatch(
            UUID organizationId, UUID requestId, List<BatchOffer> offers, boolean published) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        if (requestId == null || offers == null || offers.isEmpty() || offers.size() > 100)
            throw new ApiException(
                    400, "INVALID_DIRECT_BATCH", "Sélectionnez entre 1 et 100 variantes.");
        var ids = new HashSet<UUID>();
        for (var offer : offers) {
            if (offer == null
                    || offer.variantId() == null
                    || offer.priceXof() == null
                    || !ids.add(offer.variantId())
                    || offer.stockMode() == null)
                throw new ApiException(
                        400,
                        "INVALID_DIRECT_BATCH",
                        "Chaque variante doit être unique, avec un prix et un mode de stock.");
            requirePrice(offer.priceXof());
            if ((offer.stockMode() == StockMode.UNLIMITED && offer.available() != null)
                    || (offer.stockMode() == StockMode.LIMITED
                            && (offer.available() == null
                                    || offer.available() < 0
                                    || offer.available() > 1000000000L)))
                throw new ApiException(
                        400,
                        "INVALID_DIRECT_STOCK",
                        "Indiquez le stock disponible ou choisissez explicitement le stock illimité.");
        }
        var store = requireStore(organizationId, true);
        var fingerprint = batchFingerprint(offers, published);
        var receipts =
                jdbc.queryForList(
                        "select creation_request_fingerprint from direct_offers where organization_id=? and creation_request_id=?",
                        String.class,
                        organizationId,
                        requestId);
        if (!receipts.isEmpty()) {
            if (receipts.size() != offers.size()
                    || receipts.stream().anyMatch(value -> !fingerprint.equals(value)))
                throw new ApiException(
                        409,
                        "DIRECT_BATCH_KEY_REUSED",
                        "Cette demande a déjà été utilisée pour un autre lot.");
            return manager(organizationId);
        }
        if (published) entitlements.requireNewBusinessAllowed(organizationId);
        var variants = catalog.findByIds(organizationId, ids);
        if (!organizations.isActive(organizationId)
                || ids.stream()
                        .anyMatch(
                                id ->
                                        !Optional.ofNullable(variants.get(id))
                                                .map(
                                                        sn.groupia.catalog.api.dto
                                                                        .CatalogVariantView
                                                                ::usable)
                                                .orElse(false)))
            throw new ApiException(
                    409,
                    "DIRECT_PRODUCT_UNAVAILABLE",
                    "Une variante n'est plus disponible. Aucun ajout n'a été effectué.");
        var existing =
                jdbc.queryForList(
                        "select product_variant_id from direct_offers where storefront_id=?",
                        UUID.class,
                        store.id());
        if (existing.stream().anyMatch(ids::contains))
            throw new ApiException(
                    409,
                    "DIRECT_OFFER_EXISTS",
                    "Une variante est déjà proposée. Aucun ajout n'a été effectué.");
        if (existing.size() + offers.size() > 100)
            throw new ApiException(
                    409,
                    "DIRECT_LIMIT_REACHED",
                    "Maximum 100 offres de vente directe, archives comprises.");
        var now = java.sql.Timestamp.from(clock.instant());
        var rows =
                offers.stream()
                        .map(
                                offer ->
                                        new Object[] {
                                            UUID.randomUUID(),
                                            organizationId,
                                            store.id(),
                                            offer.variantId(),
                                            offer.priceXof(),
                                            published,
                                            published,
                                            offer.available(),
                                            requestId,
                                            fingerprint,
                                            now,
                                            now
                                        })
                        .toList();
        jdbc.batchUpdate(
                "insert into direct_offers (id,organization_id,storefront_id,product_variant_id,price_xof,"
                        + "published,was_published,stock_limit,creation_request_id,creation_request_fingerprint,created_at,updated_at)"
                        + " values (?,?,?,?,?,?,?,?,?,?,?,?)",
                rows);
        return manager(organizationId);
    }

    private String batchFingerprint(List<BatchOffer> offers, boolean published) {
        var canonical = new StringBuilder(Boolean.toString(published));
        offers.stream()
                .sorted(Comparator.comparing(BatchOffer::variantId))
                .forEach(
                        offer ->
                                canonical
                                        .append('|')
                                        .append(offer.variantId())
                                        .append(':')
                                        .append(offer.priceXof())
                                        .append(':')
                                        .append(offer.stockMode())
                                        .append(':')
                                        .append(offer.available()));
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(canonical.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    @Transactional
    public Storefront update(
            UUID organizationId, UUID offerId, long version, long priceXof, boolean published) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        requirePrice(priceXof);
        var store = requireStore(organizationId, true);
        var existing =
                jdbc.query(
                        "select id,product_variant_id,price_xof,published,version,stock_limit-stock_committed AS stock_available,stock_version,was_published,archived"
                                + " from direct_offers where storefront_id = ? and id = ?",
                        offerMapper,
                        store.id(),
                        offerId);
        if (existing.isEmpty()) {
            throw new ApiException(404, "DIRECT_OFFER_NOT_FOUND", "Offre introuvable.");
        }
        var offer = existing.getFirst();
        if (published) {
            if (offer.archived())
                throw new ApiException(
                        409, "DIRECT_OFFER_ARCHIVED", "Restaurez cette offre avant de la publier.");
            entitlements.requireNewBusinessAllowed(organizationId);
            if (!organizations.isActive(organizationId)
                    || !Optional.ofNullable(
                                    catalog.findByIds(organizationId, Set.of(offer.variantId()))
                                            .get(offer.variantId()))
                            .map(sn.groupia.catalog.api.dto.CatalogVariantView::usable)
                            .orElse(false)) {
                throw new ApiException(409, "DIRECT_PRODUCT_UNAVAILABLE", "Produit non publiable.");
            }
        }
        int updated =
                jdbc.update(
                        "update direct_offers set was_published=case when published or ? then true else was_published end, price_xof=?, published=?,version=version+1,"
                                + "updated_at=? where storefront_id=? and id=? and version=?",
                        published,
                        priceXof,
                        published,
                        java.sql.Timestamp.from(clock.instant()),
                        store.id(),
                        offerId,
                        version);
        if (updated != 1) {
            throw new ApiException(
                    409, "DIRECT_VERSION_CONFLICT", "Offre modifiée. Rechargez la page.");
        }
        return manager(organizationId);
    }

    @Transactional
    public Storefront stock(UUID organizationId, UUID offerId, long stockVersion, Long available) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        if (stockVersion < 0 || (available != null && (available < 0 || available > 1000000000L)))
            throw new ApiException(400, "INVALID_DIRECT_STOCK", "Quantité disponible invalide.");
        var store = requireStore(organizationId, true);
        var versions =
                jdbc.queryForList(
                        "select stock_version from direct_offers where storefront_id=? and id=?",
                        Long.class,
                        store.id(),
                        offerId);
        if (versions.isEmpty())
            throw new ApiException(404, "DIRECT_OFFER_NOT_FOUND", "Offre introuvable.");
        int changed =
                jdbc.update(
                        "update direct_offers set stock_limit=stock_committed+cast(? as bigint),"
                                + " stock_version=stock_version+1,updated_at=? where storefront_id=? and id=? and stock_version=?",
                        available,
                        java.sql.Timestamp.from(clock.instant()),
                        store.id(),
                        offerId,
                        stockVersion);
        if (changed != 1)
            throw new ApiException(
                    409,
                    "DIRECT_STOCK_CHANGED",
                    "Le stock a changé. Rechargez la page avant de le corriger.");
        return manager(organizationId);
    }

    public Storefront publicStore(UUID identifier) {
        var stores =
                jdbc.query(
                        "select id,organization_id,public_identifier,display_name"
                                + " from direct_storefronts where public_identifier = ?",
                        storeMapper,
                        identifier);
        if (stores.isEmpty() || !organizations.isActive(stores.getFirst().organizationId())) {
            throw unavailable();
        }
        var result = project(stores.getFirst(), true);
        if (result.offers().isEmpty()) throw unavailable();
        return result;
    }

    private Storefront project(Store store, boolean publicOnly) {
        var all =
                jdbc.query(
                        "select id,product_variant_id,price_xof,published,version,stock_limit-stock_committed AS stock_available,stock_version,was_published,archived"
                                + " from direct_offers where storefront_id = ?"
                                + (publicOnly ? " and published = true and archived = false" : "")
                                + " order by created_at desc, id limit 100",
                        offerMapper,
                        store.id());
        var ids = new HashSet<UUID>();
        all.forEach(o -> ids.add(o.variantId()));
        Map<UUID, sn.groupia.catalog.api.dto.CatalogCommercialSnapshot> snapshots =
                ids.isEmpty() ? Map.of() : catalog.commercialSnapshots(store.organizationId(), ids);
        var products = new HashSet<UUID>();
        snapshots.values().forEach(snapshot -> products.add(snapshot.productId()));
        Map<UUID, List<sn.groupia.media.api.dto.PublicProductImage>> images =
                products.isEmpty() ? Map.of() : media.readyImages(store.organizationId(), products);
        var views = new ArrayList<Offer>();
        for (var row : all) {
            var snapshot = snapshots.get(row.variantId());
            var variant = snapshot == null ? null : snapshot.variant();
            if (publicOnly && (variant == null || !variant.usable())) continue;
            var productImages =
                    snapshot == null
                            ? List.<sn.groupia.media.api.dto.PublicProductImage>of()
                            : images.getOrDefault(snapshot.productId(), List.of());
            String image = productImages.isEmpty() ? null : productImages.getFirst().displayUrl();
            views.add(
                    new Offer(
                            row.id(),
                            row.variantId(),
                            row.price(),
                            row.published(),
                            row.version(),
                            variant == null ? "Produit indisponible" : variant.productName(),
                            variant == null ? null : variant.productDescription(),
                            variant == null ? Map.of() : variant.attributes(),
                            variant == null ? null : variant.saleUnit(),
                            variant != null && variant.usable(),
                            image,
                            row.stockAvailable(),
                            row.stockVersion(),
                            snapshot == null ? null : snapshot.productId(),
                            publicationStatus(row),
                            row.archived(),
                            List.copyOf(productImages)));
        }
        return new Storefront(store.publicIdentifier(), store.name(), "XOF", List.copyOf(views));
    }

    private Store requireStore(UUID organizationId, boolean lock) {
        var stores =
                jdbc.query(
                        "select id,organization_id,public_identifier,display_name"
                                + " from direct_storefronts where organization_id = ?"
                                + (lock ? " for update" : ""),
                        storeMapper,
                        organizationId);
        if (stores.isEmpty()) {
            throw new ApiException(
                    409, "DIRECT_STORE_REQUIRED", "Créez d'abord votre boutique directe.");
        }
        return stores.getFirst();
    }

    private String publicationStatus(OfferRow offer) {
        if (offer.archived()) return "ARCHIVED";
        if (offer.published()) return "PUBLISHED";
        if (offer.wasPublished() == null) return "UNPUBLISHED";
        return offer.wasPublished() ? "HIDDEN" : "DRAFT";
    }

    @Transactional
    public Storefront archive(UUID organizationId, UUID offerId, long version, boolean archived) {
        access.requirePermission(organizationId, OrganizationPermission.MANAGE_CATALOG);
        var store = requireStore(organizationId, true);
        var existing =
                jdbc.queryForList(
                        "select archived from direct_offers where storefront_id=? and id=?",
                        Boolean.class,
                        store.id(),
                        offerId);
        if (existing.isEmpty())
            throw new ApiException(404, "DIRECT_OFFER_NOT_FOUND", "Offre introuvable.");
        if (existing.getFirst() == archived)
            throw new ApiException(
                    409,
                    "DIRECT_ARCHIVE_STATE_CONFLICT",
                    "L’état de cette offre a changé. Rechargez la page.");
        int changed =
                jdbc.update(
                        "update direct_offers set archived=?, was_published=case when published then true else was_published end, published=false, version=version+1, updated_at=? where storefront_id=? and id=? and version=?",
                        archived,
                        java.sql.Timestamp.from(clock.instant()),
                        store.id(),
                        offerId,
                        version);
        if (changed != 1)
            throw new ApiException(
                    409, "DIRECT_VERSION_CONFLICT", "Offre modifiée. Rechargez la page.");
        // No stock release, order mutation, refund or automatic republication.
        return manager(organizationId);
    }

    private String cleanName(String input) {
        if (input == null || input.isBlank()) {
            throw new ApiException(400, "INVALID_STORE_NAME", "Le nom est obligatoire.");
        }
        var value = input.strip();
        if (value.length() > 160 || value.codePoints().anyMatch(Character::isISOControl)) {
            throw new ApiException(400, "INVALID_STORE_NAME", "Nom de boutique invalide.");
        }
        return value;
    }

    private void requirePrice(long amount) {
        if (amount < 1 || amount > 999999999999L) {
            throw new ApiException(400, "INVALID_DIRECT_PRICE", "Prix XOF invalide.");
        }
    }

    private ApiException unavailable() {
        return new ApiException(404, "DIRECT_STORE_UNAVAILABLE", "Boutique indisponible.");
    }
}
