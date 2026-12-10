ALTER TABLE form ADD COLUMN area TEXT CHECK (area IS NULL OR json_valid(area));
