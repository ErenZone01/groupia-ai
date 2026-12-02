package sn.groupia.catalog.api.dto;

import java.util.List;

/** One consistent server page; status counts apply to the search across the entire catalogue. */
public record CatalogSearchPage(
        List<ProductView> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        long allCount,
        long activeCount,
        long archivedCount) {}
