-- v4.5 P1 判例資料庫 schema（依 docs/DB-DESIGN.md v2 第 1.3 節）。
-- 與設計文件的差異（為了 P1 等價核對誤差 0，詳見 docs/V4.5-REPORT.md）：
--   * pair 的兩組部分唯一索引加入 legacy_seq、passage_order：舊 precedents.json 允許同一特徵、同一引證出現多筆紀錄，
--     不加的話重複紀錄會被擋掉，匯出筆數就對不上。
--   * pair.legacy_dependent：舊解析器對同一請求項號可能給出不同的「附屬項」旗標（同號出現在兩段論述），逐筆保留。
--   * patent_case.legacy_title：保存意見書內案名（本機），供匯出 meta 與 TITLE_MISMATCH 稽核。
--   * 匯出 View 以 legacy_seq 分組（設計文件以內容欄位分組，內容相同的兩筆會被合併）。
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS patent_family (
    family_id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_key TEXT NOT NULL UNIQUE,
    earliest_prio_date TEXT,
    primary_ipc TEXT,
    split_role TEXT NOT NULL DEFAULT 'train_cv' CHECK (split_role IN ('train_cv','prospective_frozen_test','excluded')),
    frozen_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS patent_case (
    case_id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL REFERENCES patent_family(family_id),
    legacy_doc_id TEXT NOT NULL UNIQUE,
    app_no TEXT NOT NULL UNIQUE,
    pub_no TEXT,
    app_pub_status TEXT NOT NULL DEFAULT 'unverified' CHECK (app_pub_status IN ('verified','unverified','mismatch')),
    filing_date TEXT,
    earliest_priority_date TEXT,
    applicant_cluster_key TEXT,
    primary_ipc TEXT,
    ipc_list_json TEXT,
    examiner_id TEXT,
    introduced_after_v4_4 INTEGER NOT NULL DEFAULT 0 CHECK (introduced_after_v4_4 IN (0,1)),
    legacy_title TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS source_document (
    source_doc_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER REFERENCES patent_case(case_id),
    doc_type TEXT NOT NULL CHECK (doc_type IN ('office_action','rejection_after_response','search_report','application_fulltext','reference_fulltext')),
    file_format TEXT NOT NULL CHECK (file_format IN ('docx','txt','pdf','json','xml')),
    file_name TEXT NOT NULL,
    file_sha256 TEXT NOT NULL,
    parser_version TEXT NOT NULL,
    is_latest_parse INTEGER NOT NULL DEFAULT 1 CHECK (is_latest_parse IN (0,1)),
    issue_date TEXT,
    examiner_id TEXT,
    examiner_similarity_score REAL,
    has_residual_artifacts INTEGER NOT NULL DEFAULT 0 CHECK (has_residual_artifacts IN (0,1)),
    validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending','passed','warning','quarantined')),
    ingested_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (file_sha256, parser_version)
);
CREATE TABLE IF NOT EXISTS claim (
    claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL REFERENCES patent_case(case_id),
    source_doc_id INTEGER NOT NULL REFERENCES source_document(source_doc_id),
    claim_version TEXT NOT NULL DEFAULT 'original' CHECK (claim_version IN ('original','amended')),
    claim_no INTEGER NOT NULL CHECK (claim_no > 0),
    is_dependent INTEGER NOT NULL CHECK (is_dependent IN (0,1)),
    parent_claim_no INTEGER,
    claim_status TEXT NOT NULL DEFAULT 'unknown' CHECK (claim_status IN ('rejected','no_reason_found','allowed','not_examined','unknown')),
    claim_text TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'zh',
    UNIQUE (case_id, claim_version, claim_no, source_doc_id)
);
CREATE TABLE IF NOT EXISTS claim_element (
    element_id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id INTEGER NOT NULL REFERENCES claim(claim_id),
    source_doc_id INTEGER NOT NULL REFERENCES source_document(source_doc_id),
    element_index INTEGER NOT NULL CHECK (element_index >= 0),
    element_text TEXT NOT NULL,
    canon_text TEXT,
    bigram_tokens TEXT,
    element_hash TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'zh',
    is_technical INTEGER NOT NULL DEFAULT 1 CHECK (is_technical IN (0,1)),
    is_incremental INTEGER NOT NULL DEFAULT 1 CHECK (is_incremental IN (0,1)),
    source_para_index INTEGER,
    char_span_start INTEGER,
    char_span_end INTEGER,
    UNIQUE (claim_id, element_hash)
);
CREATE TABLE IF NOT EXISTS reference (
    ref_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref_code_norm TEXT NOT NULL UNIQUE,
    ref_kind TEXT NOT NULL CHECK (ref_kind IN ('patent','npl')),
    pub_date TEXT,
    lang TEXT,
    title TEXT,
    primary_ipc TEXT,
    ipc_list_json TEXT,
    existence_status TEXT NOT NULL DEFAULT 'unverified' CHECK (existence_status IN ('verified','unverified','not_found','mismatch')),
    bib_source TEXT,
    has_fulltext INTEGER NOT NULL DEFAULT 0 CHECK (has_fulltext IN (0,1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reference_passage (
    passage_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref_id INTEGER NOT NULL REFERENCES reference(ref_id),
    source_doc_id INTEGER REFERENCES source_document(source_doc_id),
    passage_origin TEXT NOT NULL CHECK (passage_origin IN ('oa_excerpt','fulltext')),
    para_no TEXT NOT NULL,
    lang TEXT NOT NULL,
    orig_text TEXT NOT NULL,
    trans_text TEXT,
    canon_text TEXT,
    bigram_tokens TEXT,
    text_hash TEXT NOT NULL,
    fulltext_match_mode TEXT CHECK (fulltext_match_mode IN ('same_lang_ngram','cross_lang_trans','cross_lang_semantic') OR fulltext_match_mode IS NULL),
    fulltext_match_score REAL,
    matched_fulltext_id INTEGER REFERENCES reference_passage(passage_id),
    source_para_index INTEGER,
    char_span_start INTEGER,
    char_span_end INTEGER,
    UNIQUE (ref_id, passage_origin, para_no, text_hash)
);
CREATE TABLE IF NOT EXISTS pair (
    pair_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL REFERENCES patent_case(case_id),
    element_id INTEGER NOT NULL REFERENCES claim_element(element_id),
    ref_id INTEGER NOT NULL REFERENCES reference(ref_id),
    passage_id INTEGER REFERENCES reference_passage(passage_id),
    source_doc_id INTEGER NOT NULL REFERENCES source_document(source_doc_id),
    ref_label_in_doc TEXT,
    legacy_fmt TEXT,
    legacy_seq INTEGER,
    legacy_dependent INTEGER CHECK (legacy_dependent IN (0,1) OR legacy_dependent IS NULL),
    passage_order INTEGER NOT NULL DEFAULT 0,
    is_cross_lingual INTEGER NOT NULL CHECK (is_cross_lingual IN (0,1)),
    pair_origin TEXT NOT NULL CHECK (pair_origin IN ('oa_comparison','rebuttal_dispute','no_reason_found_dependent','search_not_selected','same_ipc_other_case')),
    source_section TEXT,
    source_para_index INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pair_with_passage ON pair(element_id, ref_id, passage_id, source_doc_id, pair_origin, legacy_seq, passage_order) WHERE passage_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pair_no_passage ON pair(element_id, ref_id, source_doc_id, pair_origin, legacy_seq) WHERE passage_id IS NULL;
CREATE TABLE IF NOT EXISTS label (
    label_id INTEGER PRIMARY KEY AUTOINCREMENT,
    pair_id INTEGER NOT NULL REFERENCES pair(pair_id),
    label_value INTEGER NOT NULL CHECK (label_value IN (0,1)),
    source_type TEXT NOT NULL CHECK (source_type IN ('office_action','rejection_after_response','no_reason_found_dependent','search_log','same_ipc_negative','manual_audit')),
    reasoning_type TEXT NOT NULL DEFAULT 'direct_disclosure' CHECK (reasoning_type IN ('direct_disclosure','explicit_non_disclosure','simple_modification','common_knowledge','constructive_disclosure','non_technical','implicit_negative')),
    confidence TEXT NOT NULL CHECK (confidence IN ('A','B','C','X')),
    suggested_weight REAL NOT NULL DEFAULT 1.0 CHECK (suggested_weight >= 0.0),
    is_disputed INTEGER NOT NULL DEFAULT 0 CHECK (is_disputed IN (0,1)),
    examiner_id TEXT,
    labeled_date TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS search_log (
    search_log_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL REFERENCES patent_case(case_id),
    source_doc_id INTEGER REFERENCES source_document(source_doc_id),
    search_db TEXT,
    query_string TEXT NOT NULL,
    search_date TEXT,
    ref_id INTEGER NOT NULL REFERENCES reference(ref_id),
    hit_rank INTEGER,
    reviewed_flag INTEGER NOT NULL DEFAULT 0 CHECK (reviewed_flag IN (0,1)),
    selected_flag INTEGER NOT NULL DEFAULT 0 CHECK (selected_flag IN (0,1)),
    UNIQUE (case_id, query_string, ref_id)
);
CREATE TABLE IF NOT EXISTS embedding (
    embedding_id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('claim_element','reference_passage')),
    entity_id INTEGER NOT NULL,
    text_variant TEXT NOT NULL CHECK (text_variant IN ('orig','trans')),
    model_name TEXT NOT NULL,
    model_version TEXT NOT NULL,
    dim INTEGER NOT NULL CHECK (dim > 0),
    dtype TEXT NOT NULL DEFAULT 'float16' CHECK (dtype IN ('float16','float32')),
    is_l2_normalized INTEGER NOT NULL DEFAULT 1 CHECK (is_l2_normalized IN (0,1)),
    storage_mode TEXT NOT NULL CHECK (storage_mode IN ('inline_blob','external_file')),
    vector_blob BLOB,
    external_file_path TEXT,
    external_row_index INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (entity_type, entity_id, text_variant, model_name, model_version),
    CHECK ((storage_mode='inline_blob' AND vector_blob IS NOT NULL AND external_file_path IS NULL)
        OR (storage_mode='external_file' AND external_file_path IS NOT NULL AND external_row_index IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS eval_run (
    eval_run_id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_tag TEXT NOT NULL UNIQUE,
    model_version TEXT NOT NULL,
    coeff_sha256 TEXT NOT NULL,
    data_snapshot_hash TEXT NOT NULL,
    split_strategy TEXT NOT NULL CHECK (split_strategy IN ('loco_legacy','lofo_cv','prospective_frozen')),
    has_clean_frozen INTEGER NOT NULL DEFAULT 0 CHECK (has_clean_frozen IN (0,1)),
    candidate_mode TEXT NOT NULL CHECK (candidate_mode IN ('excerpt_only','fulltext_pool')),
    case_count INTEGER NOT NULL,
    family_count INTEGER NOT NULL,
    candidate_per_case INTEGER NOT NULL,
    top1_hits INTEGER NOT NULL,
    top3_hits INTEGER NOT NULL,
    mrr REAL,
    auc_same_lang REAL,
    auc_cross_lang REAL,
    metrics_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS validation_log (
    validation_id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_doc_id INTEGER NOT NULL REFERENCES source_document(source_doc_id),
    target_table TEXT NOT NULL,
    target_id INTEGER,
    rule_code TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('error','warning')),
    measured_value REAL,
    threshold_value REAL,
    detail_message TEXT NOT NULL,
    resolved_status TEXT NOT NULL DEFAULT 'open' CHECK (resolved_status IN ('open','confirmed_invalid','overridden_valid')),
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE VIRTUAL TABLE IF NOT EXISTS fts_passage_trigram USING fts5(orig_text, trans_text, canon_text, content='reference_passage', content_rowid='passage_id', tokenize='trigram');
CREATE VIRTUAL TABLE IF NOT EXISTS fts_passage_terms USING fts5(orig_text, bigram_tokens, content='reference_passage', content_rowid='passage_id', tokenize='unicode61');
CREATE VIRTUAL TABLE IF NOT EXISTS fts_element_terms USING fts5(element_text, bigram_tokens, content='claim_element', content_rowid='element_id', tokenize='unicode61');

CREATE TRIGGER IF NOT EXISTS trg_passage_ai AFTER INSERT ON reference_passage BEGIN
    INSERT INTO fts_passage_trigram(rowid, orig_text, trans_text, canon_text) VALUES (new.passage_id, new.orig_text, COALESCE(new.trans_text,''), COALESCE(new.canon_text,''));
    INSERT INTO fts_passage_terms(rowid, orig_text, bigram_tokens) VALUES (new.passage_id, new.orig_text, COALESCE(new.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_passage_ad AFTER DELETE ON reference_passage BEGIN
    INSERT INTO fts_passage_trigram(fts_passage_trigram, rowid, orig_text, trans_text, canon_text) VALUES ('delete', old.passage_id, old.orig_text, COALESCE(old.trans_text,''), COALESCE(old.canon_text,''));
    INSERT INTO fts_passage_terms(fts_passage_terms, rowid, orig_text, bigram_tokens) VALUES ('delete', old.passage_id, old.orig_text, COALESCE(old.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_passage_au AFTER UPDATE ON reference_passage BEGIN
    INSERT INTO fts_passage_trigram(fts_passage_trigram, rowid, orig_text, trans_text, canon_text) VALUES ('delete', old.passage_id, old.orig_text, COALESCE(old.trans_text,''), COALESCE(old.canon_text,''));
    INSERT INTO fts_passage_trigram(rowid, orig_text, trans_text, canon_text) VALUES (new.passage_id, new.orig_text, COALESCE(new.trans_text,''), COALESCE(new.canon_text,''));
    INSERT INTO fts_passage_terms(fts_passage_terms, rowid, orig_text, bigram_tokens) VALUES ('delete', old.passage_id, old.orig_text, COALESCE(old.bigram_tokens,''));
    INSERT INTO fts_passage_terms(rowid, orig_text, bigram_tokens) VALUES (new.passage_id, new.orig_text, COALESCE(new.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_element_ai AFTER INSERT ON claim_element BEGIN
    INSERT INTO fts_element_terms(rowid, element_text, bigram_tokens) VALUES (new.element_id, new.element_text, COALESCE(new.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_element_ad AFTER DELETE ON claim_element BEGIN
    INSERT INTO fts_element_terms(fts_element_terms, rowid, element_text, bigram_tokens) VALUES ('delete', old.element_id, old.element_text, COALESCE(old.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_element_au AFTER UPDATE ON claim_element BEGIN
    INSERT INTO fts_element_terms(fts_element_terms, rowid, element_text, bigram_tokens) VALUES ('delete', old.element_id, old.element_text, COALESCE(old.bigram_tokens,''));
    INSERT INTO fts_element_terms(rowid, element_text, bigram_tokens) VALUES (new.element_id, new.element_text, COALESCE(new.bigram_tokens,''));
END;
CREATE TRIGGER IF NOT EXISTS trg_family_updated_at AFTER UPDATE ON patent_family FOR EACH ROW WHEN new.updated_at = old.updated_at BEGIN
    UPDATE patent_family SET updated_at = datetime('now') WHERE family_id = old.family_id; END;
CREATE TRIGGER IF NOT EXISTS trg_case_updated_at AFTER UPDATE ON patent_case FOR EACH ROW WHEN new.updated_at = old.updated_at BEGIN
    UPDATE patent_case SET updated_at = datetime('now') WHERE case_id = old.case_id; END;
CREATE TRIGGER IF NOT EXISTS trg_reference_updated_at AFTER UPDATE ON reference FOR EACH ROW WHEN new.updated_at = old.updated_at BEGIN
    UPDATE reference SET updated_at = datetime('now') WHERE ref_id = old.ref_id; END;

CREATE INDEX IF NOT EXISTS idx_case_family ON patent_case(family_id);
CREATE INDEX IF NOT EXISTS idx_case_ipc_applicant ON patent_case(primary_ipc, applicant_cluster_key);
CREATE INDEX IF NOT EXISTS idx_source_doc_case_latest ON source_document(case_id, doc_type, is_latest_parse);
CREATE INDEX IF NOT EXISTS idx_claim_case_status ON claim(case_id, claim_status);
CREATE INDEX IF NOT EXISTS idx_element_claim ON claim_element(claim_id);
CREATE INDEX IF NOT EXISTS idx_ref_ipc_date ON reference(primary_ipc, pub_date);
CREATE INDEX IF NOT EXISTS idx_passage_ref_origin ON reference_passage(ref_id, passage_origin);
CREATE INDEX IF NOT EXISTS idx_pair_case_seq ON pair(case_id, legacy_seq, passage_order);
CREATE INDEX IF NOT EXISTS idx_pair_ref_cross ON pair(ref_id, is_cross_lingual);
CREATE INDEX IF NOT EXISTS idx_label_pair_active ON label(pair_id, is_active);
CREATE INDEX IF NOT EXISTS idx_label_conf_active ON label(confidence, is_active, label_value);
CREATE INDEX IF NOT EXISTS idx_search_log_case_sel ON search_log(case_id, reviewed_flag, selected_flag);
CREATE INDEX IF NOT EXISTS idx_embedding_lookup ON embedding(entity_type, entity_id, model_name, model_version);
CREATE INDEX IF NOT EXISTS idx_validation_doc_status ON validation_log(source_doc_id, severity, resolved_status);

-- 匯出 View：每筆舊紀錄（legacy_seq）一列，passages 依 passage_order 排列；無段落輸出 []。
DROP VIEW IF EXISTS v_export_pairs_legacy;
CREATE VIEW v_export_pairs_legacy AS
SELECT p.legacy_seq, p.passage_order, pc.legacy_doc_id AS doc, c.claim_no AS claim, COALESCE(p.legacy_dependent, c.is_dependent) AS dependent,
       COALESCE(p.ref_label_in_doc, r.ref_code_norm) AS ref, ce.element_text AS element, l.label_value AS label, p.legacy_fmt AS fmt,
       rp.para_no, rp.orig_text, COALESCE(rp.trans_text,'') AS trans_text,
       pf.family_id AS _family_id, pf.split_role AS _split_role, l.confidence AS _confidence, l.suggested_weight AS _weight, l.reasoning_type AS _reasoning_type
FROM pair p
JOIN label l ON l.pair_id = p.pair_id AND l.is_active = 1
JOIN patent_case pc ON pc.case_id = p.case_id
JOIN patent_family pf ON pf.family_id = pc.family_id
JOIN source_document sd ON sd.source_doc_id = p.source_doc_id AND sd.is_latest_parse = 1
JOIN claim_element ce ON ce.element_id = p.element_id
JOIN claim c ON c.claim_id = ce.claim_id
JOIN reference r ON r.ref_id = p.ref_id
LEFT JOIN reference_passage rp ON rp.passage_id = p.passage_id
WHERE l.confidence IN ('A','B') AND l.reasoning_type IN ('direct_disclosure','explicit_non_disclosure') AND ce.is_technical = 1;
