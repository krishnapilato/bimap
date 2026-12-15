package com.bimap.model;

public record Summary(String ref, String name, String category, String kind, String period, String municipality, String region,
                      String protection, String url, double lon, double lat, boolean precise, int sharing, String issue) { }
