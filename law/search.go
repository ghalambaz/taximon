package law

import (
	"fmt"
	"regexp"
	"strings"
)

// Section is one paragraph with the reason it was picked.
type Section struct {
	ID    int64  `json:"id"`
	Slug  string `json:"slug"`
	Law   string `json:"law"`
	Ref   string `json:"ref"`
	Title string `json:"title"`
	Text  string `json:"text"`
	Built string `json:"built"`
	Why   string `json:"why,omitempty"`
}

const cols = `s.id, s.slug, l.abbr, s.ref, s.title, s.text, l.built`
const from = ` FROM sections s JOIN laws l ON l.slug = s.slug `

func (d *DB) query(why, q string, args ...any) ([]Section, error) {
	rows, err := d.sql.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Section
	for rows.Next() {
		s := Section{Why: why}
		if err := rows.Scan(&s.ID, &s.Slug, &s.Law, &s.Ref, &s.Title, &s.Text, &s.Built); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

var named = regexp.MustCompile(`(?:§§?|Anlage)\s*(\d+[a-z]?)(?:\s+(?:Abs\.?|Absatz|Satz|Nr\.?|Nummer)\s*\d+[a-z]?)*\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöü]{1,12})`)
var word = regexp.MustCompile(`[\p{L}]{3,}`)

var stop = map[string]bool{}

func init() {
	for _, w := range strings.Fields(`der die das und oder ist sind ein eine einen mit von für auf bei wie was wann kann ich mein meine
		nicht auch als zur zum dem den des ich wird werden habe haben darf muss viel the and for can what how when are
		estg ustg kstg absatz satz steuer`) {
		stop[w] = true
	}
}

// Search finds paragraphs: first those named in q, then by words (German),
// then paragraphs that the best hits cite (the graph).
func (d *DB) Search(q string, limit int) ([]Section, error) {
	seen := map[int64]bool{}
	var out []Section
	add := func(list []Section, most int) {
		for _, s := range list {
			if !seen[s.ID] && most > 0 {
				seen[s.ID] = true
				out = append(out, s)
				most--
			}
		}
	}
	for _, m := range named.FindAllStringSubmatch(q, 8) {
		l, err := d.query("named in the question", `SELECT `+cols+from+`WHERE (s.ref = '§ '||?1 OR s.ref = 'Anlage '||?1)
			AND (l.abbr = ?2 OR l.abbr LIKE ?2||' %')`, m[1], m[2])
		if err != nil {
			return nil, err
		}
		add(l, 1)
	}
	var terms []string
	have := map[string]bool{}
	for _, w := range word.FindAllString(strings.ToLower(q), -1) {
		if !stop[w] && !have[w] && len(terms) < 24 {
			have[w] = true
			terms = append(terms, `"`+w+`"*`)
		}
	}
	if len(terms) > 0 {
		// title words count most; the main tax laws rank before special ones
		hits, err := d.query("matches the words", `SELECT `+cols+from+`JOIN fts ON fts.rowid = s.id
			WHERE fts MATCH ?1 ORDER BY bm25(fts, 1.0, 1.0, 10.0, 1.0) *
			CASE WHEN s.slug IN ('estg','ao_1977','ustg_1980','kstg_1977','gewstg','estdv_1955','lstdv') THEN 1.6
			WHEN s.slug IN (`+relatedSQL()+`) THEN 0.7 ELSE 1.0 END
			LIMIT ?2`, strings.Join(terms, " OR "), limit)
		if err != nil {
			hits, err = d.query("matches the words", `SELECT `+cols+from+`JOIN fts ON fts.rowid = s.id
				WHERE fts MATCH ?1 ORDER BY bm25(fts, 1.0, 1.0, 10.0, 1.0) LIMIT ?2`, strings.Join(terms, " OR "), limit)
			if err != nil {
				return nil, err
			}
		}
		add(hits, limit)
	}
	for i, s := range append([]Section(nil), out...) {
		if i >= 3 {
			break
		}
		l, err := d.query(fmt.Sprintf("cited by %s %s", s.Ref, s.Law), `SELECT `+cols+from+`JOIN edges e ON e.dst = s.id
			WHERE e.src = ?1 ORDER BY (SELECT count(*) FROM edges x WHERE x.dst = s.id) LIMIT 6`, s.ID)
		if err != nil {
			return nil, err
		}
		add(l, 2)
	}
	return out, nil
}

// Node is a paragraph with its neighbours in the graph.
type Node struct {
	Section
	Cites   []Link `json:"cites"`
	CitedBy []Link `json:"citedBy"`
}

type Link struct {
	ID    int64  `json:"id"`
	Slug  string `json:"slug"`
	Ref   string `json:"ref"`
	Label string `json:"label"`
}

// Node returns one paragraph and what it is linked to.
func (d *DB) Node(id int64) (*Node, error) {
	l, err := d.query("", `SELECT `+cols+from+`WHERE s.id = ?`, id)
	if err != nil || len(l) == 0 {
		return nil, fmt.Errorf("no paragraph %d", id)
	}
	n := &Node{Section: l[0]}
	for _, x := range []struct {
		to       *[]Link
		from, at string
	}{{&n.Cites, "src", "dst"}, {&n.CitedBy, "dst", "src"}} {
		list, err := d.query("", `SELECT `+cols+from+`JOIN edges e ON e.`+x.at+` = s.id WHERE e.`+x.from+` = ? ORDER BY l.abbr, s.id LIMIT 80`, id)
		if err != nil {
			return nil, err
		}
		for _, s := range list {
			*x.to = append(*x.to, Link{s.ID, s.Slug, s.Ref, strings.TrimSpace(s.Ref + " " + s.Law + " " + s.Title)})
		}
	}
	return n, nil
}
