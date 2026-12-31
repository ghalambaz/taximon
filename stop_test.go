package main

import (
	"net"
	"net/http"
	"testing"
)

func TestStop(t *testing.T) {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s := &http.Server{}
	s.Handler = stopHandler(s)
	done := make(chan error)
	go func() { done <- s.Serve(l) }()
	url := "http://" + l.Addr().String()
	r, err := http.Post(url+"/api/quit", "text/plain", nil)
	if err != nil || r.StatusCode != http.StatusForbidden {
		t.Fatalf("without the header: %v %v", r, err)
	}
	if err := stopRunning(url); err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != http.ErrServerClosed {
		t.Fatal(err)
	}
}
