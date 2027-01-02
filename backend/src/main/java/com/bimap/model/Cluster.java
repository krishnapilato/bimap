package com.bimap.model;

public record Cluster(double lon, double lat, int count, double west, double south, double east, double north, String ref,
                      String name, String category, String kind, String period, String municipality) { }
