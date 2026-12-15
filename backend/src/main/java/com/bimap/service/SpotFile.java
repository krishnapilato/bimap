package com.bimap.service;

import module java.base;

import com.bimap.model.Spot;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.dataformat.csv.CsvMapper;
import tools.jackson.dataformat.csv.CsvSchema;

public final class SpotFile {

    private static final CsvMapper CSV_MAPPER = new CsvMapper();
    private static final JsonMapper JSON = JsonMapper.shared();
    private static final Set<String> LATITUDE = Set.of("lat", "latitude", "latitudine", "y");
    private static final Set<String> LONGITUDE = Set.of("lon", "lng", "long", "longitude", "longitudine", "x");
    private static final Set<String> LABEL = Set.of("name", "nome", "label", "id", "denominazione", "indirizzo", "address");
    private static final int MAX_LABEL = 200;

    private SpotFile() { }

    public static List<Spot> csv(String text, int limit) {
        var content = text.startsWith("﻿") ? text.substring(1) : text;
        var semicolons = content.lines().findFirst().orElse("").contains(";");
        var schema = CsvSchema.emptySchema().withHeader().withColumnSeparator(semicolons ? ';' : ',');
        var spots = new ArrayList<Spot>();
        try (var rows = CSV_MAPPER.readerFor(Map.class).with(schema).<Map<String, String>>readValues(content)) {
            while (rows.hasNext()) {
                var row = new HashMap<String, String>();
                rows.next().forEach((name, value) -> row.put(name.strip().toLowerCase(Locale.ROOT), value));
                add(spots, limit, value(row, LABEL), number(value(row, LONGITUDE), semicolons), number(value(row, LATITUDE), semicolons));
            }
        } catch (JacksonException exception) {
            throw invalid("The CSV could not be read near row " + (spots.size() + 1) + ".", exception);
        }
        return checked(spots);
    }

    public static List<Spot> geoJson(String text, int limit) {
        var spots = new ArrayList<Spot>();
        try {
            for (var feature : JSON.readTree(text).path("features")) {
                var point = feature.path("geometry");
                if (!"Point".equals(point.path("type").asString(""))) throw invalid("Feature " + (spots.size() + 1) + " is not a point.", null);
                var properties = new HashMap<String, String>();
                feature.path("properties").propertyStream().filter(field -> field.getValue().isValueNode())
                        .forEach(field -> properties.put(field.getKey().toLowerCase(Locale.ROOT), field.getValue().asString()));
                add(spots, limit, value(properties, LABEL), coordinate(point, 0), coordinate(point, 1));
            }
        } catch (JacksonException exception) {
            throw invalid("The file is not valid GeoJSON.", exception);
        }
        return checked(spots);
    }

    private static void add(List<Spot> spots, int limit, String label, double lon, double lat) {
        var row = spots.size() + 1;
        if (row > limit) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "The file has more than %d points.".formatted(limit));
        if (!(Math.abs(lon) <= 180 && Math.abs(lat) <= 90)) {
            throw invalid("Row %d has no valid coordinates: use columns named lat and lon, in degrees.".formatted(row), null);
        }
        var name = label == null || label.isBlank() ? String.valueOf(row) : label.strip();
        spots.add(new Spot(name.substring(0, Math.min(MAX_LABEL, name.length())), lon, lat));
    }

    private static List<Spot> checked(List<Spot> spots) {
        if (spots.isEmpty()) throw invalid("The file has no points.", null);
        return spots;
    }

    private static String value(Map<String, String> row, Set<String> names) {
        return names.stream().map(row::get).filter(Objects::nonNull).findFirst().orElse(null);
    }

    private static double number(String text, boolean decimalComma) {
        try {
            return text == null ? Double.NaN : Double.parseDouble(decimalComma ? text.replace(',', '.') : text);
        } catch (NumberFormatException _) {
            return Double.NaN;
        }
    }

    private static double coordinate(JsonNode point, int index) {
        return point.path("coordinates").path(index).asDouble(Double.NaN);
    }

    private static ResponseStatusException invalid(String message, Exception cause) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message, cause);
    }
}
