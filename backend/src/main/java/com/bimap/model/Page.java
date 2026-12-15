package com.bimap.model;

import module java.base;

public record Page<T>(int total, List<T> items) { }
