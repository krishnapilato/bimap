package com.bimap;

import module java.base;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.lessThan;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AssetTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    @Test
    void saysWhereTheDataComesFrom() throws Exception {
        mvc.perform(get("/catalogue")).andExpect(status().isOk())
                .andExpect(jsonPath("$.source.holder", containsString("ICCD")))
                .andExpect(jsonPath("$.source.licence").value("CC BY 4.0"))
                .andExpect(jsonPath("$.source.records").value(55))
                .andExpect(jsonPath("$.regions['Friuli-Venezia Giulia']").value(30))
                .andExpect(jsonPath("$.years.oldest").value(1593)).andExpect(jsonPath("$.years.newest").value(1952))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "max-age=3600, public"));
    }

    @Test
    void searchesPlacesFirstAndEverythingOnRequest() throws Exception {
        mvc.perform(get("/assets").param("municipality", "Palmanova")).andExpect(jsonPath("$.total").value(23)).andExpect(jsonPath("$.items", hasSize(20)));
        mvc.perform(get("/assets").param("municipality", "Palmanova").param("scope", "ALL")).andExpect(jsonPath("$.total").value(30));
        mvc.perform(get("/assets").param("municipality", "Palmanova").param("page", "1")).andExpect(jsonPath("$.items", hasSize(3)));
    }

    @Test
    void findsWordsFromTheirBeginning() throws Exception {
        mvc.perform(get("/assets").param("q", "agost")).andExpect(jsonPath("$.total", greaterThan(0)));
        mvc.perform(get("/assets").param("q", "PALAZZO ollie")).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].name").value("Palazzo Ollietti"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"palazzo del ollietti", "Porta di Udine", "convento della d'osservanti"})
    void looksForTheWordsThatTell(String text) throws Exception {
        mvc.perform(get("/assets").param("q", text)).andExpect(jsonPath("$.total", greaterThan(0)));
    }

    @Test
    void knowsAPlaceByItsName() throws Exception {
        for (var name : List.of("Palmanova", "PALMANOVA ", "di palmanova")) {
            mvc.perform(get("/places").param("q", name)).andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].level").value("municipality")).andExpect(jsonPath("$[0].province").value("Udine"))
                    .andExpect(jsonPath("$[0].records").value(30)).andExpect(jsonPath("$[0].west", greaterThan(13.0)));
        }
        mvc.perform(get("/places").param("q", "vallee aoste")).andExpect(jsonPath("$[0].name", startsWith("Valle d'Aosta")));
        mvc.perform(get("/places").param("q", "palma")).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/places")).andExpect(status().isBadRequest());
    }

    @Test
    void filtersByADrawnArea() throws Exception {
        var area = "13.30,45.90,13.32,45.90,13.30,45.91,13.30,45.90";
        var inside = JsonPath.<Integer>read(within("[[13.30,45.90],[13.32,45.90],[13.30,45.91],[13.30,45.90]]")
                .andReturn().getResponse().getContentAsString(), "$.total");
        mvc.perform(get("/assets").param("area", area)).andExpect(jsonPath("$.total").value(inside)).andExpect(jsonPath("$.total", lessThan(23)));
        mvc.perform(get("/assets").param("area", area).param("q", "loggia")).andExpect(jsonPath("$.total", lessThan(inside)));
        mvc.perform(get("/export").param("area", area).accept("application/geo+json")).andExpect(jsonPath("$.features", hasSize(lessThan(6))));
        mvc.perform(get("/assets/map").param("zoom", "6").param("area", area)).andExpect(jsonPath("$[0].count").value(inside));
        mvc.perform(get("/assets").param("area", "")).andExpect(status().isOk());
    }

    @Test
    void filtersByPlaceTimeAndProtection() throws Exception {
        mvc.perform(get("/assets").param("bbox", "13.25,45.85,13.4,45.95").param("protectedOnly", "true").param("scope", "ALL"))
                .andExpect(jsonPath("$.total").value(21));
        mvc.perform(get("/assets").param("bbox", "9,40,10,41")).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/assets").param("province", "Udine")).andExpect(jsonPath("$.total").value(23));
        mvc.perform(get("/assets").param("from", "3000")).andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void putsTheYearsInOrder() throws Exception {
        for (var years : List.of(List.of("1500", "1600"), List.of("1600", "1500"))) {
            mvc.perform(get("/assets").param("from", years.getFirst()).param("to", years.getLast()).param("scope", "ALL"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(15));
        }
        mvc.perform(get("/assets").param("from", "-4").param("to", "-5")).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/assets").param("from", "").param("to", "")).andExpect(status().isOk()).andExpect(jsonPath("$.total", greaterThan(0)));
    }

    @Test
    void pointsOutARegionThatChangedWithoutCorrectingIt() throws Exception {
        mvc.perform(get("/assets").param("municipality", "Pennabilli").param("region", "Emilia-Romagna"))
                .andExpect(jsonPath("$.total", greaterThan(0))).andExpect(jsonPath("$.items[?(@.issue == 'other-region')]").exists());
    }

    @ParameterizedTest
    @ValueSource(strings = {"\" OR 1=1 --", "'; DROP TABLE asset; --", "NEAR(a b)", "name:*", "* ^ -", "%' UNION SELECT * FROM source --"})
    void treatsHostileTextAsWords(String text) throws Exception {
        mvc.perform(get("/assets").param("q", text)).andExpect(status().isOk());
        mvc.perform(get("/assets").param("region", text)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
    }

    @ParameterizedTest
    @ValueSource(strings = {"bbox=1,2,3", "bbox=13,46,12,45", "bbox=a,b,c,d", "size=101", "size=0", "page=-1", "page=1001", "scope=SECRET",
        "area=1,2,3", "area=0,0,1,0,1,1,0,0", "area=x", "from=x"})
    void refusesValuesOutOfRange(String parameter) throws Exception {
        mvc.perform(get("/assets?" + parameter)).andExpect(status().isBadRequest());
    }

    @Test
    void groupsTheMapIntoClustersThatSplitWithTheZoom() throws Exception {
        mvc.perform(get("/assets/map").param("zoom", "6").param("scope", "ALL")).andExpect(jsonPath("$", hasSize(lessThan(5))));
        mvc.perform(get("/assets/map").param("zoom", "17").param("municipality", "Palmanova")).andExpect(jsonPath("$", hasSize(greaterThan(5))));
        mvc.perform(get("/assets/map").param("zoom", "4")).andExpect(status().isBadRequest());
    }

    @Test
    void saysOnTheMapWhatASingleRecordIs() throws Exception {
        mvc.perform(get("/assets/map").param("zoom", "17").param("q", "provveditore")).andExpect(jsonPath("$[0].count").value(1))
                .andExpect(jsonPath("$[0].kind").value("palazzo-dei signori")).andExpect(jsonPath("$[0].period").value("1593 - 1611"))
                .andExpect(jsonPath("$[0].municipality").value("Palmanova"));
        mvc.perform(get("/assets/map").param("zoom", "6").param("municipality", "Palmanova")).andExpect(jsonPath("$[0].count", greaterThan(1)))
                .andExpect(jsonPath("$[0].kind").isEmpty());
    }

    @Test
    void showsOneRecordWithItsSourceAndShape() throws Exception {
        var ref = jdbc.sql("SELECT ref FROM asset WHERE shape IS NOT NULL LIMIT 1").query(String.class).single();
        mvc.perform(get("/assets/{ref}", ref)).andExpect(status().isOk())
                .andExpect(jsonPath("$.url", startsWith("https://"))).andExpect(jsonPath("$.shape.coordinates").isArray());
        mvc.perform(get("/assets/missing")).andExpect(status().isNotFound());
    }

    @Test
    void listsWhatLiesInsideADrawnArea() throws Exception {
        within("[[13.30,45.90],[13.32,45.90],[13.32,45.91],[13.30,45.91],[13.30,45.90]]").andExpect(status().isOk())
                .andExpect(jsonPath("$.total", greaterThan(10))).andExpect(jsonPath("$.items[*].municipality", everyItem(is("Palmanova"))));
        within("[[0,0],[1,0],[1,1],[0,0]]").andExpect(status().isBadRequest());
        within("[[13,45],[14,46],[14,45],[13,46],[13,45]]").andExpect(status().isBadRequest());
    }

    @Test
    void cannotChangeTheData() throws Exception {
        assertThatThrownBy(() -> jdbc.sql("DELETE FROM asset").update()).isInstanceOf(DataAccessException.class).hasMessageContaining("readonly");
        mvc.perform(post("/assets")).andExpect(status().isUnauthorized());
        mvc.perform(put("/assets/x").header(HttpHeaders.AUTHORIZATION, ownerToken())).andExpect(status().isForbidden());
        mvc.perform(delete("/assets/x").header(HttpHeaders.AUTHORIZATION, ownerToken())).andExpect(status().isForbidden());
    }

    private ResultActions within(String ring) throws Exception {
        return mvc.perform(post("/assets/within").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"Polygon\",\"coordinates\":[" + ring + "]}"));
    }
}
