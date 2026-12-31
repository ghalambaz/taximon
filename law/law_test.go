package law

import (
	"path/filepath"
	"reflect"
	"testing"
)

func TestCitations(t *testing.T) {
	for text, want := range map[string][]string{
		"nach § 9 Absatz 1 Satz 3 Nummer 4":     {"9"},
		"die §§ 10, 10a und 33 gelten":          {"10", "10a", "33"},
		"§ 10 Absatz 1, 2 und 3 sowie § 4 gilt": {"10", "4"},
		"der §§ 3 bis 6":                        {"3", "6"},
	} {
		var got []string
		for _, c := range citations(text) {
			got = append(got, c.nums...)
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("%q: got %v, want %v", text, got, want)
		}
	}
}

const sample = `<dokumente builddate="20261201"><norm><metadaten><jurabk>EStG</jurabk></metadaten></norm>
<norm><metadaten><jurabk>EStG</jurabk><enbez>§ 9</enbez><titel>Werbungskosten</titel></metadaten>
<textdaten><text><Content><P>Werbungskosten sind Aufwendungen. § 9a gilt.</P></Content></text></textdaten></norm>
<norm><metadaten><jurabk>EStG</jurabk><enbez>§ 9a</enbez><titel>Pauschbeträge</titel></metadaten>
<textdaten><text><Content><P>Arbeitnehmer-Pauschbetrag von 1 230 Euro.</P></Content></text></textdaten></norm></dokumente>`

func TestStoreSearchGraphHistory(t *testing.T) {
	d, err := Open(filepath.Join(t.TempDir(), "laws.db"))
	if err != nil {
		t.Fatal(err)
	}
	p, err := parse([]byte(sample))
	if err != nil {
		t.Fatal(err)
	}
	e := entry{"estg", "Einkommensteuergesetz"}
	for _, step := range []error{d.store(e, p, "a", "2026-01-01"), d.link()} {
		if step != nil {
			t.Fatal(step)
		}
	}
	got, err := d.Search("Werbungskosten", 1)
	if err != nil || len(got) != 2 || got[0].Ref != "§ 9" || got[1].Ref != "§ 9a" {
		t.Fatalf("search: %v %+v", err, got)
	}
	if named, _ := d.Search("was sagt § 9a EStG", 3); named[0].Ref != "§ 9a" {
		t.Fatalf("named: %+v", named)
	}
	p.norms[1].text = "Arbeitnehmer-Pauschbetrag von 1 430 Euro."
	if err := d.store(e, p, "b", "2027-01-01"); err != nil {
		t.Fatal(err)
	}
	if s := d.Stats(); s.Old != 1 || s.Sections != 2 {
		t.Fatalf("stats: %+v", s)
	}
}
