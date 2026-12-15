package com.bimap.service;

import module java.base;

import com.bimap.model.Catalogue;
import com.bimap.model.Neighbourhood;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import tools.jackson.databind.SequenceWriter;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import tools.jackson.dataformat.csv.CsvMapper;

public final class ExportFile {

    private static final CsvMapper CSV_MAPPER = new CsvMapper();
    private static final JsonMapper JSON = JsonMapper.shared();
    private static final String FORMULA_PREFIXES = "=+-@\t\r\n";

    private ExportFile() { }

    @JsonPropertyOrder({"label", "lon", "lat", "found", "metres", "ref", "name", "category", "municipality", "protection", "url"})
    public record NearbyRow(String label, double lon, double lat, int found, Long metres, String ref, String name, String category,
                            String municipality, String protection, String url) { }

    public static List<NearbyRow> rows(Neighbourhood place) {
        var spot = place.spot();
        if (place.nearest().isEmpty()) {
            return List.of(new NearbyRow(spot.label(), spot.lon(), spot.lat(), 0, null, null, null, null, null, null, null));
        }
        return place.nearest().stream().map(near -> {
            var asset = near.asset();
            return new NearbyRow(spot.label(), spot.lon(), spot.lat(), place.found(), near.metres(), asset.ref(), asset.name(),
                    asset.category(), asset.municipality(), asset.protection(), asset.url());
        }).toList();
    }

    public static Rows csv(Writer writer, Class<?> type) {
        return new Rows(CSV_MAPPER.writer(CSV_MAPPER.schemaFor(type).withHeader()).writeValues(writer));
    }

    public static Features geoJson(Writer writer, Catalogue.Source source) throws IOException {
        return new Features(writer, source);
    }

    public record Rows(SequenceWriter file) implements AutoCloseable {

        public void add(Object row) {
            ObjectNode cells = JSON.valueToTree(row);
            cells.properties().forEach(cell -> {
                if (cell.getValue().isString()) cells.put(cell.getKey(), safe(cell.getValue().asString()));
            });
            file.write(cells);
        }

        private static String safe(String text) {
            return !text.isEmpty() && FORMULA_PREFIXES.indexOf(text.charAt(0)) >= 0 ? "'" + text : text;
        }

        @Override
        public void close() {
            file.close();
        }
    }

    public static final class Features implements AutoCloseable {

        private final Writer writer;
        private boolean started;

        private Features(Writer writer, Catalogue.Source source) throws IOException {
            this.writer = writer;
            writer.write("{\"type\":\"FeatureCollection\",\"source\":" + JSON.writeValueAsString(source) + ",\"features\":[");
        }

        public void add(double lon, double lat, Object properties) {
            var feature = JSON.createObjectNode().put("type", "Feature");
            feature.putObject("geometry").put("type", "Point").putArray("coordinates").add(lon).add(lat);
            feature.set("properties", JSON.valueToTree(properties));
            try {
                writer.write(started ? ",\n" : "\n");
                writer.write(JSON.writeValueAsString(feature));
            } catch (IOException exception) {
                throw new UncheckedIOException(exception);
            }
            started = true;
        }

        @Override
        public void close() throws IOException {
            writer.write("\n]}");
        }
    }
}
