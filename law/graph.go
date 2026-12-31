package law

import (
	"regexp"
	"strings"
)

// The graph: an edge means "this paragraph cites that one".

type cite struct {
	nums []string
	law  string // text after the numbers, where the name of the law may stand
}

var tokenRe = regexp.MustCompile(`^\s*(§§?|,|und\b|oder\b|bis\b|sowie\b|Absatz\b|Absätze\b|Abs\.|Satz\b|Sätze\b|Nummer\b|Nummern\b|Nr\.|Buchstabe\b|Buchstaben\b|Halbsatz\b|\d+[a-z]?\b|[a-z]\b)`)

// citations reads "§ 9 Absatz 1 Satz 3", "§§ 10, 10a und 33", "§ 8 der Abgabenordnung".
func citations(text string) []cite {
	var out []cite
	for {
		i := strings.Index(text, "§")
		if i < 0 {
			return out
		}
		text = text[i:]
		m := tokenRe.FindStringSubmatch(text)
		many := m != nil && m[1] == "§§"
		if m == nil {
			text = text[len("§"):]
			continue
		}
		text = text[len(m[0]):]
		var c cite
		sub, section := false, true // section: the next number is a paragraph number
		for {
			m := tokenRe.FindStringSubmatch(text)
			if m == nil {
				break
			}
			t := m[1]
			if t == "§" || t == "§§" {
				if len(c.nums) == 0 {
					break
				}
				sub, section, many = false, true, many || t == "§§"
			} else if t[0] >= '0' && t[0] <= '9' {
				if section && !sub {
					c.nums = append(c.nums, t)
				}
				section = false
			} else if t == "," || t == "und" || t == "oder" || t == "bis" || t == "sowie" {
				section = many && !sub
			} else if len(t) == 1 {
				// a letter after "Buchstabe"
			} else {
				sub, section = true, false
			}
			text = text[len(m[0]):]
		}
		c.law = text[:min(len(text), 90)]
		if len(c.nums) > 0 {
			out = append(out, c)
		}
	}
}

var year = regexp.MustCompile(`\s+(19|20)\d\d$`)

// names maps the ways a law is called in texts to its slug.
type names struct{ abbr, title map[string]string }

var other = regexp.MustCompile(`^\s*(des|der)\s+\S*(\s\S+){0,3}?(gesetz|Gesetz|ordnung|Ordnung|buch|Buch|Abkommen|Richtlinie|Verordnung)`)

// target says which law a citation means; "" when it is a law we don't have.
func (n names) target(after, own, parent string) string {
	s := strings.TrimSpace(after)
	if f := strings.Fields(s); len(f) > 0 {
		if slug, ok := n.abbr[strings.Trim(f[0], ".,;:)")]; ok {
			return slug
		}
		if len(f) > 1 && (f[0] == "des" || f[0] == "der") {
			word := strings.Trim(f[1], ".,;:)")
			for _, w := range []string{word, strings.TrimSuffix(word, "es"), strings.TrimSuffix(word, "s")} {
				if slug, ok := n.title[w]; ok {
					return slug
				}
			}
			if f[0] == "des" && strings.HasPrefix(word, "Gesetzes") {
				return parent // in an ordinance, "des Gesetzes" is the law it belongs to
			}
		}
	}
	if strings.HasPrefix(s, "dieses") || strings.HasPrefix(s, "dieser") || !other.MatchString(s) {
		return own
	}
	return ""
}

// link rebuilds all edges from the texts.
func (d *DB) link() error {
	n := names{map[string]string{}, map[string]string{}}
	rows, err := d.sql.Query(`SELECT slug, abbr, title FROM laws`)
	if err != nil {
		return err
	}
	var slugs []string
	for rows.Next() {
		var slug, abbr, title string
		if err := rows.Scan(&slug, &abbr, &title); err != nil {
			return err
		}
		slugs = append(slugs, slug)
		n.abbr[year.ReplaceAllString(abbr, "")] = slug
		n.title[year.ReplaceAllString(title, "")] = slug
	}
	rows.Close()
	parents := map[string]string{}
	have := map[string]bool{}
	for _, s := range slugs {
		have[s] = true
	}
	for _, s := range slugs { // estdv_1955 -> estg
		if base, _, ok := strings.Cut(s, "dv"); ok {
			for _, p := range slugs {
				if p != s && (p == base+"g" || strings.HasPrefix(p, base+"g_")) {
					parents[s] = p
				}
			}
		}
	}

	type sec struct {
		id         int64
		slug, text string
	}
	ids := map[string]int64{}
	var all []sec
	rows, err = d.sql.Query(`SELECT id, slug, ref, text FROM sections`)
	if err != nil {
		return err
	}
	for rows.Next() {
		var s sec
		var ref string
		if err := rows.Scan(&s.id, &s.slug, &ref, &s.text); err != nil {
			return err
		}
		ids[s.slug+" "+ref] = s.id
		all = append(all, s)
	}
	rows.Close()

	tx, err := d.sql.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM edges`); err != nil {
		return err
	}
	add, err := tx.Prepare(`INSERT OR IGNORE INTO edges VALUES(?,?)`)
	if err != nil {
		return err
	}
	for _, s := range all {
		for _, c := range citations(s.text) {
			to := n.target(c.law, s.slug, parents[s.slug])
			for _, num := range c.nums {
				if dst, ok := ids[to+" § "+num]; ok && dst != s.id {
					if _, err := add.Exec(s.id, dst); err != nil {
						return err
					}
				}
			}
		}
	}
	return tx.Commit()
}
