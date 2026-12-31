package law

import (
	"fmt"
	"strings"
)

// Related laws are not tax laws by name, but tax questions lead into them:
// civil and company law, social insurance, work, family benefits, procedure.
var related = map[string]bool{}

func init() {
	for _, s := range strings.Fields(`gg bgb hgb gmbhg aktg geng partgg umwg_1995 inso gewo kagb sgb_3 sgb_4 sgb_5 sgb_6 sgb_11 svev
		beeg betravg altzertg lpartg brkg_2005 bukg_1990 vwvfg vwzg_2005 baf_g wogg uhvorschg kschg tzbfg entgfg milog pflegezg astg minstg`) {
		related[s] = true
	}
}

// Categories in the order the law book shows them.
var Categories = []string{"Income and wage tax", "Business and sales tax", "Investments", "Property, inheritance and gifts",
	"Procedure, courts and advisors", "Work and social insurance", "Family and benefits", "Civil and company law", "Other taxes and duties"}

func category(slug string) string {
	has := func(prefixes string) bool {
		for _, p := range strings.Fields(prefixes) {
			if strings.HasPrefix(slug, p) {
				return true
			}
		}
		return false
	}
	switch {
	case has("sgb_ svev betravg altzertg milog kschg tzbfg entgfg brkg bukg vermbg"):
		return Categories[5]
	case has("bkgg beeg baf_g wogg uhvorschg lpartg pflegezg"):
		return Categories[6]
	case has("bgb hgb gmbhg aktg geng partgg umwg_ inso gewo"):
		return Categories[7]
	case has("estg estdv lstdv lsta solz ekst kist"):
		return Categories[0]
	case has("kstg kstdv gewst ustg ustdv ust umwst astg einfust minstg"):
		return Categories[1]
	case has("invst kagb finzustg fzulg"):
		return Categories[2]
	case has("erbst grest grstg bewg grsteuer"):
		return Categories[3]
	case has("ao_ aoeg fgo fvg stber dvstb gg vwvfg vwzg stdav steuerid"):
		return Categories[4]
	}
	return Categories[8]
}

// Law is one law of the book.
type Law struct {
	Slug     string `json:"slug"`
	Abbr     string `json:"abbr"`
	Title    string `json:"title"`
	Category string `json:"category"`
	Built    string `json:"built"`
	Sections int    `json:"sections"`
}

// Entry is one paragraph in a law's table of contents (with its text when the whole law is read).
type Entry struct {
	ID      int64  `json:"id"`
	Ref     string `json:"ref"`
	Title   string `json:"title"`
	Chapter string `json:"chapter"`
	Text    string `json:"text,omitempty"`
}

// Book lists every law by category.
func (d *DB) Book() ([]Law, error) {
	rows, err := d.sql.Query(`SELECT l.slug, l.abbr, l.title, l.built, count(s.id) FROM laws l
		LEFT JOIN sections s ON s.slug = l.slug GROUP BY l.slug ORDER BY l.abbr`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Law{}
	for rows.Next() {
		var l Law
		if err := rows.Scan(&l.Slug, &l.Abbr, &l.Title, &l.Built, &l.Sections); err != nil {
			return nil, err
		}
		l.Category = category(l.Slug)
		list = append(list, l)
	}
	return list, rows.Err()
}

// Contents returns the paragraphs of one law in their order.
func (d *DB) Contents(slug string, withText bool) ([]Entry, error) {
	text := "''"
	if withText {
		text = "text"
	}
	rows, err := d.sql.Query(`SELECT id, ref, title, chapter, `+text+` FROM sections WHERE slug = ? ORDER BY id`, slug)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Entry{}
	for rows.Next() {
		var e Entry
		if err := rows.Scan(&e.ID, &e.Ref, &e.Title, &e.Chapter, &e.Text); err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, rows.Err()
}

// ID finds a paragraph by law and reference; "9" means "§ 9".
func (d *DB) ID(slug, ref string) (int64, error) {
	var id int64
	err := d.sql.QueryRow(`SELECT id FROM sections WHERE slug = ?1 AND (ref = ?2 OR ref = '§ ' || ?2) LIMIT 1`, slug, ref).Scan(&id)
	if err != nil {
		return 0, fmt.Errorf("%s has no paragraph %q", slug, ref)
	}
	return id, nil
}

// relatedSQL is the list for queries; the names are fixed above.
func relatedSQL() string {
	var q []string
	for s := range related {
		q = append(q, "'"+s+"'")
	}
	return strings.Join(q, ",")
}
