package main

// Saved advisor chats, in one file on this computer.

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

type savedChat struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Updated  string `json:"updated"`
	Messages []turn `json:"messages,omitempty"`
}

type chats struct {
	mu   sync.Mutex
	path string
}

var chatID = regexp.MustCompile(`^[a-z0-9]{1,20}$`)

func (c *chats) read() (map[string]savedChat, error) {
	all := map[string]savedChat{}
	b, err := os.ReadFile(c.path)
	if errors.Is(err, os.ErrNotExist) {
		return all, nil
	}
	if err == nil {
		err = json.Unmarshal(b, &all)
	}
	return all, err
}

func (c *chats) write(all map[string]savedChat) error {
	b, err := json.Marshal(all)
	if err != nil {
		return err
	}
	if err := os.WriteFile(c.path+".tmp", b, 0o600); err != nil {
		return err
	}
	return os.Rename(c.path+".tmp", c.path)
}

// change reads, edits and writes the file as one step.
func (c *chats) change(edit func(map[string]savedChat)) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	all, err := c.read()
	if err != nil {
		return err // never overwrite a file that could not be read
	}
	edit(all)
	return c.write(all)
}

func (c *chats) routes(m *http.ServeMux) {
	reply := func(w http.ResponseWriter, v any, err error) {
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(v)
	}
	m.HandleFunc("GET /api/chats", func(w http.ResponseWriter, r *http.Request) {
		c.mu.Lock()
		all, err := c.read()
		c.mu.Unlock()
		list := []savedChat{}
		for _, v := range all {
			v.Messages = nil
			list = append(list, v)
		}
		sort.Slice(list, func(i, j int) bool { return list[i].Updated > list[j].Updated })
		reply(w, list, err)
	})
	m.HandleFunc("GET /api/chats/{id}", func(w http.ResponseWriter, r *http.Request) {
		c.mu.Lock()
		all, err := c.read()
		c.mu.Unlock()
		v, ok := all[r.PathValue("id")]
		if err == nil && !ok {
			http.NotFound(w, r)
			return
		}
		reply(w, v, err)
	})
	m.HandleFunc("PUT /api/chats/{id}", func(w http.ResponseWriter, r *http.Request) {
		v := savedChat{}
		err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&v)
		id := r.PathValue("id")
		if err != nil || !chatID.MatchString(id) || len(v.Messages) == 0 {
			http.Error(w, "bad chat", http.StatusBadRequest)
			return
		}
		title := []rune(strings.Join(strings.Fields(v.Messages[0].Content), " "))
		if len(title) > 60 {
			title = append(title[:60], '…')
		}
		v.ID, v.Title, v.Updated = id, string(title), time.Now().Format("2006-01-02 15:04")
		reply(w, v.ID, c.change(func(all map[string]savedChat) { all[id] = v }))
	})
	m.HandleFunc("DELETE /api/chats/{id}", func(w http.ResponseWriter, r *http.Request) {
		reply(w, "ok", c.change(func(all map[string]savedChat) { delete(all, r.PathValue("id")) }))
	})
}
