package main

// The AI services Taximon can use. The choice and the keys are kept in ai.json
// (readable by you only). Keys are never sent back to the page.

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/ghalambaz/icore"
)

type service struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Kind string `json:"-"`    // "claude", "cli", "openai" (compatible chat API) or "ollama"
	Base string `json:"base"` // API address
	Env  string `json:"env"`  // environment variable that may hold the key
	Note string `json:"note"` // cost and privacy, shown on the settings page
	Edit bool   `json:"edit"` // whether the address can be changed
}

var services = []service{
	{ID: "claude", Name: "Claude (Anthropic)", Kind: "claude", Note: "Sign in with ant auth login, or paste an API key. Billed by use."},
	{ID: "claude-code", Name: "Claude Code on this computer", Kind: "cli", Note: "Uses the Claude Code program and whatever account it is signed in to; it counts against that plan. No key needed."},
	{ID: "openai", Name: "OpenAI (ChatGPT models)", Kind: "openai", Base: "https://api.openai.com/v1", Env: "OPENAI_API_KEY", Note: "API key needed, billed by use."},
	{ID: "gemini", Name: "Google Gemini", Kind: "openai", Base: "https://generativelanguage.googleapis.com/v1beta/openai", Env: "GEMINI_API_KEY", Note: "API key needed. Check Google's data terms for your plan."},
	{ID: "mistral", Name: "Mistral (EU company)", Kind: "openai", Base: "https://api.mistral.ai/v1", Env: "MISTRAL_API_KEY", Note: "API key needed."},
	{ID: "openrouter", Name: "OpenRouter (many models)", Kind: "openai", Base: "https://openrouter.ai/api/v1", Env: "OPENROUTER_API_KEY", Note: "API key needed. Your text passes through OpenRouter to the model's company."},
	{ID: "ollama", Name: "Ollama (on this computer)", Kind: "ollama", Base: "http://127.0.0.1:11434", Note: "Free and private: nothing leaves your computer. Needs Ollama and a downloaded model. Small models make more mistakes.", Edit: true},
	{ID: "custom", Name: "Other (OpenAI-compatible)", Kind: "openai", Note: "For LM Studio, a company server and the like.", Edit: true},
}

type saved struct {
	Model string `json:"model,omitempty"`
	Key   string `json:"key,omitempty"`
	Base  string `json:"base,omitempty"`
}

type settings struct {
	Active   string           `json:"active"`
	Services map[string]saved `json:"services"`
}

type hub struct {
	mu   sync.Mutex
	path string
	s    settings
}

func newHub(path, claudeModel string) (*hub, error) {
	h := &hub{path: path, s: settings{Active: "claude", Services: map[string]saved{}}}
	b, err := os.ReadFile(path)
	if err == nil {
		err = json.Unmarshal(b, &h.s)
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	if h.s.Services == nil {
		h.s.Services = map[string]saved{}
	}
	if c := h.s.Services["claude"]; c.Model == "" {
		c.Model = claudeModel
		h.s.Services["claude"] = c
	}
	return h, nil
}

func find(id string) (service, bool) {
	for _, s := range services {
		if s.ID == id {
			return s, true
		}
	}
	return service{}, false
}

// get returns a service with its saved model, key and address filled in.
func (h *hub) get(id string) (service, saved) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if id == "" {
		id = h.s.Active
	}
	s, ok := find(id)
	if !ok {
		s = services[0]
	}
	c := h.s.Services[s.ID]
	if c.Base == "" || !s.Edit {
		c.Base = s.Base
	}
	if c.Key == "" && s.Env != "" {
		c.Key = os.Getenv(s.Env)
	}
	return s, c
}

// ready says whether a service can be asked, and if not what is missing.
func ready(s service, c saved) (bool, string) {
	switch {
	case s.Kind == "claude" && c.Key == "" && !aiReady():
		return false, "Sign in with ant auth login, or save an API key."
	case s.Kind == "cli":
		if _, err := exec.LookPath("claude"); err != nil {
			return false, "Claude Code is not installed."
		}
	case s.Kind == "openai" && c.Base == "":
		return false, "Enter the address."
	case s.Kind == "openai" && s.ID != "custom" && c.Key == "":
		return false, "Save an API key."
	case (s.Kind == "openai" || s.Kind == "ollama") && c.Model == "":
		return false, "Choose a model."
	}
	return true, ""
}

type chat struct {
	system string
	msgs   []icore.Message
	effort string // "low" or "high", where the service has such a setting
}

// stream sends the chat to a service and passes on the text as it arrives.
func (h *hub) stream(ctx context.Context, id string, q chat, write func(string)) error {
	s, c := h.get(id)
	if ok, why := ready(s, c); !ok {
		return errors.New(why)
	}
	switch s.Kind {
	case "claude":
		return claudeAPI(ctx, c, q, write)
	case "cli":
		return claudeCode(ctx, c, q, write)
	case "ollama":
		return ollama(ctx, c, q, write)
	}
	return openAI(ctx, c, q, write)
}

const cutOff = "\n\n*(The answer was cut off at its length limit.)*"

func claudeAPI(ctx context.Context, c saved, q chat, write func(string)) error {
	var msgs []anthropic.BetaMessageParam
	for _, m := range q.msgs {
		block := anthropic.NewBetaTextBlock(m.Content)
		if m.Role == "assistant" {
			msgs = append(msgs, anthropic.BetaMessageParam{OfAssistant: &anthropic.BetaAssistantMessageParam{
				Content: []anthropic.BetaContentBlockParamUnion{block}}})
		} else {
			msgs = append(msgs, anthropic.NewBetaUserMessage(block))
		}
	}
	var client anthropic.Client
	if c.Key != "" {
		client = newClientWithKey(c.Key)
	} else {
		client = anthropic.NewClient()
	}
	p := anthropic.BetaMessageNewParams{
		Model:     c.Model,
		MaxTokens: 32000,
		System:    []anthropic.BetaTextBlockParam{{Text: q.system, CacheControl: anthropic.NewBetaCacheControlEphemeralParam()}},
		Messages:  msgs,
	}
	if !strings.HasPrefix(c.Model, "claude-haiku") {
		p.OutputConfig = anthropic.BetaOutputConfigParam{Effort: anthropic.BetaOutputConfigEffort(q.effort)}
		p.Fallbacks = anthropic.BetaFallbacksParamOfDefault()
		p.Betas = []anthropic.AnthropicBeta{anthropic.AnthropicBetaServerSideFallback2026_07_01}
	}
	stream := client.Beta.Messages.NewStreaming(ctx, p)
	var stop anthropic.BetaStopReason
	for stream.Next() {
		ev := stream.Current()
		switch e := ev.AsAny().(type) {
		case anthropic.BetaRawContentBlockDeltaEvent:
			if d, ok := e.Delta.AsAny().(anthropic.BetaTextDelta); ok {
				write(d.Text)
			}
		case anthropic.BetaRawMessageDeltaEvent:
			stop = e.Delta.StopReason
		}
	}
	if err := stream.Err(); err != nil {
		return err
	}
	switch stop {
	case anthropic.BetaStopReasonRefusal:
		return errors.New("Claude declined to answer this one")
	case anthropic.BetaStopReasonMaxTokens:
		write(cutOff)
	}
	return nil
}

// claudeCode runs the installed `claude` program with every tool, plugin and
// connector off, so it can only write an answer.
func claudeCode(ctx context.Context, c saved, q chat, write func(string)) error {
	var prompt strings.Builder
	if len(q.msgs) > 1 {
		prompt.WriteString("The chat so far:\n")
		for _, m := range q.msgs[:len(q.msgs)-1] {
			fmt.Fprintf(&prompt, "<%s>\n%s\n</%s>\n", m.Role, m.Content, m.Role)
		}
		prompt.WriteString("\nAnswer this:\n")
	}
	prompt.WriteString(q.msgs[len(q.msgs)-1].Content)
	args := []string{"-p", "--safe-mode", "--tools", "", "--strict-mcp-config", "--no-session-persistence",
		"--output-format", "stream-json", "--verbose", "--include-partial-messages", "--system-prompt", q.system}
	if c.Model != "" {
		args = append(args, "--model", c.Model)
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "claude", args...)
	cmd.Dir = os.TempDir() // no project files around it
	cmd.Stdin = strings.NewReader(prompt.String())
	var errs bytes.Buffer
	cmd.Stderr = &errs
	out, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	wrote, failed := false, ""
	err = lines(out, func(line []byte) {
		var e struct {
			Type    string `json:"type"`
			IsError bool   `json:"is_error"`
			Result  string `json:"result"`
			Event   struct {
				Type  string `json:"type"`
				Delta struct {
					Type string `json:"type"`
					Text string `json:"text"`
				} `json:"delta"`
			} `json:"event"`
		}
		if json.Unmarshal(line, &e) != nil {
			return
		}
		if e.Type == "stream_event" && e.Event.Delta.Type == "text_delta" {
			wrote = true
			write(e.Event.Delta.Text)
		}
		if e.Type == "result" {
			if e.IsError {
				failed = e.Result
			} else if !wrote {
				wrote = true
				write(e.Result)
			}
		}
	})
	werr := cmd.Wait()
	switch {
	case failed != "":
		return errors.New("Claude Code: " + short(failed))
	case werr != nil:
		return fmt.Errorf("Claude Code: %v %s", werr, short(errs.String()))
	case err == nil && !wrote:
		return errors.New("Claude Code gave no answer")
	}
	return err
}

func lines(r io.Reader, each func([]byte)) error {
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 64<<10), 4<<20)
	for sc.Scan() {
		each(sc.Bytes())
	}
	return sc.Err()
}

func short(s string) string {
	s = strings.TrimSpace(s)
	if len(s) > 300 {
		s = s[:300] + "…"
	}
	return s
}

// no redirects: a key must not be passed on to another address
var web = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func call(ctx context.Context, method, address, key string, body any) (*http.Response, error) {
	var r io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		r = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, address, r)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	resp, err := web.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != 200 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 2000))
		resp.Body.Close()
		msg := short(string(b))
		if key != "" {
			msg = strings.ReplaceAll(msg, key, "…")
		}
		return nil, fmt.Errorf("status %d: %s", resp.StatusCode, msg)
	}
	return resp, nil
}

func withSystem(q chat) []icore.Message {
	return append([]icore.Message{{Role: "system", Content: q.system}}, q.msgs...)
}

// openAI speaks the chat completions format that most services accept.
func openAI(ctx context.Context, c saved, q chat, write func(string)) error {
	resp, err := call(ctx, "POST", strings.TrimRight(c.Base, "/")+"/chat/completions", c.Key,
		map[string]any{"model": c.Model, "messages": withSystem(q), "stream": true})
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	finish, failed := "", ""
	err = lines(resp.Body, func(line []byte) {
		data, ok := bytes.CutPrefix(line, []byte("data:"))
		if !ok {
			return
		}
		var part struct {
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
				Finish string `json:"finish_reason"`
			} `json:"choices"`
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(bytes.TrimSpace(data), &part) != nil {
			return
		}
		failed += part.Error.Message
		if len(part.Choices) > 0 {
			write(part.Choices[0].Delta.Content)
			finish += part.Choices[0].Finish
		}
	})
	switch {
	case err != nil:
		return err
	case failed != "":
		return errors.New(short(failed))
	case finish == "":
		return errors.New("the answer stopped early")
	case finish == "length":
		write(cutOff)
	}
	return nil
}

func ollama(ctx context.Context, c saved, q chat, write func(string)) error {
	size := len(q.system)
	for _, m := range q.msgs {
		size += len(m.Content)
	}
	// Ollama's default window is small and would silently drop the law texts
	window := min(max(size/3+4000, 8192), 32768)
	resp, err := call(ctx, "POST", strings.TrimRight(c.Base, "/")+"/api/chat", "",
		map[string]any{"model": c.Model, "messages": withSystem(q), "stream": true, "options": map[string]int{"num_ctx": window}})
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	done := false
	err = lines(resp.Body, func(line []byte) {
		var part struct {
			Message icore.Message `json:"message"`
			Done    bool          `json:"done"`
		}
		if json.Unmarshal(line, &part) == nil {
			write(part.Message.Content)
			done = done || part.Done
		}
	})
	if err == nil && !done {
		err = errors.New("the answer stopped early")
	}
	return err
}

// models asks the service which models it offers, so none is guessed here.
func (h *hub) models(ctx context.Context, id string) ([]string, error) {
	s, c := h.get(id)
	switch s.Kind {
	case "claude":
		return []string{"claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"}, nil
	case "cli":
		return []string{"", "opus", "sonnet", "haiku"}, nil
	}
	if c.Base == "" || (s.Kind == "openai" && s.ID != "custom" && c.Key == "") {
		return nil, errors.New("save the key or address first")
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	path := "/models"
	if s.Kind == "ollama" {
		path = "/api/tags"
	}
	resp, err := call(ctx, "GET", strings.TrimRight(c.Base, "/")+path, c.Key, nil)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var list struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
		Models []struct {
			Name string `json:"name"`
		} `json:"models"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&list); err != nil {
		return nil, err
	}
	var out []string
	for _, m := range list.Data {
		out = append(out, strings.TrimPrefix(m.ID, "models/"))
	}
	for _, m := range list.Models {
		out = append(out, m.Name)
	}
	sort.Strings(out)
	return out, nil
}

// Status and Answer make the lessons' "Ask AI" use the same choice.
func (h *hub) Status() (string, string) {
	s, c := h.get("")
	if ok, _ := ready(s, c); !ok {
		return "off", ""
	}
	if c.Model == "" {
		return s.Name, "default model"
	}
	if s.ID == "claude" || s.ID == "ollama" {
		return s.ID, c.Model
	}
	return s.Name, c.Model
}

func (h *hub) Answer(ctx context.Context, system string, msgs []icore.Message, write func(string)) error {
	return h.stream(ctx, "", chat{system, msgs, "low"}, write)
}

type change struct {
	Service   string `json:"service"`
	Model     string `json:"model"`
	Key       string `json:"key"` // empty = keep
	RemoveKey bool   `json:"removeKey"`
	Base      string `json:"base"`
}

func local(host string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return host == "localhost" || (ip != nil && ip.IsLoopback())
}

func (h *hub) save(c change) error {
	s, ok := find(c.Service)
	if !ok {
		return errors.New("unknown service")
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	v := h.s.Services[s.ID]
	if s.Edit {
		base := strings.TrimRight(strings.TrimSpace(c.Base), "/")
		if base != "" {
			u, err := url.Parse(base)
			if err != nil || u.Host == "" || (u.Scheme != "https" && !(u.Scheme == "http" && local(u.Host))) {
				return errors.New("the address must start with https://, or http:// for this computer")
			}
		}
		if base != v.Base {
			v.Key, v.Base = "", base // a key belongs to the address it was typed for
		}
	}
	v.Model = strings.TrimSpace(c.Model)
	if k := strings.TrimSpace(c.Key); k != "" {
		v.Key = k
	}
	if c.RemoveKey {
		v.Key = ""
	}
	h.s.Services[s.ID], h.s.Active = v, s.ID
	b, err := json.MarshalIndent(h.s, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(h.path), 0o755); err != nil {
		return err
	}
	tmp := h.path + ".tmp"
	_ = os.Remove(tmp)
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, h.path)
}

// view is what the settings page sees: never a key, only whether there is one.
func (h *hub) view() map[string]any {
	var list []map[string]any
	for _, s := range services {
		h.mu.Lock()
		v := h.s.Services[s.ID]
		h.mu.Unlock()
		full, c := h.get(s.ID)
		ok, why := ready(full, c)
		list = append(list, map[string]any{"id": s.ID, "name": s.Name, "note": s.Note, "edit": s.Edit, "takesKey": s.Kind == "claude" || s.Kind == "openai",
			"model": v.Model, "base": c.Base, "savedKey": v.Key != "", "envKey": s.Env != "" && os.Getenv(s.Env) != "", "env": s.Env, "ready": ok, "why": why})
	}
	a, _ := h.get("")
	return map[string]any{"active": a.ID, "services": list}
}

func (h *hub) routes(m *http.ServeMux) {
	reply := func(w http.ResponseWriter, v any, err error) {
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(v)
	}
	m.HandleFunc("GET /api/ai", func(w http.ResponseWriter, r *http.Request) { reply(w, h.view(), nil) })
	m.HandleFunc("GET /api/ai/models", func(w http.ResponseWriter, r *http.Request) {
		list, err := h.models(r.Context(), r.URL.Query().Get("service"))
		reply(w, list, err)
	})
	m.HandleFunc("POST /api/ai", func(w http.ResponseWriter, r *http.Request) {
		var c change
		err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&c)
		if err == nil {
			err = h.save(c)
		}
		if err != nil {
			reply(w, nil, err)
			return
		}
		log.Printf("AI service: %s", c.Service)
		reply(w, h.view(), nil)
	})
}

// onlyLocalNames refuses requests that reach this computer under a foreign name,
// which is how a web page could try to read a local app (DNS rebinding).
func onlyLocalNames(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !local(r.Host) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
