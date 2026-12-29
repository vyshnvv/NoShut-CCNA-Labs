# NoShut

<img src="./assets/27148e93.svg" alt="NoShut frog logo" width="80" height="80">

NoShut is a set of browser-based CCNA labs. You can build a spanning tree topology, troubleshoot faulty networks with IOS-style commands, and open a subnet calculator.

## Features

### Spanning Tree Lab

- Add switches, link them, and drag them around the topology.
- Watch the root election with coloured port states: forwarding, listening, learning, and blocked. Timers run at 5x.
- Step through BPDUs, fail links, and switch between 802.1D STP and RSTP.
- Configure switches in an IOS-style console: priority, root, path cost, PortFast, BPDU guard, VLANs, and interfaces.
- Detach the console, and zoom or reset the view.

### Fix This Network

- Solve three new tickets every day.
- Find each fault with `show` commands, fix it, then ping to prove it.
- Finish all three to unlock practice mode.
- Faults include silent port, wrong room, short mask, address clash, lost switch, trunk block, no way there, and speed trap.
- Use short forms such as `sh ip int br`, `conf t`, and `no shut`. Type `?` for commands.

### Subnet Calculator

- Opens [Octo](https://octo.vyzz.runs-on.dev/), a separate IPv4 subnet toolkit.

### Footer Switch

- Five ports link to the labs.
- Hovering or focusing a live port plugs in a CAT 6 cable.

## Running Locally

There is no build step. Serve the folder with any static server:

```bash
python -m http.server 5500
```

Then open `http://localhost:5500/`. GSAP loads from cdnjs and fonts from Google Fonts, so both need a connection.

## Project Structure

```text
.
├── index.html               # Home page and Fix this network
├── stp.html                 # Spanning Tree lab
├── assets/                  # Logo
├── css/
│   ├── shared.css           # Footer, switch and scrollbar
│   ├── home.css             # Home page base and theme
│   ├── home-topics.css      # Lab windows
│   ├── loader.css           # Loading screen
│   ├── fix.css              # Fix this network
│   ├── stp.css              # STP lab base
│   ├── stp-theme.css        # STP page theme
│   └── stp-terminal.css     # Detachable console
└── js/
    ├── shared.js            # Footer and scrollbar behaviour
    ├── rack.js              # Footer switch cable animation
    ├── loader.js            # Loading screen
    ├── home.js              # Theme and home animations
    ├── fix.js               # Tickets and console
    ├── stp.js               # Spanning tree simulator
    └── stp-drag.js          # Console detach
```

## Planned Labs

EtherChannel and NAT / PAT are planned and not yet available.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a focused feature branch.
3. Make and test your changes locally.
4. Open a pull request describing the behavior changed.

Before submitting, check both pages on a narrow screen, in light and dark themes, and with reduced motion on.

## Acknowledgments

Thanks to [Claude](https://claude.ai/) for helping build and refine NoShut.

## Author

Created by [vyzz](https://github.com/vyshnvv).
