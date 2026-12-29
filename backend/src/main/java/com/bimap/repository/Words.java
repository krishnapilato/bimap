package com.bimap.repository;

import module java.base;

public final class Words {

    private static final Pattern BETWEEN = Pattern.compile("[^\\p{L}\\p{N}]+");
    private static final Pattern ACCENTS = Pattern.compile("\\p{M}+");
    private static final Set<String> LINKING = Set.of(
            "a", "ad", "al", "allo", "alla", "ai", "agli", "alle", "all", "da", "dal", "dallo", "dalla", "dai", "dagli", "dalle", "dall",
            "di", "d", "del", "dello", "della", "dei", "degli", "delle", "dell", "in", "nel", "nello", "nella", "nei", "negli", "nelle", "nell",
            "su", "sul", "sullo", "sulla", "sui", "sugli", "sulle", "sull", "il", "lo", "la", "l", "i", "gli", "le", "e", "ed", "of", "the");

    private Words() { }

    public static List<String> telling(String text) {
        if (text == null) return List.of();
        var words = BETWEEN.splitAsStream(text).filter(Predicate.not(String::isEmpty)).toList();
        var telling = words.stream().filter(word -> !LINKING.contains(word.toLowerCase(Locale.ROOT))).toList();
        return telling.isEmpty() ? words : telling;
    }

    public static String key(String name) {
        var plain = ACCENTS.matcher(Normalizer.normalize(name, Normalizer.Form.NFD)).replaceAll("");
        return String.join(" ", telling(plain)).toLowerCase(Locale.ROOT);
    }
}
