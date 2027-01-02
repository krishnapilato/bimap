package com.bimap.service;

import module java.base;

import com.bimap.model.Area;
import com.bimap.model.Asset;
import com.bimap.model.Catalogue;
import com.bimap.model.Cluster;
import com.bimap.model.Filter;
import com.bimap.model.Neighbourhood;
import com.bimap.model.Neighbourhood.Neighbour;
import com.bimap.model.Page;
import com.bimap.model.Place;
import com.bimap.model.Scope;
import com.bimap.model.Spot;
import com.bimap.model.Summary;
import com.bimap.repository.AssetRepository;
import com.bimap.repository.AssetRepository.Located;
import com.bimap.repository.Words;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AssetService {

    private static final int MAX_CLUSTERS = 2_000;
    private static final int LISTED = 100;
    private static final int NEAREST = 20;
    private static final double CELLS_PER_TILE = 256 / 192.0;

    private final AssetRepository assets;
    private final Catalogue summary;
    private final Map<String, List<Place>> named;

    private record Distance(long metres, long id) { }

    public AssetService(AssetRepository assets) {
        this.assets = assets;
        this.summary = new Catalogue(assets.source(), assets.countByCategory(), assets.countByRegion(), assets.years());
        this.named = assets.places().stream().flatMap(place -> names(place).map(name -> Map.entry(name, place)))
                .collect(Collectors.groupingBy(Map.Entry::getKey, Collectors.mapping(Map.Entry::getValue, Collectors.toList())));
    }

    public Catalogue catalogue() {
        return summary;
    }

    public List<Place> places(String name) {
        return named.getOrDefault(Words.key(name), List.of());
    }

    private static Stream<String> names(Place place) {
        return Stream.concat(Stream.of(place.name()), Arrays.stream(place.name().split("/"))).map(Words::key).distinct();
    }

    public Asset find(String ref) {
        return assets.find(ref).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No record has this identifier."));
    }

    public Page<Summary> search(Filter filter, int page, int size) {
        var inside = inside(filter);
        return new Page<>(assets.count(filter, inside), assets.search(filter, inside, size, page * size));
    }

    public List<Cluster> map(Filter filter, int zoom) {
        return assets.clusters(filter, inside(filter), 360 / Math.pow(2, zoom) / CELLS_PER_TILE, MAX_CLUSTERS);
    }

    public Page<Summary> within(Area area, Scope scope) {
        var inside = inside(area, scope);
        return new Page<>(inside.size(), assets.summaries(inside.subList(0, Math.min(LISTED, inside.size()))));
    }

    private Optional<List<Long>> inside(Filter filter) {
        return Optional.ofNullable(filter.area()).map(area -> inside(area, filter.scope()));
    }

    private List<Long> inside(Area area, Scope scope) {
        var polygon = Geo.polygon(area);
        var prepared = PreparedGeometryFactory.prepare(polygon);
        return assets.locatedIn(polygon.getEnvelopeInternal(), scope).stream()
                .filter(asset -> prepared.intersects(Geo.shape(asset))).map(Located::id).toList();
    }

    public Neighbourhood near(Spot spot, int radius, Scope scope) {
        var close = assets.locatedIn(Geo.around(spot.lon(), spot.lat(), radius), scope).stream()
                .map(asset -> new Distance(Math.round(Geo.metres(spot.lon(), spot.lat(), asset)), asset.id()))
                .filter(distance -> distance.metres() <= radius)
                .sorted(Comparator.comparingLong(Distance::metres).thenComparingLong(Distance::id)).toList();
        var nearest = close.subList(0, Math.min(NEAREST, close.size()));
        var summaries = assets.summaries(nearest.stream().map(Distance::id).toList());
        return new Neighbourhood(spot, close.size(), IntStream.range(0, nearest.size())
                .mapToObj(index -> new Neighbour(nearest.get(index).metres(), summaries.get(index))).toList());
    }

    public void export(Filter filter, int limit, Consumer<Summary> writer) {
        try (var found = assets.stream(filter, inside(filter), limit, 0)) {
            found.forEach(writer);
        }
    }
}
