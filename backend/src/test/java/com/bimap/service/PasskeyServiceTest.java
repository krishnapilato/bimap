package com.bimap.service;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PasskeyServiceTest {

    @ParameterizedTest
    @CsvSource({"https://krishnapilato.github.io, krishnapilato.github.io", "https://app.bimap.it, bimap.it", "http://localhost:4200, localhost"})
    void startsWhenTheSiteBelongsToTheDomain(String origin, String domain) {
        assertThatCode(() -> PasskeyService.check(origin, domain)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({
        "http://krishnapilato.github.io, krishnapilato.github.io",
        "https://krishnapilato.github.io, localhost",
        "https://evil-bimap.it, bimap.it",
        "https://bimap.it.evil.com, bimap.it",
        "https://krishnapilato.github.io/bimap/, krishnapilato.github.io",
        "https://user@bimap.it, bimap.it",
        "http://localhost.evil.com, localhost",
        "*, localhost"})
    void refusesToStartOtherwise(String origin, String domain) {
        assertThatThrownBy(() -> PasskeyService.check(origin, domain)).isInstanceOf(IllegalStateException.class);
    }
}
