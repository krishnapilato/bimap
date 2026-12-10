package com.bimap.controller;

import module java.base;

import com.bimap.model.Area;
import com.bimap.model.AssetForm;
import com.bimap.model.AssetFormRow;
import com.bimap.model.HeritageAsset;
import com.bimap.service.AssetService;
import com.bimap.validation.ItalianArea;
import com.bimap.validation.PlainText;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AssetController {

    private final AssetService assets;

    public AssetController(AssetService assets) {
        this.assets = assets;
    }

    record FormRequest(
        @NotBlank @PlainText String region,
        @NotBlank @PlainText String province,
        @NotBlank @PlainText String municipality,
        @NotBlank @PlainText String address,
        @NotBlank @PlainText String goodNaming,
        @NotNull @PositiveOrZero Integer number,
        @NotNull @PositiveOrZero Integer goodID,
        @Pattern(regexp = "\\d{6}", message = "must be 6 digits.") String istatCode,
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double latitude,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude,
        @ItalianArea Area area
    ) {
        AssetForm toEntity() {
            return new AssetForm(region, province, municipality, address, goodNaming, number, goodID, istatCode, latitude, longitude, area);
        }
    }

    record SavedForm(Long id, @JsonUnwrapped FormRequest form) { }

    @GetMapping("/places/regions")
    List<String> regions(@RequestParam @NotBlank @PlainText(max = 100) String q) {
        return assets.regions(q);
    }

    @GetMapping("/places/provinces")
    List<String> provinces(@RequestParam @NotBlank @PlainText(max = 100) String q) {
        return assets.provinces(q);
    }

    @GetMapping("/places/municipalities")
    List<String> municipalities(@RequestParam @NotBlank @PlainText(max = 100) String q) {
        return assets.municipalities(q);
    }

    @GetMapping("/assets")
    List<HeritageAsset> heritageAssets() {
        return assets.heritageAssets();
    }

    @PostMapping("/forms")
    @ResponseStatus(HttpStatus.CREATED)
    SavedForm saveForm(@Valid @RequestBody FormRequest form) {
        return new SavedForm(assets.save(form.toEntity()).getId(), form);
    }

    @GetMapping("/forms")
    List<AssetFormRow> savedForms() {
        return assets.savedForms();
    }

    @GetMapping(value = "/forms/export.csv", produces = "text/csv")
    void exportForms(HttpServletResponse response) throws IOException {
        response.setContentType("text/csv;charset=UTF-8");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"forms.csv\"");
        assets.exportCsv(response.getWriter());
    }
}
