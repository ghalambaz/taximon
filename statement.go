package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Rows of the Lohnsteuerbescheinigung that Taximon can use: row number, a word the
// row's text must contain, and the field on the statement page.
var statementRows = []struct{ row, word, key string }{
	{"3", "bruttoarbeitslohn", "gross"}, {"4", "lohnsteuer", "lst"}, {"5", "solidarit", "soliPaid"}, {"6", "kirchensteuer", "churchPaid"},
	{"15", "kurzarbeit", "replacement"}, {"17", "entfernungspauschale", "travel17"}, {"18", "fahrten", "travel18"},
	{"23", "rentenversicherung", "pension"}, {"25", "krankenversicherung", "health"}, {"26", "pflegeversicherung", "care"},
	{"27", "arbeitslosenversicherung", "unemp"},
}

var (
	rowStart = regexp.MustCompile(`(?m)^[ \t]*(\d{1,2})\.[ \t]`)
	// an amount closes its line: "55.000,00", or euros and cents in two columns "55.000 00"
	amount = regexp.MustCompile(`(?m)(?:^|[ \t])(\d{1,3}(?:\.\d{3})+|\d+)(?:,| +)(\d\d)[ \t]*$`)
)

// readStatement finds the amounts in the text of a printed wage statement.
func readStatement(text string) map[string]string {
	starts := rowStart.FindAllStringSubmatchIndex(text, -1)
	found := map[string]string{}
	for i, s := range starts {
		end := len(text)
		if i+1 < len(starts) {
			end = starts[i+1][0]
		}
		row, block := text[s[2]:s[3]], text[s[0]:end]
		for _, r := range statementRows {
			// words may be split over lines with a hyphen
			plain := strings.ToLower(regexp.MustCompile(`-\s*\n\s*`).ReplaceAllString(block, ""))
			if r.row != row || found[r.key] != "" || !strings.Contains(plain, r.word) {
				continue
			}
			if m := amount.FindStringSubmatch(block); m != nil {
				v, err := strconv.ParseFloat(strings.ReplaceAll(m[1], ".", "")+"."+m[2], 64)
				if err == nil && v > 0 {
					found[r.key] = strconv.FormatFloat(v, 'f', -1, 64)
				}
			}
		}
	}
	return found
}

// pdfText runs pdftotext on this computer; the file is piped through and never stored.
func pdfText(ctx context.Context, pdf []byte) (string, error) {
	path, err := exec.LookPath("pdftotext")
	if err != nil {
		return "", errors.New("reading PDFs needs the pdftotext program (package poppler-utils)")
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, path, "-layout", "-l", "5", "-", "-")
	cmd.Stdin = bytes.NewReader(pdf)
	out, err := cmd.Output()
	if err != nil {
		return "", errors.New("this file could not be read as a PDF")
	}
	return string(out), nil
}

func statementRoutes(m *http.ServeMux) {
	m.HandleFunc("POST /api/statement/pdf", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Course") != "1" {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		pdf, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
		if err != nil {
			http.Error(w, "the file is larger than 8 MB", http.StatusRequestEntityTooLarge)
			return
		}
		text, err := pdfText(r.Context(), pdf)
		if err != nil {
			http.Error(w, err.Error(), http.StatusUnprocessableEntity)
			return
		}
		if strings.TrimSpace(text) == "" {
			http.Error(w, "this PDF is a picture without text (a scan), which Taximon cannot read yet", http.StatusUnprocessableEntity)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(readStatement(text))
	})
}
