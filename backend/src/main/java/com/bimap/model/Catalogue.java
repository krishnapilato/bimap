package com.bimap.model;

import module java.base;

public record Catalogue(Source source, Map<String, Integer> categories, Map<String, Integer> regions, Years years) {

    public record Source(String name, String holder, String licence, String licenceUrl, String page, String url, String modified,
                         String sha256, int records) { }

    public record Years(int oldest, int newest) { }
}
