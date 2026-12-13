//go:build windows

// Command calculator is the Windows desktop version of A Physicist's
// Perspective Scientific Calculator. It serves the built web app (embedded
// in the .exe) from 127.0.0.1 only and shows it in a window drawn by the
// Microsoft Edge WebView2 runtime that ships with Windows 10 and 11. It never
// contacts any other host, so it works fully offline.
package main

import (
	"net/http"
	"os"
	"path/filepath"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

const appName = "A Physicist's Perspective Scientific Calculator"

var (
	user32           = windows.NewLazySystemDLL("user32.dll")
	procMessageBoxW  = user32.NewProc("MessageBoxW")
	procGetDpiSystem = user32.NewProc("GetDpiForSystem")
	procSysParamInfo = user32.NewProc("SystemParametersInfoW")
)

func messageBox(text string) {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString(appName)
	procMessageBoxW.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x10) // MB_ICONERROR
}

// windowSize picks a tall, narrow window that fits on the screen.
func windowSize() (uint, uint) {
	dpi := uintptr(96)
	if procGetDpiSystem.Find() == nil {
		if d, _, _ := procGetDpiSystem.Call(); d > 0 {
			dpi = d
		}
	}
	w, h := 460*int(dpi)/96, 990*int(dpi)/96
	var area struct{ Left, Top, Right, Bottom int32 }
	if r, _, _ := procSysParamInfo.Call(0x0030, 0, uintptr(unsafe.Pointer(&area)), 0); r != 0 { // SPI_GETWORKAREA
		if maxH := int(area.Bottom-area.Top) * 94 / 100; maxH > 0 && h > maxH {
			w = w * maxH / h
			h = maxH
			if minW := 330 * int(dpi) / 96; w < minW {
				w = minW
			}
		}
	}
	return uint(w), uint(h)
}

func main() {
	l, err := listen()
	if err != nil {
		messageBox("The calculator could not start: " + err.Error())
		os.Exit(1)
	}
	go func() { _ = http.Serve(l, handler()) }()

	dataPath := filepath.Join(os.Getenv("LOCALAPPDATA"), "APhysicistsPerspective", "ScientificCalculator")
	w, h := windowSize()
	view := webview2.NewWithOptions(webview2.WebViewOptions{
		AutoFocus: true,
		DataPath:  dataPath,
		WindowOptions: webview2.WindowOptions{
			Title:  appName,
			Width:  w,
			Height: h,
			IconId: 1,
			Center: true,
		},
	})
	if view == nil {
		messageBox("This calculator needs the Microsoft Edge WebView2 Runtime, which comes with Windows 10 and 11 but is missing on this PC.\n\nInstall the \"Evergreen\" WebView2 Runtime from Microsoft's website, then open the calculator again.")
		os.Exit(1)
	}
	defer view.Destroy()
	view.SetTitle(appName)
	view.Navigate("http://" + l.Addr().String() + "/")
	view.Run()
}
