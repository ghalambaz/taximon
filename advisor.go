package main

// The advisor: find the paragraphs for a question, then let the chosen AI answer from them.
//   1. The AI turns the question into German search words and likely paragraphs.
//   2. The library returns those paragraphs and the ones they cite (the graph).
//   3. The AI answers from these sources only, and we check what it cites.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/ghalambaz/icore"
	"github.com/ghalambaz/taximon/law"
)

const (
	maxPerSource = 12000 // characters of one paragraph sent to the model
	maxSources   = 90000 // characters of all of them
)

const advisorPrompt = `You are a careful German tax advisor helping one private person with their own taxes.
Answer in the language of the question, in plain words, giving the German terms.

Ground every statement about the law in the sources you are given, and cite them like "§ 9 EStG".
If the sources do not answer the question, say so, say what to look up, and label anything from your own knowledge as not verified.
The sources are the consolidated text as it stood on their date. For an earlier tax year, or a change that applies later, say that the rule may differ.
Administrative guidance (BMF letters) and court decisions are not in the sources; say when they would matter.
Explain legal ways to pay less, with their risks and costs. Never help to hide income or fake documents.
Ask for the facts you need. Say when a Steuerberater is worth it.
End with "Next steps" in at most three short points.`

type advisor struct {
	db *law.DB
	ai *hub

	mu          sync.Mutex
	updating    bool
	done, total int
	last        string
}

func aiReady() bool {
	for _, v := range []string{"ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"} {
		if os.Getenv(v) != "" {
			return true
		}
	}
	dir := os.Getenv("ANTHROPIC_CONFIG_DIR")
	if dir == "" {
		home, _ := os.UserHomeDir()
		dir = filepath.Join(home, ".config", "anthropic")
	}
	e, err := os.ReadDir(filepath.Join(dir, "credentials")) // `ant auth login`; names only
	return err == nil && len(e) > 0
}

// expand turns a question in any language into German search words.
func (a *advisor) expand(ctx context.Context, question string) string {
	var b strings.Builder
	err := a.ai.stream(ctx, "", chat{system: `You prepare a search in German federal tax law. For the question, reply with search input only:
first the paragraphs likely to apply, one per line, written like "§ 9 EStG" (use EStG, AO, UStG, KStG, GewStG ...),
then one line of German legal search words, including compound nouns such as "Einspruchsfrist".`,
		msgs: []icore.Message{{Role: "user", Content: question}}, effort: "low"}, func(s string) { b.WriteString(s) })
	if err != nil {
		log.Printf("advisor, search words: %v", err)
		return ""
	}
	return b.String()
}

type source struct {
	law.Section
	Truncated bool `json:"truncated,omitempty"`
}

func (a *advisor) retrieve(q string, about int64) ([]source, string, error) {
	found, err := a.db.Search(q, 10)
	if err != nil {
		return nil, "", err
	}
	if n, err := a.db.Node(about); about > 0 && err == nil { // the paragraph being read comes first
		n.Section.Why = "the paragraph you are reading"
		rest := found
		found = []law.Section{n.Section}
		for _, s := range rest {
			if s.ID != about {
				found = append(found, s)
			}
		}
	}
	var out []source
	var b strings.Builder
	left, each := maxSources, maxPerSource
	if svc, _ := a.ai.get(""); svc.Kind == "ollama" {
		left, each = 24000, 6000 // local models read much less
	}
	for _, s := range found {
		r := []rune(s.Text)
		most := min(each, left)
		if most < 500 {
			break
		}
		src := source{Section: s}
		if len(r) > most {
			src.Text, src.Truncated = string(r[:most])+" […shortened]", true
		}
		left -= min(len(r), most)
		out = append(out, src)
		fmt.Fprintf(&b, "<source ref=%q title=%q as_of=%q>\n%s\n</source>\n", s.Ref+" "+s.Law, s.Title, date(s.Built), src.Text)
	}
	return out, "<law_sources>\n" + b.String() + "</law_sources>", nil
}

func date(built string) string {
	if len(built) >= 8 {
		return built[:4] + "-" + built[4:6] + "-" + built[6:8]
	}
	return built
}

var cited = regexp.MustCompile(`§§?\s*(\d+[a-z]?)(?:\s+(?:Abs\.|Absatz|Satz|Nr\.|Nummer|Buchstabe|sentence|para\.?)\s*\w+)*\s+([A-ZÄÖÜ][A-Za-z]*(?:StG|StDV|AO|StG\b)|AO|EStG|LStDV|BewG)`)

// unverified lists paragraphs the answer cites that were not among the sources.
func unverified(answer string, sources []source) []string {
	have := map[string]bool{}
	for _, s := range sources {
		abbr, _, _ := strings.Cut(s.Law, " ")
		have[s.Ref+" "+abbr] = true
	}
	var out []string
	for _, m := range cited.FindAllStringSubmatch(answer, -1) {
		if k := "§ " + m[1] + " " + m[2]; !have[k] {
			have[k] = true
			out = append(out, k)
		}
	}
	return out
}

type turn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// POST /api/advisor answers with one JSON object per line.
func (a *advisor) handle(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Messages []turn `json:"messages"`
		Numbers  string `json:"numbers"` // the person's report, only if they ticked the box
		About    int64  `json:"about"`   // the paragraph open in the law book
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&q); err != nil || len(q.Messages) == 0 {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if len(q.Messages) > 12 {
		q.Messages = q.Messages[len(q.Messages)-12:]
	}
	w.Header().Set("Content-Type", "application/x-ndjson")
	enc := json.NewEncoder(w)
	send := func(kind string, v any) {
		_ = enc.Encode(map[string]any{"type": kind, "data": v})
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
	}
	// the last two questions, so that a follow-up such as "and for 2025?" still finds its topic
	var asked []string
	for _, m := range q.Messages {
		if m.Role == "user" {
			asked = append(asked, m.Content)
		}
	}
	question := strings.Join(asked[max(0, len(asked)-2):], "\n")
	svc, cfg := a.ai.get("")
	ready, why := ready(svc, cfg)
	search := question
	if ready {
		search += "\n" + a.expand(r.Context(), question)
	}
	sources, block, err := a.retrieve(search, q.About)
	if err != nil {
		send("error", err.Error())
		return
	}
	send("sources", sources)
	if !ready {
		send("error", "No AI is connected, so these are search results only. "+why+" See AI settings.")
		return
	}
	var msgs []icore.Message
	for i, m := range q.Messages {
		text := m.Content
		if m.Role == "assistant" {
			msgs = append(msgs, icore.Message{Role: "assistant", Content: text})
			continue
		}
		if i == len(q.Messages)-1 {
			if q.Numbers != "" {
				text += "\n\n<my_numbers>\n" + q.Numbers + "\n</my_numbers>"
			}
			text = block + "\n\nToday is " + time.Now().Format("2 January 2006") + ".\n\nQuestion: " + text
		}
		msgs = append(msgs, icore.Message{Role: "user", Content: text})
	}
	var answer strings.Builder
	if err := a.ai.stream(r.Context(), "", chat{advisorPrompt, msgs, "high"}, func(s string) {
		answer.WriteString(s)
		send("text", s)
	}); err != nil {
		log.Printf("advisor: %v", err)
		send("error", "No complete answer: "+err.Error())
		return
	}
	if u := unverified(answer.String(), sources); len(u) > 0 {
		send("unverified", u)
	}
}

// lessonContext grounds the "Ask AI" buttons inside the lessons in the same library.
func (a *advisor) lessonContext(ctx context.Context, question string) string {
	if a.db.Stats().Sections == 0 {
		return ""
	}
	sources, block, err := a.retrieve(question+"\n"+a.expand(ctx, question), 0)
	if err != nil || len(sources) == 0 {
		return ""
	}
	return "Official German law texts that may apply. Cite them when you use them:\n" + block
}

func (a *advisor) update() error {
	a.mu.Lock()
	if a.updating {
		a.mu.Unlock()
		return errors.New("an update is already running")
	}
	a.updating, a.done, a.total, a.last = true, 0, 0, ""
	a.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()
	rep, err := a.db.Update(ctx, func(done, total int) {
		a.mu.Lock()
		a.done, a.total = done, total
		a.mu.Unlock()
	})
	msg := fmt.Sprintf("%d laws checked, %d changed, %d without text", rep.Checked, len(rep.Changed), len(rep.Failed))
	if err != nil {
		msg = "Update stopped: " + err.Error()
	}
	a.mu.Lock()
	a.updating, a.last = false, msg
	a.mu.Unlock()
	log.Println("laws:", msg)
	return err
}

func (a *advisor) routes(m *http.ServeMux) {
	reply := func(w http.ResponseWriter, v any, err error) {
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(v)
	}
	m.HandleFunc("GET /api/laws", func(w http.ResponseWriter, r *http.Request) {
		a.mu.Lock()
		state := map[string]any{"updating": a.updating, "done": a.done, "total": a.total, "last": a.last}
		a.mu.Unlock()
		svc, cfg := a.ai.get("")
		ok, _ := ready(svc, cfg)
		state["stats"], state["ai"], state["model"] = a.db.Stats(), ok, cfg.Model
		state["service"], state["local"] = svc.Name, svc.Kind == "ollama"
		reply(w, state, nil)
	})
	m.HandleFunc("GET /api/laws/sources", func(w http.ResponseWriter, r *http.Request) {
		laws, failed, err := a.db.Sources()
		reply(w, map[string]any{"laws": laws, "failed": failed}, err)
	})
	m.HandleFunc("POST /api/laws/update", func(w http.ResponseWriter, r *http.Request) {
		go func() { _ = a.update() }()
		w.WriteHeader(http.StatusAccepted)
	})
	m.HandleFunc("GET /api/lawbook", func(w http.ResponseWriter, r *http.Request) {
		list, err := a.db.Book()
		reply(w, map[string]any{"categories": law.Categories, "laws": list}, err)
	})
	m.HandleFunc("GET /api/lawbook/{slug}", func(w http.ResponseWriter, r *http.Request) {
		list, err := a.db.Contents(r.PathValue("slug"), r.URL.Query().Has("full"))
		reply(w, list, err)
	})
	m.HandleFunc("GET /api/laws/search", func(w http.ResponseWriter, r *http.Request) {
		found, err := a.db.Search(r.URL.Query().Get("q"), 20)
		for i := range found {
			if t := []rune(found[i].Text); len(t) > 220 {
				found[i].Text = string(t[:220]) + "…"
			}
		}
		reply(w, found, err)
	})
	m.HandleFunc("GET /api/laws/node", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		id, err := strconv.ParseInt(q.Get("id"), 10, 64)
		if q.Has("law") {
			id, err = a.db.ID(q.Get("law"), q.Get("ref"))
		}
		if err != nil {
			reply(w, nil, err)
			return
		}
		n, err := a.db.Node(id)
		reply(w, n, err)
	})
	m.HandleFunc("POST /api/advisor", a.handle)
}
