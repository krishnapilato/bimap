package com.bimap.model;

import module java.base;

import tools.jackson.databind.json.JsonMapper;

public record Area(String type, List<List<List<Double>>> coordinates) {

    private static final JsonMapper JSON = JsonMapper.shared();

    public static Area parse(String json) {
        return json == null ? null : JSON.readValue(json, Area.class);
    }

    public String json() {
        return JSON.writeValueAsString(this);
    }

    public String wkt() {
        return coordinates.getFirst().stream()
                .map(point -> point.get(0) + " " + point.get(1))
                .collect(Collectors.joining(", ", "POLYGON ((", "))"));
    }
}
