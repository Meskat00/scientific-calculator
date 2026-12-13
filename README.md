# A Physicist's Perspective Scientific Calculator

A full scientific calculator that runs in your web browser, on Windows and on Android.
It works offline and keeps your settings and memory between uses.

## What it does

- Type fractions, roots and powers the way they look in a textbook.
- Get exact answers such as 7/12, 3√2 or π/3, and switch them to decimals.
- Solve equations, work out integrals, derivatives and sums, and factor numbers.
- Use physical constants and unit conversions.
- Twelve apps: Calculate, Complex, Base-N, Matrix, Vector, Statistics, Distribution,
  Spreadsheet, Table, Equation, Inequality and Ratio.
- Press `?` on the page to see every key and its keyboard shortcut.

## Download

- **Windows:** [APhysicistsPerspective-ScientificCalculator-0.1.0-windows-x64.exe](https://github.com/Meskat00/scientific-calculator/raw/main/downloads/APhysicistsPerspective-ScientificCalculator-0.1.0-windows-x64.exe)
- **Android:** [APhysicistsPerspective-ScientificCalculator-0.1.0-android.apk](https://github.com/Meskat00/scientific-calculator/raw/main/downloads/APhysicistsPerspective-ScientificCalculator-0.1.0-android.apk)

Both files are also in the [downloads](downloads) folder.

### Windows (10 or 11)

1. Download the Windows file above.
2. Double-click it. It is a single file and needs no installing.
3. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**.
   This appears because the file is not signed with a paid certificate.

### Android (5.0 or newer)

1. Download the Android file above on your phone.
2. Open it. If Android asks, allow your browser or file manager to **Install unknown apps**.
3. Tap **Install**. The app appears as **Calculator**.

## Keyboard shortcuts (Windows and browser)

| PC key | Calculator key |
| --- | --- |
| 0–9, `.` | digits, decimal point |
| `+ - * /` | + − × ÷ |
| `^` | power |
| `(` `)` | brackets |
| Enter or `=` | = |
| Backspace | DEL |
| Esc | AC |
| Arrow keys | cursor pad |
| Shift (tap alone) | SHIFT |
| Alt (tap alone) | ALPHA |

## Build from source

You need Node.js 22 or newer.

```
npm ci
npm run dev        # run it in your browser
npm test           # run the tests
npm run build      # build the web version into dist/
```

To build the Windows and Android files:

- `npm run package:windows` makes the `.exe` in `release/` (needs Go).
- `npm run package:android` makes the `.apk` in `release/` (needs a JDK and Ubuntu's
  `android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange` packages).
  The first build makes a signing key in `android/signing/`. Keep it private and keep it
  safe, because later versions must be signed with the same key.

## License

MIT. See [LICENSE](LICENSE).

Not affiliated with or endorsed by any calculator manufacturer.
