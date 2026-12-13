package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func get(t *testing.T, srv *httptest.Server, path string) (*http.Response, string) {
	t.Helper()
	res, err := http.Get(srv.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return res, string(b)
}

func TestServesTheBuiltApp(t *testing.T) {
	srv := httptest.NewServer(handler())
	defer srv.Close()

	res, body := get(t, srv, "/")
	if res.StatusCode != 200 || !strings.Contains(body, "A Physicist's Perspective Scientific Calculator") || !strings.Contains(body, fitStyle) {
		t.Fatalf("index: %d %q", res.StatusCode, body)
	}
	if res, _ := get(t, srv, "/sw.js"); res.StatusCode != 404 {
		t.Fatalf("sw.js should be absent, got %d", res.StatusCode)
	}
	if res, _ := get(t, srv, "/manifest.webmanifest"); res.Header.Get("Content-Type") != "application/manifest+json" {
		t.Fatalf("manifest type %q", res.Header.Get("Content-Type"))
	}
	// Every script the page loads is served as JavaScript.
	for _, part := range strings.Split(body, `src="`)[1:] {
		p := strings.TrimPrefix(part[:strings.Index(part, `"`)], ".")
		res, _ := get(t, srv, p)
		if res.StatusCode != 200 || !strings.Contains(res.Header.Get("Content-Type"), "javascript") {
			t.Fatalf("%s: %d %q", p, res.StatusCode, res.Header.Get("Content-Type"))
		}
	}
}

func TestListensOnLoopbackOnly(t *testing.T) {
	l, err := listen()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	if !strings.HasPrefix(l.Addr().String(), "127.0.0.1:") {
		t.Fatalf("listening on %s", l.Addr())
	}
}
