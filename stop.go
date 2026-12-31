package main

import (
	"context"
	"fmt"
	"net/http"
	"time"
)

// stopHandler shuts the app down. The header keeps other web sites from doing it:
// a browser will not send it across origins.
func stopHandler(s *http.Server) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Course") != "1" {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		fmt.Fprint(w, "stopping")
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			if s.Shutdown(ctx) != nil {
				s.Close()
			}
		}()
	}
}

// stopRunning asks the Taximon at url to stop.
func stopRunning(url string) error {
	req, err := http.NewRequest("POST", url+"/api/quit", nil)
	if err != nil {
		return err
	}
	req.Header.Set("X-Course", "1")
	r, err := (&http.Client{Timeout: 3 * time.Second}).Do(req)
	if err != nil {
		return err
	}
	r.Body.Close()
	if r.StatusCode != http.StatusOK {
		return fmt.Errorf("the running copy is an older version: press Ctrl+C in its terminal once (status %d)", r.StatusCode)
	}
	return nil
}
