package law

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

// Source is the official publication of federal law by the Federal Ministry of Justice.
const Source = "https://www.gesetze-im-internet.de"

// wanted picks the tax laws out of the index of all federal laws, by title.
var wanted = regexp.MustCompile(`(?i)steuer($|[^u]|u[^n])|abgabenordnung|finanzgericht|finanzverwaltung|bewertungsgesetz|solidaritäts|kindergeld|vermögensbildung`)

type entry struct{ slug, title string }

type norm struct{ abbr, ref, title, chapter, text string }

type parsed struct {
	abbr, built string
	norms       []norm
}

func get(ctx context.Context, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "law-importer")
	c := http.Client{Timeout: 90 * time.Second}
	r, err := c.Do(req)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, fmt.Errorf("%s: status %d", url, r.StatusCode)
	}
	return io.ReadAll(io.LimitReader(r.Body, 60<<20))
}

func index(ctx context.Context) ([]entry, error) {
	b, err := get(ctx, Source+"/gii-toc.xml")
	if err != nil {
		return nil, err
	}
	var toc struct {
		Items []struct {
			Title string `xml:"title"`
			Link  string `xml:"link"`
		} `xml:"item"`
	}
	if err := xml.Unmarshal(b, &toc); err != nil {
		return nil, err
	}
	slugRe := regexp.MustCompile(`/([a-z0-9_.+-]+)/xml\.zip$`)
	var out []entry
	for _, it := range toc.Items {
		if m := slugRe.FindStringSubmatch(it.Link); m != nil && (wanted.MatchString(it.Title) || related[m[1]]) {
			out = append(out, entry{m[1], strings.Join(strings.Fields(it.Title), " ")})
		}
	}
	return out, nil
}

// xmlFromZip reads the law's XML in memory; nothing is unpacked to disk.
func xmlFromZip(b []byte) ([]byte, error) {
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return nil, err
	}
	for _, f := range z.File {
		if strings.HasSuffix(f.Name, ".xml") {
			r, err := f.Open()
			if err != nil {
				return nil, err
			}
			defer r.Close()
			return io.ReadAll(io.LimitReader(r, 100<<20))
		}
	}
	return nil, errors.New("no XML in zip")
}

// parse reads the gesetze-im-internet format: one <norm> per paragraph.
func parse(b []byte) (parsed, error) {
	var p parsed
	d := xml.NewDecoder(bytes.NewReader(b))
	d.Entity = xml.HTMLEntity
	var n norm
	var path []string
	var text strings.Builder
	var chapter []string
	inText := func() bool {
		body, foot := false, false
		for _, e := range path {
			body = body || e == "text"
			foot = foot || e == "fussnoten" || e == "Footnotes"
		}
		return body && !foot
	}
	for {
		tok, err := d.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return p, err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			path = append(path, t.Name.Local)
			switch t.Name.Local {
			case "dokumente":
				for _, a := range t.Attr {
					if a.Name.Local == "builddate" {
						p.built = a.Value
					}
				}
			case "norm":
				n, chapter = norm{}, nil
				text.Reset()
			case "BR", "P", "DT", "row":
				if inText() {
					text.WriteString("\n")
				}
			case "DD", "entry":
				if inText() {
					text.WriteString(" ")
				}
			}
		case xml.EndElement:
			if len(path) > 0 {
				path = path[:len(path)-1]
			}
			if t.Name.Local == "norm" {
				if p.abbr == "" {
					p.abbr = n.abbr
				}
				n.text = tidy(text.String())
				n.chapter = strings.Join(chapter, " ")
				if n.ref != "" && n.ref != "Inhaltsübersicht" && n.text != "" {
					p.norms = append(p.norms, n)
				}
			}
		case xml.CharData:
			s := string(t)
			switch {
			case inText():
				text.WriteString(s)
			case len(path) == 0:
			case path[len(path)-1] == "jurabk" && n.abbr == "":
				n.abbr = s
			case path[len(path)-1] == "enbez":
				n.ref += s
			case path[len(path)-1] == "titel":
				if len(path) > 1 && path[len(path)-2] == "gliederungseinheit" {
					chapter = append(chapter, s)
				} else {
					n.title += s
				}
			}
		}
	}
	if len(p.norms) == 0 {
		return p, errors.New("no paragraphs found")
	}
	return p, nil
}

var blank = regexp.MustCompile(`[ \t]+`)
var lines = regexp.MustCompile(`\s*\n\s*`)

func tidy(s string) string {
	return strings.TrimSpace(lines.ReplaceAllString(blank.ReplaceAllString(s, " "), "\n"))
}

// Report is the result of one update.
type Report struct {
	Checked int      `json:"checked"`
	Changed []string `json:"changed"`
	Failed  []string `json:"failed"`
}

// Update downloads the current text of every tax law and stores what changed.
// Paragraphs that are replaced are kept in the history table.
func (d *DB) Update(ctx context.Context, progress func(done, total int)) (Report, error) {
	var rep Report
	list, err := index(ctx)
	if err != nil {
		return rep, err
	}
	if len(list) < 20 {
		return rep, fmt.Errorf("the law index lists only %d tax laws; has its format changed?", len(list))
	}
	today := time.Now().Format("2006-01-02")
	for i, e := range list {
		if err := ctx.Err(); err != nil {
			return rep, err
		}
		changed, err := d.one(ctx, e, today)
		rep.Checked++
		if err != nil {
			rep.Failed = append(rep.Failed, e.slug+": "+err.Error())
		} else if changed {
			rep.Changed = append(rep.Changed, e.slug)
		}
		if progress != nil {
			progress(i+1, len(list))
		}
		time.Sleep(100 * time.Millisecond) // be polite to the server
	}
	if len(rep.Changed) > 0 {
		if err := d.link(); err != nil {
			return rep, err
		}
	}
	failed, _ := json.Marshal(rep.Failed)
	if _, err := d.sql.Exec(`INSERT OR REPLACE INTO meta VALUES('failed', ?)`, string(failed)); err != nil {
		return rep, err
	}
	if len(rep.Failed) < len(list)/2 {
		_, err = d.sql.Exec(`INSERT OR REPLACE INTO meta VALUES('updated', ?)`, today)
	}
	return rep, err
}

func (d *DB) one(ctx context.Context, e entry, today string) (bool, error) {
	z, err := get(ctx, Source+"/"+e.slug+"/xml.zip")
	if err != nil {
		return false, err
	}
	b, err := xmlFromZip(z)
	if err != nil {
		return false, err
	}
	sum := sha256.Sum256(b)
	sha := hex.EncodeToString(sum[:])
	var old string
	_ = d.sql.QueryRow(`SELECT sha FROM laws WHERE slug=?`, e.slug).Scan(&old)
	if old == sha {
		return false, nil
	}
	p, err := parse(b)
	if err != nil {
		return false, err
	}
	return true, d.store(e, p, sha, today)
}

func (d *DB) store(e entry, p parsed, sha, today string) error {
	tx, err := d.sql.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// keep every old paragraph whose text is not in the new version
	now := map[string]bool{}
	for _, n := range p.norms {
		now[n.ref+"\x00"+n.text] = true
	}
	rows, err := tx.Query(`SELECT ref, title, text FROM sections WHERE slug=?`, e.slug)
	if err != nil {
		return err
	}
	var gone [][3]string
	for rows.Next() {
		var r [3]string
		if err := rows.Scan(&r[0], &r[1], &r[2]); err != nil {
			rows.Close()
			return err
		}
		if !now[r[0]+"\x00"+r[2]] {
			gone = append(gone, r)
		}
	}
	rows.Close()
	for _, r := range gone {
		if _, err := tx.Exec(`INSERT INTO history VALUES(?,?,?,?,?)`, e.slug, r[0], r[1], r[2], today); err != nil {
			return err
		}
	}
	for _, q := range []string{`DELETE FROM fts WHERE rowid IN (SELECT id FROM sections WHERE slug=?)`,
		`DELETE FROM sections WHERE slug=?`} {
		if _, err := tx.Exec(q, e.slug); err != nil {
			return err
		}
	}
	for _, n := range p.norms {
		res, err := tx.Exec(`INSERT INTO sections(slug,ref,title,chapter,text) VALUES(?,?,?,?,?)`, e.slug, n.ref, n.title, n.chapter, n.text)
		if err != nil {
			return err
		}
		id, _ := res.LastInsertId()
		if _, err := tx.Exec(`INSERT INTO fts(rowid,abbr,ref,title,text) VALUES(?,?,?,?,?)`, id, p.abbr, n.ref, n.title, n.text); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`INSERT OR REPLACE INTO laws VALUES(?,?,?,?,?,?)`, e.slug, p.abbr, e.title, p.built, sha, today); err != nil {
		return err
	}
	return tx.Commit()
}
