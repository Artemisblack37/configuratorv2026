# Kiibohd Configurator - revived fork

A fork of the [Kiibohd Configurator](https://github.com/kiibohd/configurator) (Input Club keyboards) that **builds and launches again on current macOS (Apple Silicon)**.

The upstream project has had no commits since 2020, its build toolchain no longer installs on modern Node/macOS, and the hosted servers it depended on are gone. If you landed here because the old app is flagged by macOS, won't build, or can't load layouts, this branch is for you.

> Status: community fork, **not** maintained by or affiliated with Input Club. Use at your own risk. Flashing firmware can leave a keyboard unresponsive until you re-enter bootloader mode.

## What works, what doesn't

Tested on **macOS (Apple Silicon), Node 20, with an Input Club K-Type**. Nothing else has been tested.

| | Status |
|---|---|
| Build the app (`npm run dist:dir`) and launch it | Works, no console errors on launch |
| Bundled layouts (K-Type, Kira, WhiteFox, Infinity, Ergodox, ...) | Loaded from `static/layouts/` instead of a server. Not exercised by hand in the UI |
| Flashing a prebuilt `.dfu.bin` with `dfu-util` | Works (done from the command line, not from the app's Flash tab) |
| In-app flashing, device detection UI | Ported to the new `usb` 2.x API, **untested with hardware** |
| **Compiling firmware from the layout editor** | **Does not work.** It needs a KiiConf server; the original `vash.input.club` is offline. See "Custom firmware" below for the manual route |
| Windows / Linux | Untested |

### What changed from upstream

- Electron 8 -> 33, `node-sass` -> `sass`, `usb` 1.x -> 2.x (prebuilt binaries, no native rebuild), TypeScript 3.8 -> 5, yarn -> npm
- `electron.remote` (removed from Electron) replaced by `@electron/remote`
- Layouts are bundled in `static/layouts/` (copied from [kiibohd/KiiConf](https://github.com/kiibohd/KiiConf)) because the layout server is gone
- Startup no longer aborts when the dead server can't be reached
- The upstream update check is disabled (this fork publishes no releases)
- macOS no longer auto-downloads an unverified x86 `dfu-util` binary; it uses one you install yourself (see below)
- An audit of the app source found network calls only to `github.com/kiibohd`, `api.github.com` and the dead `vash.input.club`, and no telemetry. This was a read-through, not a formal security review. `npm audit` still reports many vulnerabilities, almost all in build-time tooling (electron-webpack's dependency tree) rather than the shipped app, and the app still runs with `nodeIntegration` on and `webSecurity` off, as upstream did.

## Build the app (macOS)

Requirements: Node 20, npm.

```bash
git clone -b modernize https://github.com/Artemisblack37/configuratorv2026
cd configuratorv2026
npm install --legacy-peer-deps --ignore-scripts
node node_modules/electron/install.js     # downloads the Electron binary (skipped by --ignore-scripts)
npm run dist:dir
open "output/mac-arm64/Kiibohd Configurator.app"
```

The result is **unsigned** (`mac.identity=null`). A build you make yourself isn't quarantined, so it should open directly. Running `npm run dev` also needs a local [KiiConf](https://github.com/kiibohd/KiiConf) server.

### dfu-util

Flashing needs `dfu-util`:

```bash
brew install dfu-util
```

## Flash a prebuilt firmware

Prebuilt images are published on [kiibohd/controller releases](https://github.com/kiibohd/controller/releases) (latest at time of writing: v0.5.8, 2021). They are stock layouts with default lighting; you can't customize them without compiling (see below). K-Type example:

1. Download `k-type.v0.5.8.dfu.bin`. GitHub doesn't publish a checksum for it, so at least check the size matches the release page and that the file ends with a DFU suffix (`dfu-suffix -c file.dfu.bin`).
2. Put the keyboard in bootloader mode (reset button on the back or the board's key combo). `dfu-util -l` should list `Kiibohd DFU` (`1c11:b007`).
3. Flash:
   ```bash
   dfu-util -D k-type.v0.5.8.dfu.bin
   ```
   A `LIBUSB_ERROR_NO_DEVICE` line at the end is normal; the board reboots and disconnects.

Pick the file for your board: `k-type`, `kira`, `whitefox.<layout>`, `infinity.<layout>`, `infinity_led.<layout>`, `ergodox.left/right`. **Never flash the `*.bootloader.bin` files.**

### Important: you can't back up your current firmware

The bootloader's firmware readout (`dfu-util -U`) returns filler data on at least the K-Type (the chip's flash appears to be read-protected). Do not rely on it as a backup. If you have custom layouts, save the layout files yourself *before* flashing anything; the only restore path is flashing a firmware you can still build or download.

## Custom firmware (e.g. your own lighting) without the server

The firmware is built from [kiibohd/controller](https://github.com/kiibohd/controller) with KLL layouts. This was done on an Apple Silicon Mac; [`examples/ktype-dusk/`](examples/ktype-dusk) is a working K-Type example (dim navy keys, pink flash on key press, navy -> purple -> pink -> amber edge ombre) and a script that builds it. It builds only; **it never flashes**.

Setup (verified on macOS arm64, Homebrew, Rosetta installed):

```bash
brew install cmake ninja gnu-sed ctags binutils dfu-util
mkdir -p ~/Developer && cd ~/Developer
git clone https://github.com/kiibohd/controller
git clone https://github.com/kiibohd/kll
python3 -m venv kll-venv
kll-venv/bin/pip install flit layouts gitpython packaging pytest pytest-xdist
```

Toolchain: use **Arm GNU Toolchain 10.3-2021.10** (`gcc-arm-none-eabi-10.3-2021.10-mac.tar.bz2` from developer.arm.com, SHA-256 `fb613dacb25149f140f73fe9ff6c380bb43328e6bf813473986e9127e2bc283b`), unpacked to `~/Developer/arm-gcc`. It is an Intel binary and runs under Rosetta. The core Homebrew `arm-none-eabi-gcc` does **not** work: it has no C library headers (`stdint.h` missing).

Then:

```bash
cd configuratorv2026/examples/ktype-dusk
./build.sh        # produces .../controller/Build/darwin<N>.K-Type-Dusk.gcc.ninja/kiibohd.dfu.bin
```

`build.sh` expects the clones above at `$WORK/controller`, `$WORK/kll`, `$WORK/kll-venv` and `$WORK/arm-gcc` (`WORK` defaults to `~/Developer`). It hardcodes the macOS kernel version in the output directory name (`darwin25`); change it if yours differs.

Gotchas found the hard way:

- CMake 4 rejects the project's old `cmake_minimum_required`; `CMAKE_POLICY_VERSION_MINIMUM=3.5` fixes it (the script sets it).
- The build expects `PIPENV_ACTIVE=1` and the `kll` package on `PYTHONPATH` (the script sets both).
- **KLL silently skips layout files it can't find.** Custom `.kll` files must be in the cmake build directory (`Build/darwin<N>.<name>.gcc.ninja/`). If your lighting has no effect, check that the build log's "Detected Layout Files" lists your files. The script aborts if it doesn't.
- **Don't use `pfunc:interp` on an animation that lists individual pixels.** The firmware fills every pixel between one listed pixel and the next with a blend, wiping out the colors you set. Use it only for position-based gradients like `P[c:0%]`.
- K-Type pixels: 1-87 are keys, 88-119 are the edge ring (top edge 105-115, bottom edge 89-99, left side 101-103, right side 117-119, corners 104, 116, 88, 100).
- Built firmware images **embed your local file paths** (they contain the list of source files the KLL compiler used). Don't publish images you built yourself without checking `strings your.dfu.bin | grep /Users/`.
- A fresh build of the current `controller` source is not byte-identical to the official v0.5.8 release (that was built from 2021 source), so behavior could differ in places. Keep the official stock image around as your way back.

## Original project

The code and license are from the Kiibohd Configurator by Jeremy Bondeson and contributors (GPL-3.0; see `License.md`). Upstream links: [wiki](https://kiibohd.github.io/wiki/#/Quickstart), [configurator](https://github.com/kiibohd/configurator), [controller firmware](https://github.com/kiibohd/controller), [KiiConf](https://github.com/kiibohd/KiiConf), [KLL](https://github.com/kiibohd/kll).

Supported keyboards (per upstream): Infinity 60%, Infinity 60% LED, Infinity Ergodox, WhiteFox/NightFox, K-Type, Kira.

### Linux notes (from upstream, untested here)

Install `dfu-util` from your package manager and add udev rules so you can flash without `sudo`:

```bash
# /etc/udev/rules.d/60-input-club.rules
SUBSYSTEMS=="usb", ATTRS{idVendor}=="1c11", ATTRS{idProduct}=="b04d", MODE="664", GROUP="plugdev"
SUBSYSTEMS=="usb", ATTRS{idVendor}=="1c11", ATTRS{idProduct}=="b007", MODE="664", GROUP="plugdev"
SUBSYSTEMS=="usb", ATTRS{idVendor}=="1209", ATTRS{idProduct}=="01c0", MODE="664", GROUP="plugdev"
SUBSYSTEMS=="usb", ATTRS{idVendor}=="1209", ATTRS{idProduct}=="01cb", MODE="664", GROUP="plugdev"
SUBSYSTEMS=="usb", ATTRS{idVendor}=="308f", MODE="664", GROUP="plugdev"
```

### Windows notes (from upstream, untested here)

Zadig drivers are needed for flashing (the original app automated this under `Settings > Drivers`).
