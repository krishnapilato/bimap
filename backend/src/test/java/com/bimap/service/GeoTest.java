package com.bimap.service;

import com.bimap.repository.AssetRepository.Located;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class GeoTest {

    private static final String SQUARES = "[[[[0,0],[1,0],[1,1],[0,1],[0,0]]],[[[2,0],[3,0],[3,1],[2,1],[2,0]]]]";

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', textBlock = """
            {"type":"MultiPolygon","coordinates":%1$s}                                                            | 2
            {"type":"MultiLineString","coordinates":[[[0,0],[1,0]],[[2,0],[3,0]]]}                                | 0
            {"type":"GeometryCollection","geometries":[{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,1],[0,0]]]},{"type":"LineString","coordinates":[[2,0],[3,0]]}]} | 1
            """)
    void readsOutlinesInSeveralPieces(String shape, double area) {
        var outline = Geo.shape(new Located(1, 0, 0, shape.replace("%1$s", SQUARES)));
        assertThat(outline.getArea()).isEqualTo(area);
        assertThat(outline.getEnvelopeInternal().getMaxX()).isEqualTo(3);
    }
}
