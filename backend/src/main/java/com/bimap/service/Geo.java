package com.bimap.service;

import com.bimap.model.Area;
import com.bimap.repository.AssetRepository.Located;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.util.AffineTransformation;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

final class Geo {

    private static final GeometryFactory GEOMETRY = new GeometryFactory();
    private static final JsonMapper JSON = JsonMapper.shared();
    private static final double METRES_PER_DEGREE = 111_320;

    private Geo() { }

    static Geometry polygon(Area area) {
        return GEOMETRY.createPolygon(area.coordinates().getFirst().stream()
                .map(point -> new Coordinate(point.get(0), point.get(1))).toArray(Coordinate[]::new));
    }

    static Geometry shape(Located asset) {
        if (asset.shape() == null) return GEOMETRY.createPoint(new Coordinate(asset.lon(), asset.lat()));
        return read(JSON.readTree(asset.shape()));
    }

    private static Geometry read(JsonNode json) {
        var coordinates = json.get("coordinates");
        return switch (json.get("type").asString()) {
            case "Polygon" -> polygon(coordinates);
            case "LineString" -> GEOMETRY.createLineString(line(coordinates));
            case "MultiPolygon" -> GEOMETRY.buildGeometry(coordinates.valueStream().map(Geo::polygon).toList());
            case "MultiLineString" -> GEOMETRY.buildGeometry(coordinates.valueStream().map(line -> GEOMETRY.createLineString(line(line))).toList());
            case "GeometryCollection" -> GEOMETRY.buildGeometry(json.get("geometries").valueStream().map(Geo::read).toList());
            case String type -> throw new IllegalStateException("Unexpected geometry: " + type);
        };
    }

    private static Geometry polygon(JsonNode rings) {
        return GEOMETRY.createPolygon(GEOMETRY.createLinearRing(line(rings.get(0))),
                rings.valueStream().skip(1).map(hole -> GEOMETRY.createLinearRing(line(hole))).toArray(LinearRing[]::new));
    }

    static Envelope around(double lon, double lat, double metres) {
        var height = metres / METRES_PER_DEGREE;
        var width = height / Math.cos(Math.toRadians(lat));
        return new Envelope(lon - width, lon + width, lat - height, lat + height);
    }

    static double metres(double lon, double lat, Located asset) {
        var east = METRES_PER_DEGREE * Math.cos(Math.toRadians(lat));
        if (asset.shape() == null) return Math.hypot((asset.lon() - lon) * east, (asset.lat() - lat) * METRES_PER_DEGREE);
        var local = AffineTransformation.translationInstance(-lon, -lat).scale(east, METRES_PER_DEGREE);
        return local.transform(shape(asset)).distance(GEOMETRY.createPoint(new Coordinate(0, 0)));
    }

    private static Coordinate[] line(JsonNode points) {
        return points.valueStream().map(point -> new Coordinate(point.get(0).asDouble(), point.get(1).asDouble())).toArray(Coordinate[]::new);
    }
}
