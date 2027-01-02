package com.bimap.model;

import module java.base;

import com.bimap.validation.ItalianArea;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

public record Filter(
        @Size(max = 100) String q,
        @Size(min = 4, max = 4, message = "must be west, south, east, north.") List<Double> bbox,
        @ItalianArea Area area,
        Scope scope,
        @Size(max = 50) String category,
        @Size(max = 50) String region,
        @Size(max = 50) String province,
        @Size(max = 100) String municipality,
        Integer from,
        Integer to,
        Boolean protectedOnly,
        Boolean preciseOnly) {

    public Filter {
        scope = scope == null ? Scope.PLACES : scope;
        protectedOnly = Boolean.TRUE.equals(protectedOnly);
        preciseOnly = Boolean.TRUE.equals(preciseOnly);
        if (from != null && to != null && from > to) {
            var later = from;
            from = to;
            to = later;
        }
    }

    @AssertTrue(message = "must go from south-west to north-east.")
    public boolean isBboxOrdered() {
        return bbox == null || bbox.size() != 4 || bbox.contains(null) || bbox.get(0) < bbox.get(2) && bbox.get(1) < bbox.get(3);
    }

    @AssertTrue(message = "must not contain empty values.")
    public boolean isBboxComplete() {
        return bbox == null || !bbox.contains(null);
    }
}
