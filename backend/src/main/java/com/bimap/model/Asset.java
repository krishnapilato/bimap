package com.bimap.model;

import com.fasterxml.jackson.annotation.JsonRawValue;

public record Asset(String ref, String code, String recordType, String name, String otherNames, String category, String kind,
                    String period, Integer yearFrom, Integer yearTo, String address, String town, String province,
                    String region, String description, String history, String protection, String agency,
                    String positionedBy, String updated, String url, @JsonRawValue String shape, double lon, double lat,
                    String istatRegion, String istatProvince, String istatMunicipality, int sharing, String issue,
                    @JsonRawValue String building, String osm, Double height) { }
