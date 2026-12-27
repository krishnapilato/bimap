package com.bimap;

import module java.base;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FileTest extends ApiTest {

    private static final String CSV = "text/csv";
    private static final String GEOJSON = "application/geo+json";

    @Test
    void findsHeritageNearEachPointOfAnItalianCsv() throws Exception {
        var file = lines(nearby(CSV, CSV, "﻿Nome;Lat;Lon\nPiazza Grande;45,9054;13,3100\nMare;44,0;13,5\n").andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("nearby.csv"))));
        assertThat(file.getFirst()).startsWith("label,lon,lat,found,metres,ref,name");
        assertThat(file.get(1)).contains("Piazza Grande").contains("Palmanova");
        assertThat(file.getLast()).startsWith("Mare,13.5,44.0,0,");
    }

    @Test
    void readsAndWritesGeoJson() throws Exception {
        nearby(GEOJSON, GEOJSON, """
                {"type":"FeatureCollection","features":[
                {"type":"Feature","properties":{"name":"Centro"},"geometry":{"type":"Point","coordinates":[13.31,45.9054]}}]}""")
                .andExpect(status().isOk()).andExpect(jsonPath("$.source.licence").value("CC BY 4.0"))
                .andExpect(jsonPath("$.features[0].properties.spot.label").value("Centro"))
                .andExpect(jsonPath("$.features[0].properties.found", greaterThan(0)));
    }

    @Test
    void neutralisesSpreadsheetFormulas() throws Exception {
        var body = nearby(CSV, CSV, "name,lat,lon\n=HYPERLINK(1),45.9054,13.31\n").andReturn().getResponse().getContentAsString();
        assertThat(body).contains("'=HYPERLINK(1)").doesNotContain("\n=HYPERLINK");
    }

    @Test
    void explainsWhatIsWrongWithAFile() throws Exception {
        nearby(CSV, CSV, "name,lat,lon\nA,45.9,13.3\nB,north,13.3\n").andExpect(status().isBadRequest()).andExpect(content().string(containsString("Row 2")));
        nearby(CSV, CSV, "name,where\nA,B\n").andExpect(status().isBadRequest());
        nearby(CSV, CSV, "").andExpect(status().isBadRequest());
        nearby(GEOJSON, CSV, "{\"features\":[{\"geometry\":{\"type\":\"LineString\"}}]}").andExpect(status().isBadRequest());
        nearby(GEOJSON, CSV, "<xml/>").andExpect(status().isBadRequest());
        nearby("application/xml", CSV, "<xml/>").andExpect(status().isUnsupportedMediaType());
        nearby(CSV, CSV, "x".repeat(2_000_001)).andExpect(status().isContentTooLarge());
    }

    @Test
    void theOwnerCanSendAndTakeMore() throws Exception {
        var three = "lat,lon\n45.9,13.3\n45.9,13.3\n45.9,13.3\n";
        nearby(CSV, CSV, three).andExpect(status().isContentTooLarge());
        mvc.perform(request(CSV, CSV, three).header(HttpHeaders.AUTHORIZATION, ownerToken())).andExpect(status().isOk());

        assertThat(lines(mvc.perform(get("/export").accept(CSV)))).hasSize(1 + 5);
        assertThat(lines(mvc.perform(get("/export").accept(CSV).param("scope", "ALL").header(HttpHeaders.AUTHORIZATION, ownerToken())))).hasSize(1 + 55);
        mvc.perform(get("/export").accept(GEOJSON)).andExpect(jsonPath("$.features", hasSize(5)));
    }

    private ResultActions nearby(String type, String accept, String body) throws Exception {
        return mvc.perform(request(type, accept, body));
    }

    private static MockHttpServletRequestBuilder request(String type, String accept, String body) {
        return post("/nearby").contentType(type).accept(accept).content(body.getBytes(StandardCharsets.UTF_8));
    }

    private static List<String> lines(ResultActions response) throws Exception {
        return response.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8).lines().toList();
    }
}
