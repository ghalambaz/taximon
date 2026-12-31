package law

import "testing"

func TestCategories(t *testing.T) {
	for slug, want := range map[string]string{"estg": Categories[0], "ustg_1980": Categories[1], "erbstg_1974": Categories[3],
		"ao_1977": Categories[4], "sgb_6": Categories[5], "beeg": Categories[6], "bgb": Categories[7], "tabstg_2009": Categories[8]} {
		if got := category(slug); got != want {
			t.Errorf("%s: %s", slug, got)
		}
	}
}
