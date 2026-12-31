package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghalambaz/taximon/law"
)

func TestAdvisorAgainstFakeClaude(t *testing.T) {
	var requests []string
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		requests = append(requests, string(b))
		w.Header().Set("Content-Type", "text/event-stream")
		event := func(name, data string) { fmt.Fprintf(w, "event: %s\ndata: %s\n\n", name, data) }
		event("message_start", `{"type":"message_start","message":{"id":"m","type":"message","role":"assistant","model":"x","content":[],"usage":{"input_tokens":1,"output_tokens":1}}}`)
		event("content_block_start", `{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}`)
		event("content_block_delta", `{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"See § 9 EStG and § 4 UStG."}}`)
		event("content_block_stop", `{"type":"content_block_stop","index":0}`)
		event("message_delta", `{"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":5}}`)
		event("message_stop", `{"type":"message_stop"}`)
	}))
	defer api.Close()
	t.Setenv("ANTHROPIC_BASE_URL", api.URL)
	t.Setenv("ANTHROPIC_API_KEY", "test-key")
	db, err := law.Open(filepath.Join(t.TempDir(), "l.db"))
	if err != nil {
		t.Fatal(err)
	}
	h, err := newHub(filepath.Join(t.TempDir(), "ai.json"), "claude-opus-5-6")
	if err != nil {
		t.Fatal(err)
	}
	a := &advisor{db: db, ai: h}
	w := httptest.NewRecorder()
	a.handle(w, httptest.NewRequest("POST", "/api/advisor", strings.NewReader(`{"messages":[{"role":"user","content":"laptop?"}],"numbers":"gross 50000"}`)))
	out := w.Body.String()
	for _, want := range []string{`"type":"sources"`, `"type":"text"`, `"unverified"`, "§ 4 UStG"} {
		if !strings.Contains(out, want) {
			t.Errorf("missing %s in %s", want, out)
		}
	}
	if len(requests) != 2 || !strings.Contains(requests[1], "law_sources") || !strings.Contains(requests[1], "gross 50000") {
		t.Errorf("requests: %v", requests)
	}
}
