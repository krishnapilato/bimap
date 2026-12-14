package com.bimap.model;

import module java.base;

public record Neighbourhood(Spot spot, int found, List<Neighbour> nearest) {

    public record Neighbour(long metres, Summary asset) { }
}
