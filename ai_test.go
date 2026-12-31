package main

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghalambaz/icore"
)

func TestServicesAgainstStandIns(t *testing.T) {
	var got, auth string
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		got, auth = string(b), r.Header.Get("Authorization")
		switch r.URL.Path {
		case "/chat/completions":
			io.WriteString(w, "data: {\"choices\":[{\"delta\":{\"content\":\"from openai\"}}]}\n\ndata: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n")
		case "/api/chat":
			io.WriteString(w, `{"message":{"content":"from ollama"},"done":false}`+"\n"+`{"done":true}`+"\n")
		case "/models":
			io.WriteString(w, `{"data":[{"id":"models/b"},{"id":"a"}]}`)
		default:
			http.Error(w, "bad key sk-test", 401)
		}
	}))
	defer api.Close()

	// a stand-in for the claude program
	bin := t.TempDir()
	script := "#!/bin/sh\ncat >/dev/null\necho '{\"type\":\"stream_event\",\"event\":{\"delta\":{\"type\":\"text_delta\",\"text\":\"from cli\"}}}'\necho '{\"type\":\"result\",\"is_error\":false,\"result\":\"from cli\"}'\n"
	if err := os.WriteFile(filepath.Join(bin, "claude"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))

	path := filepath.Join(t.TempDir(), "ai.json")
	h, err := newHub(path, "claude-opus-5-6")
	if err != nil {
		t.Fatal(err)
	}
	ask := func() (string, error) {
		var b strings.Builder
		err := h.Answer(context.Background(), "be brief", []icore.Message{{Role: "user", Content: "hi"}}, func(s string) { b.WriteString(s) })
		return b.String(), err
	}
	for _, c := range []struct {
		change
		want string
	}{
		{change{Service: "custom", Base: api.URL, Model: "m", Key: "sk-test"}, "from openai"},
		{change{Service: "ollama", Base: api.URL, Model: "m"}, "from ollama"},
		{change{Service: "claude-code"}, "from cli"},
	} {
		if err := h.save(c.change); err != nil {
			t.Fatal(err)
		}
		if out, err := ask(); err != nil || out != c.want {
			t.Errorf("%s: %q %v", c.Service, out, err)
		}
		if c.Service == "custom" && (auth != "Bearer sk-test" || !strings.Contains(got, "be brief")) {
			t.Errorf("request: %q %s", auth, got)
		}
	}
	if list, err := h.models(context.Background(), "custom"); err != nil || strings.Join(list, ",") != "a,b" {
		t.Errorf("models: %v %v", list, err)
	}
	// the key is private, never shown, and dropped when the address changes
	if i, _ := os.Stat(path); i.Mode().Perm() != 0o600 {
		t.Errorf("mode %v", i.Mode())
	}
	rec := httptest.NewRecorder()
	m := http.NewServeMux()
	h.routes(m)
	m.ServeHTTP(rec, httptest.NewRequest("GET", "/api/ai", nil))
	if strings.Contains(rec.Body.String(), "sk-test") {
		t.Error("key shown to the page")
	}
	_ = h.save(change{Service: "custom", Base: "https://example.test/v1", Model: "m"})
	if _, c := h.get("custom"); c.Key != "" {
		t.Error("key kept for a new address")
	}
	if h.save(change{Service: "custom", Base: "http://example.test", Model: "m"}) == nil {
		t.Error("plain http accepted")
	}
	// errors do not repeat the key
	if err := openAI(context.Background(), saved{Base: api.URL + "/x", Key: "sk-test", Model: "m"}, chat{}, func(string) {}); err == nil || strings.Contains(err.Error(), "sk-test") {
		t.Errorf("error: %v", err)
	}
	guard := onlyLocalNames(m)
	for host, want := range map[string]int{"127.0.0.1:7788": 200, "localhost:7788": 200, "evil.test:7788": 403} {
		r := httptest.NewRequest("GET", "/api/ai", nil)
		r.Host = host
		w := httptest.NewRecorder()
		guard.ServeHTTP(w, r)
		if w.Code != want {
			t.Errorf("%s: %d", host, w.Code)
		}
	}
}
