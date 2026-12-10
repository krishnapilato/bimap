package com.bimap.validation;

import module java.base;

import com.bimap.model.Area;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;

@Constraint(validatedBy = ItalianArea.Validator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ItalianArea {

    String message() default "must be a GeoJSON polygon in Italy, without holes or crossing sides, with at most 1000 points.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<ItalianArea, Area> {

        private static final GeometryFactory GEOMETRY = new GeometryFactory();
        private static final Envelope ITALY = new Envelope(6.4, 18.8, 35.2, 47.3);
        private static final int MAX_POINTS = 1000;

        @Override
        public boolean isValid(Area area, ConstraintValidatorContext context) {
            if (area == null) return true;
            if (!"Polygon".equals(area.type()) || area.coordinates() == null || area.coordinates().size() != 1) return false;
            var ring = area.coordinates().getFirst();
            if (ring == null || ring.size() < 4 || ring.size() > MAX_POINTS) return false;
            if (ring.stream().anyMatch(point -> point == null || point.size() != 2 || point.contains(null))) return false;
            var points = ring.stream().map(point -> new Coordinate(point.get(0), point.get(1))).toArray(Coordinate[]::new);
            if (!points[0].equals2D(points[points.length - 1])) return false;
            var polygon = GEOMETRY.createPolygon(points);
            return polygon.isValid() && polygon.getArea() > 0 && ITALY.contains(polygon.getEnvelopeInternal());
        }
    }
}
