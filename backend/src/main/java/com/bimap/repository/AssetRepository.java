package com.bimap.repository;

import module java.base;

import com.bimap.model.Asset;
import com.bimap.model.Catalogue;
import com.bimap.model.Cluster;
import com.bimap.model.Filter;
import com.bimap.model.Place;
import com.bimap.model.Scope;
import com.bimap.model.Summary;
import org.locationtech.jts.geom.Envelope;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AssetRepository {

    private static final String SUMMARY = """
            SELECT ref, asset.name, category, asset.kind, period, istat_municipality AS municipality, istat_region AS region, protection, url,
                   lon, lat, positioned_by IS NOT NULL AND positioned_by <> 'geocoding' AS precise, sharing, issue""";

    private static final int MAX_WORDS = 8;

    private final JdbcClient jdbc;

    public AssetRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Located(long id, double lon, double lat, String shape) { }

    private record Condition(String from, Map<String, Object> values) { }

    public Catalogue.Source source() {
        return jdbc.sql("SELECT * FROM source").query(Catalogue.Source.class).single();
    }

    public Map<String, Integer> countByCategory() {
        return count("SELECT category AS name, count(*) AS total FROM asset GROUP BY category ORDER BY total DESC");
    }

    public Map<String, Integer> countByRegion() {
        return count("SELECT istat_region AS name, count(*) AS total FROM asset WHERE istat_region IS NOT NULL GROUP BY istat_region ORDER BY name");
    }

    /** The oldest and the newest year, without those still to come: one record is dated 19145, a slip of the catalogue. */
    public Catalogue.Years years() {
        return jdbc.sql("SELECT min(year_from) AS oldest, max(year_to) FILTER (WHERE year_to <= :now) AS newest FROM asset")
                .param("now", Year.now().getValue()).query(Catalogue.Years.class).single();
    }

    public List<Place> places() {
        return Stream.of(places("municipality", "istat_municipality", "istat_province"), places("province", "istat_province", "istat_province"),
                places("region", "istat_region", "NULL")).flatMap(List::stream).toList();
    }

    private List<Place> places(String level, String name, String province) {
        return jdbc.sql("""
                SELECT '%s' AS level, %s AS name, %s AS province, min(lon) AS west, min(lat) AS south, max(lon) AS east, max(lat) AS north, \
                count(*) AS records FROM asset WHERE %2$s IS NOT NULL GROUP BY 2, 3 ORDER BY records DESC""".formatted(level, name, province))
                .query(Place.class).list();
    }

    public Optional<Asset> find(String ref) {
        return jdbc.sql("""
                SELECT asset.*, building.shape AS building, building.osm, building.height
                FROM asset LEFT JOIN building USING (id) WHERE ref = :ref""").param("ref", ref).query(Asset.class).optional();
    }

    public int count(Filter filter, Optional<List<Long>> inside) {
        var condition = condition(filter, inside);
        return jdbc.sql("SELECT count(*)" + condition.from()).params(condition.values()).query(Integer.class).single();
    }

    public List<Summary> search(Filter filter, Optional<List<Long>> inside, int limit, int offset) {
        try (var found = stream(filter, inside, limit, offset)) {
            return found.toList();
        }
    }

    public Stream<Summary> stream(Filter filter, Optional<List<Long>> inside, int limit, int offset) {
        var condition = condition(filter, inside);
        var order = condition.values().containsKey("text")
                ? " ORDER BY bm25(asset_text, 10, 5, 2, 3, 1), id"
                : " ORDER BY id";
        return jdbc.sql(SUMMARY + condition.from() + order + " LIMIT :limit OFFSET :offset").params(condition.values())
                .param("limit", limit).param("offset", offset).query(Summary.class).stream();
    }

    public List<Cluster> clusters(Filter filter, Optional<List<Long>> inside, double cell, int limit) {
        var condition = condition(filter, inside);
        return jdbc.sql("""
                        SELECT avg(lon) AS lon, avg(lat) AS lat, count(*) AS count, min(lon) AS west, min(lat) AS south,
                               max(lon) AS east, max(lat) AS north, min(ref) AS ref, min(asset.name) AS name,
                               min(category) AS category, iif(count(*) = 1, min(asset.kind), NULL) AS kind,
                               iif(count(*) = 1, min(period), NULL) AS period,
                               iif(count(*) = 1, min(istat_municipality), NULL) AS municipality""" + condition.from() + """
                        \sGROUP BY CAST(lon / :width AS INTEGER), CAST(lat / :height AS INTEGER) ORDER BY count DESC LIMIT :limit""")
                .params(condition.values()).param("width", cell).param("height", cell * 0.74).param("limit", limit)
                .query(Cluster.class).list();
    }

    public List<Located> locatedIn(Envelope box, Scope scope) {
        var condition = condition(new Filter(null, List.of(box.getMinX(), box.getMinY(), box.getMaxX(), box.getMaxY()),
                null, scope, null, null, null, null, null, null, false, false), Optional.empty());
        return jdbc.sql("SELECT id, lon, lat, shape" + condition.from()).params(condition.values()).query(Located.class).list();
    }

    public List<Summary> summaries(List<Long> ids) {
        if (ids.isEmpty()) return List.of();
        var found = new HashMap<Long, Summary>();
        jdbc.sql(SUMMARY.replace("SELECT ref", "SELECT id, ref") + " FROM asset WHERE id IN (:ids)").param("ids", ids)
                .query((row, number) -> found.put(row.getLong("id"), new Summary(row.getString("ref"), row.getString("name"),
                        row.getString("category"), row.getString("kind"), row.getString("period"), row.getString("municipality"),
                        row.getString("region"), row.getString("protection"), row.getString("url"), row.getDouble("lon"),
                        row.getDouble("lat"), row.getBoolean("precise"), row.getInt("sharing"), row.getString("issue")))).list();
        return ids.stream().map(found::get).toList();
    }

    private Map<String, Integer> count(String sql) {
        var counts = new LinkedHashMap<String, Integer>();
        jdbc.sql(sql).query((row, number) -> counts.put(row.getString("name"), row.getInt("total"))).list();
        return counts;
    }

    private static Condition condition(Filter filter, Optional<List<Long>> inside) {
        var clauses = new ArrayList<String>();
        var values = new HashMap<String, Object>();
        BiConsumer<String, Map<String, ?>> where = (clause, parameters) -> {
            clauses.add(clause);
            values.putAll(parameters);
        };
        var text = text(filter.q());
        if (!text.isEmpty()) where.accept("asset_text MATCH :text", Map.of("text", text));
        if (filter.bbox() != null) {
            var box = filter.bbox();
            where.accept("id IN (SELECT id FROM asset_box WHERE east >= :west AND west <= :east AND north >= :south AND south <= :north)",
                    Map.of("west", box.get(0), "south", box.get(1), "east", box.get(2), "north", box.get(3)));
        }
        inside.ifPresent(ids -> where.accept("id IN (SELECT value FROM json_each(:inside))", Map.of("inside", ids.toString())));
        if (filter.scope() != Scope.ALL) where.accept("record_type IN (:types)", Map.of("types", filter.scope().recordTypes()));
        if (filter.category() != null) where.accept("category = :category", Map.of("category", filter.category()));
        if (filter.region() != null) where.accept("istat_region = :region", Map.of("region", filter.region()));
        if (filter.province() != null) where.accept("istat_province = :province", Map.of("province", filter.province()));
        if (filter.municipality() != null) where.accept("istat_municipality = :municipality", Map.of("municipality", filter.municipality()));
        if (filter.from() != null) where.accept("year_to >= :from", Map.of("from", filter.from()));
        if (filter.to() != null) where.accept("year_from <= :to", Map.of("to", filter.to()));
        if (filter.protectedOnly()) clauses.add("protection IS NOT NULL");
        if (filter.preciseOnly()) clauses.add("positioned_by <> 'geocoding'");
        var from = text.isEmpty() ? " FROM asset" : " FROM asset_text JOIN asset ON asset.id = asset_text.rowid";
        return new Condition(from + (clauses.isEmpty() ? "" : " WHERE " + String.join(" AND ", clauses)), values);
    }

    private static String text(String query) {
        return Words.telling(query).stream().limit(MAX_WORDS).map(word -> '"' + word + "\"*").collect(Collectors.joining(" "));
    }
}
