package com.bimap.controller;

import module java.base;

import com.bimap.core.Limits;
import com.bimap.core.RequestCounter;
import com.bimap.model.Catalogue;
import com.bimap.service.AssetService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OwnerController {

    private final Instant started = Instant.now();
    private final AssetService assets;
    private final Limits limits;
    private final RequestCounter counter;

    public OwnerController(AssetService assets, Limits limits, RequestCounter counter) {
        this.assets = assets;
        this.limits = limits;
        this.counter = counter;
    }

    record Status(Instant started, RequestCounter.Totals requests, Limits limits, Catalogue.Source source) { }

    @GetMapping("/owner")
    Status status() {
        return new Status(started, counter.totals(), limits, assets.catalogue().source());
    }
}
