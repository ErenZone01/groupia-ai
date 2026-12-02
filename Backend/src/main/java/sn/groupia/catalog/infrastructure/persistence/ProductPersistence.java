package sn.groupia.catalog.infrastructure.persistence;

import java.util.*;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.*;
import org.springframework.data.domain.*;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import sn.groupia.catalog.domain.model.*;
import sn.groupia.catalog.domain.repository.Products;
import sn.groupia.shared.api.ApiException;

@Repository
class ProductPersistence implements Products {
    private final JpaProductRepository repository;
    private final NamedParameterJdbcTemplate jdbc;

    ProductPersistence(JpaProductRepository repository, NamedParameterJdbcTemplate jdbc) {
        this.repository = repository;
        this.jdbc = jdbc;
    }

    @Override
    public SearchResults search(
            UUID organizationId,
            ProductStatus status,
            String query,
            CatalogSort sort,
            int page,
            int size) {
        // Parameters are literal text, including % and _. Pagination happens before fetching
        // variants.
        String matching =
                """
                from products p where p.organization_id = :organizationId
                and (:query = '' or position(lower(:query) in lower(p.name)) > 0
                    or position(lower(:query) in lower(coalesce(p.description, ''))) > 0
                    or exists (select 1 from product_variants v
                        where v.organization_id = p.organization_id and v.product_id = p.id
                        and (position(lower(:query) in lower(coalesce(v.sku, ''))) > 0
                            or exists (select 1 from jsonb_each_text(v.attributes) a
                                where position(lower(:query) in lower(a.value)) > 0))))
                """;
        var parameters =
                new MapSqlParameterSource("organizationId", organizationId)
                        .addValue("query", query)
                        .addValue("size", size)
                        .addValue("offset", (long) page * size);
        var counts =
                jdbc.queryForObject(
                        "select count(*), count(*) filter (where p.status = 'ACTIVE'), count(*) filter (where p.status = 'ARCHIVED') "
                                + matching,
                        parameters,
                        (rs, row) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3)});
        long total =
                status == null ? counts[0] : status == ProductStatus.ACTIVE ? counts[1] : counts[2];
        String order =
                switch (sort) {
                    case RECENT -> "p.created_at desc, p.id asc";
                    case OLDEST -> "p.created_at asc, p.id asc";
                    case NAME -> "lower(p.name) asc, p.id asc";
                    case VARIANTS ->
                            "(select count(*) from product_variants v where v.organization_id = p.organization_id and v.product_id = p.id) desc, p.id asc";
                };
        String statusClause = status == null ? "" : " and p.status = :status ";
        parameters.addValue("status", status == null ? null : status.name());
        var ids =
                jdbc.query(
                        "select p.id "
                                + matching
                                + statusClause
                                + " order by "
                                + order
                                + " limit :size offset :offset",
                        parameters,
                        (rs, row) -> rs.getObject(1, UUID.class));
        if (ids.isEmpty())
            return new SearchResults(List.of(), total, counts[0], counts[1], counts[2]);
        var byId = new HashMap<UUID, Product>();
        repository.findPageWithVariants(organizationId, ids).forEach(p -> byId.put(p.getId(), p));
        return new SearchResults(
                ids.stream().map(byId::get).toList(), total, counts[0], counts[1], counts[2]);
    }

    @Override
    public List<ProductVariant> findVariants(UUID organizationId, Set<UUID> variantIds) {
        return repository.findVariants(organizationId, variantIds);
    }

    @Override
    public Product save(Product product) {
        try {
            return repository.saveAndFlush(product);
        } catch (OptimisticLockingFailureException ex) {
            throw new ApiException(
                    409,
                    "PRODUCT_VERSION_CONFLICT",
                    "Le produit a changé. Rechargez-le avant de réessayer.");
        } catch (DataIntegrityViolationException ex) {
            for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConstraintViolationException constraint) {
                    if ("uk_variants_product_key".equals(constraint.getConstraintName())) {
                        throw new ApiException(
                                409,
                                "DUPLICATE_VARIANT",
                                "Cette combinaison de variante existe déjà.");
                    }
                    if ("uk_variants_organization_sku".equals(constraint.getConstraintName())) {
                        throw new ApiException(
                                409,
                                "SKU_ALREADY_EXISTS",
                                "Ce SKU existe déjà dans cette organisation.");
                    }
                }
            }
            throw ex;
        }
    }

    @Override
    public Optional<Product> find(UUID organizationId, UUID productId) {
        return repository.findByOrganizationIdAndId(organizationId, productId);
    }

    @Override
    public ProductResults list(UUID organizationId, ProductStatus status, int page, int size) {
        var pageable =
                PageRequest.of(
                        page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id")));
        var results =
                status == null
                        ? repository.findByOrganizationId(organizationId, pageable)
                        : repository.findByOrganizationIdAndStatus(
                                organizationId, status, pageable);
        return new ProductResults(
                results.getContent(), results.getTotalElements(), results.getTotalPages());
    }
}
