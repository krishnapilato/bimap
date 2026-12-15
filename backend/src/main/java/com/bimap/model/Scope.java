package com.bimap.model;

import module java.base;

public enum Scope {
    PLACES("A", "CF", "SI", "MA", "CA", "PG"),
    OBJECTS("OA", "SCAN", "MODI", "BDI", "BDI; ComplexCPCatalogueRecord"),
    ALL;

    private final List<String> types;

    Scope(String... types) {
        this.types = List.of(types);
    }

    public List<String> recordTypes() {
        return types;
    }
}
