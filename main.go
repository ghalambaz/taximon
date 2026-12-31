// Taximon: the German tax game as its own app, built on Interactive Core.
package main

import (
	"embed"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"

	"github.com/ghalambaz/icore"
	"github.com/ghalambaz/taximon/law"
)

//go:embed track.json widgets.js lessons
var trackFS embed.FS

//go:embed web
var webFS embed.FS

func main() {
	log.SetFlags(0)
	addr := flag.String("addr", "127.0.0.1:7788", "listen address")
	open := flag.Bool("open", false, "open the app window")
	update := flag.Bool("update-laws", false, "download the current tax laws, then exit")
	model := flag.String("model", "claude-opus-5-6", "default Claude model (the AI settings page overrides it)")
	restart := flag.Bool("restart", false, "replace a Taximon that is already running")
	stop := flag.Bool("stop", false, "stop the running Taximon, then exit")
	flag.Parse()
	url := "http://" + *addr
	if *stop {
		if !running(url) {
			log.Print("Taximon is not running.")
			return
		}
		check(stopRunning(url))
		log.Print("Taximon stopped.")
		return
	}

	user, err := os.UserHomeDir()
	check(err)
	home := os.Getenv("TAXIMON_HOME")
	if home == "" {
		home = filepath.Join(user, ".taximon")
	}
	db, err := law.Open(filepath.Join(home, "laws.db"))
	check(err)
	ai, err := newHub(filepath.Join(home, "ai.json"), *model)
	check(err)
	adv := &advisor{db: db, ai: ai}
	if *update {
		check(adv.update())
		return
	}
	if *restart && running(url) {
		check(stopRunning(url))
	}
	listener, err := net.Listen("tcp", *addr)
	// a copy that was just stopped needs a moment to let go of the address
	for i := 0; err != nil && *restart && i < 30; i++ {
		time.Sleep(100 * time.Millisecond)
		listener, err = net.Listen("tcp", *addr)
	}
	if err != nil {
		if *open && running(url) {
			openWindow(url)
			return
		}
		check(err)
	}

	app := icore.NewApp(home)
	check(install(filepath.Join(home, "tracks", "taximon")))
	check(adopt(filepath.Join(user, ".icore", "progress", "taximon.json"), filepath.Join(home, "progress", "taximon.json")))
	web, err := fs.Sub(webFS, "web")
	check(err)
	app.Dashboard(web)
	app.AskContext(adv.lessonContext)
	app.AI(ai)
	app.Routes(adv.routes)
	app.Routes(statementRoutes)
	app.Routes(ai.routes)
	app.Routes((&chats{path: filepath.Join(home, "chats.json")}).routes)
	server := &http.Server{}
	app.Routes(func(m *http.ServeMux) {
		m.HandleFunc("POST /api/quit", stopHandler(server))
		m.HandleFunc("GET /api/taximon", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "taximon") })
	})

	log.Printf("Taximon  %s   data: %s", url, home)
	if *open {
		go openWindow(url)
	}
	handler := app.Handler()
	if local(*addr) {
		handler = onlyLocalNames(handler)
	}
	server.Handler = handler
	if err := server.Serve(listener); !errors.Is(err, http.ErrServerClosed) {
		check(err)
	}
	// Serve returns as soon as stopping begins; give open requests a moment
	time.Sleep(300 * time.Millisecond)
	log.Print("Taximon stopped.")
}

// install writes the lessons built into this program over the old ones.
func install(dir string) error {
	if err := os.RemoveAll(dir); err != nil {
		return err
	}
	return os.CopyFS(dir, trackFS)
}

// adopt copies progress made inside icore, once, when Taximon has none yet.
func adopt(from, to string) error {
	if _, err := os.Stat(to); !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	b, err := os.ReadFile(from)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return os.WriteFile(to, b, 0o600)
}

func running(url string) bool {
	c := http.Client{Timeout: time.Second}
	r, err := c.Get(url + "/api/taximon")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 16))
	return string(b) == "taximon"
}

// openWindow prefers a window without browser bars.
func openWindow(url string) {
	for _, name := range []string{"google-chrome", "chromium", "chromium-browser"} {
		if p, err := exec.LookPath(name); err == nil && exec.Command(p, "--app="+url).Start() == nil {
			return
		}
	}
	name := "xdg-open"
	if runtime.GOOS == "darwin" {
		name = "open"
	}
	_ = exec.Command(name, url).Start()
}

func check(err error) {
	if err != nil {
		log.Fatal("taximon: ", err)
	}
}
