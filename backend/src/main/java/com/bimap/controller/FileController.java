package com.bimap.controller;

import module java.base;

import com.bimap.core.Limits;
import com.bimap.model.Filter;
import com.bimap.model.Scope;
import com.bimap.model.Spot;
import com.bimap.model.Summary;
import com.bimap.service.AssetService;
import com.bimap.service.ExportFile;
import com.bimap.service.SpotFile;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class FileController {

    static final String CSV = "text/csv";
    static final String GEOJSON = "application/geo+json";

    private final AssetService assets;
    private final Limits limits;

    public FileController(AssetService assets, Limits limits) {
        this.assets = assets;
        this.limits = limits;
    }

    @GetMapping(value = "/export", produces = CSV)
    void exportCsv(@Valid @ParameterObject Filter filter, @AuthenticationPrincipal Jwt token, HttpServletResponse response) throws IOException {
        try (var file = ExportFile.csv(open(response, CSV, "bimap.csv"), Summary.class)) {
            assets.export(filter, limits.files(token).rows(), file::add);
        }
    }

    @GetMapping(value = "/export", produces = GEOJSON)
    void exportGeoJson(@Valid @ParameterObject Filter filter, @AuthenticationPrincipal Jwt token, HttpServletResponse response) throws IOException {
        try (var file = ExportFile.geoJson(open(response, GEOJSON, "bimap.geojson"), assets.catalogue().source())) {
            assets.export(filter, limits.files(token).rows(), asset -> file.add(asset.lon(), asset.lat(), asset));
        }
    }

    @PostMapping(value = "/nearby", consumes = {CSV, GEOJSON}, produces = CSV)
    void nearbyCsv(@RequestParam(defaultValue = "200") @Min(10) @Max(2_000) int radius, @RequestParam(defaultValue = "PLACES") Scope scope,
                   @AuthenticationPrincipal Jwt token, HttpServletRequest request, HttpServletResponse response) throws IOException {
        var spots = read(request, token);
        try (var file = ExportFile.csv(open(response, CSV, "nearby.csv"), ExportFile.NearbyRow.class)) {
            for (var spot : spots) ExportFile.rows(assets.near(spot, radius, scope)).forEach(file::add);
        }
    }

    @PostMapping(value = "/nearby", consumes = {CSV, GEOJSON}, produces = GEOJSON)
    void nearbyGeoJson(@RequestParam(defaultValue = "200") @Min(10) @Max(2_000) int radius, @RequestParam(defaultValue = "PLACES") Scope scope,
                       @AuthenticationPrincipal Jwt token, HttpServletRequest request, HttpServletResponse response) throws IOException {
        var spots = read(request, token);
        try (var file = ExportFile.geoJson(open(response, GEOJSON, "nearby.geojson"), assets.catalogue().source())) {
            for (var spot : spots) file.add(spot.lon(), spot.lat(), assets.near(spot, radius, scope));
        }
    }

    private List<Spot> read(HttpServletRequest request, Jwt token) throws IOException {
        var content = request.getInputStream().readNBytes(limits.fileBytes() + 1);
        if (content.length > limits.fileBytes()) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "The file is too large.");
        var text = new String(content, StandardCharsets.UTF_8);
        var limit = limits.files(token).spots();
        return request.getContentType().startsWith(CSV) ? SpotFile.csv(text, limit) : SpotFile.geoJson(text, limit);
    }

    private static Writer open(HttpServletResponse response, String type, String name) throws IOException {
        response.setContentType(type);
        response.setCharacterEncoding(StandardCharsets.UTF_8);
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString());
        return response.getWriter();
    }
}
