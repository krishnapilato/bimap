package com.bimap.controller;

import module java.base;

import com.bimap.model.Area;
import com.bimap.model.Asset;
import com.bimap.model.Catalogue;
import com.bimap.model.Cluster;
import com.bimap.model.Filter;
import com.bimap.model.Page;
import com.bimap.model.Place;
import com.bimap.model.Scope;
import com.bimap.model.Summary;
import com.bimap.service.AssetService;
import com.bimap.validation.ItalianArea;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirements
public class AssetController {

    private final AssetService assets;

    public AssetController(AssetService assets) {
        this.assets = assets;
    }

    @GetMapping("/catalogue")
    Catalogue catalogue() {
        return assets.catalogue();
    }

    @GetMapping("/places")
    List<Place> places(@RequestParam @Size(max = 100) String q) {
        return assets.places(q);
    }

    @GetMapping("/assets")
    Page<Summary> search(@Valid @ParameterObject Filter filter, @RequestParam(defaultValue = "0") @Min(0) @Max(1_000) int page,
                         @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return assets.search(filter, page, size);
    }

    @GetMapping("/assets/map")
    List<Cluster> map(@Valid @ParameterObject Filter filter, @RequestParam @Min(5) @Max(20) int zoom) {
        return assets.map(filter, zoom);
    }

    @GetMapping("/assets/{ref}")
    Asset find(@PathVariable String ref) {
        return assets.find(ref);
    }

    @PostMapping("/assets/within")
    Page<Summary> within(@RequestBody @NotNull @ItalianArea Area area, @RequestParam(defaultValue = "PLACES") Scope scope) {
        return assets.within(area, scope);
    }
}
