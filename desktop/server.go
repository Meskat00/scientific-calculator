package main

import (
	"embed"
	"io/fs"
	"net"
	"net/http"
	"strconv"
	"strings"
)

//go:embed all:web
var webFiles embed.FS

// A fixed port keeps the page's origin, and so its saved memory and
// settings, the same from one run to the next. If it is busy (a second copy
// is open) the app takes any free port for that run.
const preferredPort = 38917

// Fits the calculator into the window's height so no scrolling is needed.
const fitStyle = `<style>main{padding:10px 12px 12px}.calc{max-width:min(420px,calc((100vh - 26px) * 380 / 830))}</style>`

func handler() http.Handler {
	sub, err := fs.Sub(webFiles, "web")
	if err != nil {
		panic(err)
	}
	index, err := fs.ReadFile(sub, "index.html")
	if err != nil {
		panic(err)
	}
	page := strings.Replace(string(index), "</head>", fitStyle+"</head>", 1)
	files := http.FileServer(http.FS(sub))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		switch r.URL.Path {
		case "/", "/index.html":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(page))
		case "/sw.js":
			// No offline cache worker here: every file is already inside the .exe.
			http.NotFound(w, r)
		default:
			if strings.HasSuffix(r.URL.Path, ".webmanifest") {
				w.Header().Set("Content-Type", "application/manifest+json")
			}
			files.ServeHTTP(w, r)
		}
	})
}

func listen() (net.Listener, error) {
	if l, err := net.Listen("tcp", "127.0.0.1:"+strconv.Itoa(preferredPort)); err == nil {
		return l, nil
	}
	return net.Listen("tcp", "127.0.0.1:0")
}
