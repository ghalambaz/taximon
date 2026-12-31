// Package law keeps the German federal tax laws in SQLite: every paragraph, a
// full-text index, the graph of who cites whom, and older versions after updates.
package law

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

const schema = `
CREATE TABLE IF NOT EXISTS laws(slug TEXT PRIMARY KEY, abbr TEXT, title TEXT, built TEXT, sha TEXT, fetched TEXT);
CREATE TABLE IF NOT EXISTS sections(id INTEGER PRIMARY KEY, slug TEXT, ref TEXT, title TEXT, chapter TEXT, text TEXT);
CREATE INDEX IF NOT EXISTS sections_ref ON sections(slug, ref);
CREATE TABLE IF NOT EXISTS edges(src INTEGER, dst INTEGER, PRIMARY KEY(src, dst)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS edges_dst ON edges(dst);
CREATE TABLE IF NOT EXISTS history(slug TEXT, ref TEXT, title TEXT, text TEXT, replaced TEXT);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(abbr, ref, title, text, tokenize="unicode61 remove_diacritics 2");
`

// DB is the law library.
type DB struct{ sql *sql.DB }

// Open creates or opens the library file.
func Open(path string) (*DB, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return nil, err
	}
	s, err := sql.Open("sqlite", "file:"+path+"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(10000)")
	if err != nil {
		return nil, err
	}
	if _, err := s.Exec(schema); err != nil {
		return nil, err
	}
	return &DB{s}, nil
}

// Stats says what is in the library.
type Stats struct {
	Laws     int    `json:"laws"`
	Sections int    `json:"sections"`
	Edges    int    `json:"edges"`
	Old      int    `json:"oldVersions"`
	Updated  string `json:"updated"`
}

func (d *DB) Stats() (s Stats) {
	_ = d.sql.QueryRow(`SELECT (SELECT count(*) FROM laws), (SELECT count(*) FROM sections),
		(SELECT count(*) FROM edges), (SELECT count(*) FROM history),
		coalesce((SELECT v FROM meta WHERE k='updated'),'')`).Scan(&s.Laws, &s.Sections, &s.Edges, &s.Old, &s.Updated)
	return s
}

// Imported is one law of the library and where it came from.
type Imported struct {
	Abbr    string `json:"abbr"`
	Title   string `json:"title"`
	URL     string `json:"url"`
	Built   string `json:"built"`
	Fetched string `json:"fetched"`
}

// Sources lists every imported law, and what could not be read at the last update.
func (d *DB) Sources() (laws []Imported, failed []string, err error) {
	rows, err := d.sql.Query(`SELECT abbr, title, slug, built, fetched FROM laws ORDER BY abbr`)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var l Imported
		var slug string
		if err := rows.Scan(&l.Abbr, &l.Title, &slug, &l.Built, &l.Fetched); err != nil {
			return nil, nil, err
		}
		l.URL = Source + "/" + slug + "/"
		laws = append(laws, l)
	}
	var v string
	if d.sql.QueryRow(`SELECT v FROM meta WHERE k='failed'`).Scan(&v) == nil {
		_ = json.Unmarshal([]byte(v), &failed)
	}
	return laws, failed, rows.Err()
}
