package main

import (
	"encoding/json"
	"io/fs"
	"regexp"
	"strings"
	"testing"
)

// every chapter exists in both languages, and only needs chapters before it
func TestCourseBook(t *testing.T) {
	read := func(name string) []byte {
		b, err := fs.ReadFile(webFS, "web/book/"+name)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	var meta struct {
		Chapters []struct {
			ID    string   `json:"id"`
			Needs []string `json:"needs"`
		} `json:"chapters"`
	}
	if err := json.Unmarshal(read("meta.json"), &meta); err != nil {
		t.Fatal(err)
	}
	var terms [][4]string
	if err := json.Unmarshal(read("glossary.json"), &terms); err != nil {
		t.Fatal(err)
	}
	head := regexp.MustCompile(`(?m)^=== (\w+)$`)
	link := regexp.MustCompile(`\(/laws\.html#[a-z0-9_]+/\w+\)`)
	links := map[string]string{}
	for _, lang := range []string{"en.md", "fa.md"} {
		text := string(read(lang))
		var ids []string
		for _, m := range head.FindAllStringSubmatch(text, -1) {
			ids = append(ids, m[1])
		}
		seen := map[string]bool{}
		for i, c := range meta.Chapters {
			if i >= len(ids) || ids[i] != c.ID {
				t.Fatalf("%s: chapter %d should be %s", lang, i+1, c.ID)
			}
			for _, n := range c.Needs {
				if !seen[n] {
					t.Errorf("%s needs %s, which comes later", c.ID, n)
				}
			}
			seen[c.ID] = true
		}
		links[lang] = strings.Join(link.FindAllString(text, -1), "")
	}
	if links["en.md"] == "" || len(links["en.md"]) < len(links["fa.md"]) {
		t.Errorf("law links differ: %d and %d", len(links["en.md"]), len(links["fa.md"]))
	}
}
