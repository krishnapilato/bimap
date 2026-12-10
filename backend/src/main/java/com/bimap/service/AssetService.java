package com.bimap.service;

import module java.base;

import com.bimap.model.AssetForm;
import com.bimap.model.AssetFormRow;
import com.bimap.model.HeritageAsset;
import com.bimap.repository.AssetFormRepository;
import com.bimap.repository.ReferenceDataRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.dataformat.csv.CsvMapper;

@Service
public class AssetService {

    private static final CsvMapper CSV = new CsvMapper();
    private static final int EXPORT_BATCH = 500;

    private final ReferenceDataRepository referenceData;
    private final AssetFormRepository forms;

    public AssetService(ReferenceDataRepository referenceData, AssetFormRepository forms) {
        this.referenceData = referenceData;
        this.forms = forms;
    }

    @Transactional(readOnly = true)
    public List<String> regions(String query) {
        return referenceData.searchRegions(query);
    }

    @Transactional(readOnly = true)
    public List<String> provinces(String query) {
        return referenceData.searchProvinces(query);
    }

    @Transactional(readOnly = true)
    public List<String> municipalities(String query) {
        return referenceData.searchMunicipalities(query);
    }

    @Transactional(readOnly = true)
    public List<HeritageAsset> heritageAssets() {
        return referenceData.findAssets();
    }

    @Transactional
    public AssetForm save(AssetForm form) {
        if (form.getGoodID() > 0 && !referenceData.assetExists(form.getGoodID())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected heritage asset does not exist. Use goodID 0 for an unlisted asset.");
        }
        return forms.save(form);
    }

    @Transactional(readOnly = true)
    public List<AssetFormRow> savedForms() {
        return forms.findAllRows();
    }

    public void exportCsv(Writer writer) throws IOException {
        var through = forms.maximumId();
        var after = 0L;
        try (var csv = CSV.writer(CSV.schemaFor(AssetFormRow.SpreadsheetRow.class).withHeader()).writeValues(writer)) {
            while (after < through) {
                var rows = forms.findRowsAfter(after, through, PageRequest.of(0, EXPORT_BATCH));
                if (rows.isEmpty()) break;
                for (var row : rows) csv.write(row.forSpreadsheet());
                after = rows.getLast().id();
            }
        }
    }
}
