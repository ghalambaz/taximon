package main

import (
	"reflect"
	"testing"
)

func TestReadStatement(t *testing.T) {
	text := `
 1. Bescheinigungszeitraum                                        01.01. - 31.12.
 3. Bruttoarbeitslohn einschl. Sachbezüge ohne 9. und 10.              55.000,00
 4. Einbehaltene Lohnsteuer von 3.                                      9.500 00
 5. Einbehaltener Solidaritätszuschlag von 3.                               0,00
17. Steuerfreie Arbeitgeberleistungen, die auf die
    Entfernungspauschale anzurechnen sind                                 756,00
23. Arbeitnehmeranteil a) zur gesetzlichen Rentenver-
    sicherung                                                           5.115,00
25. Arbeitnehmerbeiträge zur gesetzlichen Krankenversicherung           4.700,00
27. Arbeitnehmerbeiträge zur Arbeitslosenversicherung
`
	want := map[string]string{"gross": "55000", "lst": "9500", "travel17": "756", "pension": "5115", "health": "4700"}
	if got := readStatement(text); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
}
