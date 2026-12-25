/* ==========================================================================
   PROTOCOL MASTERY — Networking & Internet Protocol Curriculum
   7 Decks | 84 High-Yield Flashcards | Protocol Reference Flows
   ========================================================================== */

window.PM = window.PM || {};

window.PM.DECKS = [
  {
    id: 'osi',
    code: 'L1-7',
    title: 'OSI & TCP/IP Model',
    accent: 'primary',
    layers: 'Layers 1–7',
    ports: ['ICMP', 'ARP', 'IPv4/IPv6', 'NAT'],
    description: 'Layered architecture, PDUs, encapsulation, ARP, ICMP, MTU fragmentation, NAT, and IPv4/IPv6 fundamentals.',
    flowTitle: 'Encapsulation Path (Sender → Receiver)',
    flow: [
      { code: 'L7–L5 Data', desc: 'Application payload (HTTP, DNS, TLS records)' },
      { code: 'L4 Segment / Datagram', desc: 'Adds TCP/UDP source & destination ports' },
      { code: 'L3 Packet', desc: 'Adds source & destination IP addresses + TTL' },
      { code: 'L2 Frame', desc: 'Adds source & destination MAC addresses + FCS' },
      { code: 'L1 Bits', desc: 'Transmitted as electrical, optical, or radio signals' }
    ]
  },
  {
    id: 'tcp-udp',
    code: 'L4',
    title: 'TCP & UDP Transport',
    accent: 'emerald',
    layers: 'Layer 4 (Transport)',
    ports: ['TCP', 'UDP', 'QUIC', '0–65535'],
    description: 'Handshakes, teardown, flags, sliding windows, congestion control, TIME_WAIT, head-of-line blocking, and UDP tradeoffs.',
    flowTitle: 'TCP 3-Way Handshake & Graceful Teardown',
    flow: [
      { code: 'Client → Server: SYN', desc: 'Proposes initial sequence number (ISN = x)' },
      { code: 'Server → Client: SYN-ACK', desc: 'Acknowledges x+1, proposes server ISN = y' },
      { code: 'Client → Server: ACK', desc: 'Acknowledges y+1 — connection ESTABLISHED' },
      { code: 'FIN → ACK / FIN → ACK', desc: 'Half-close teardown; active closer enters TIME_WAIT' }
    ]
  },
  {
    id: 'http',
    code: 'HTTP',
    title: 'HTTP, HTTPS & Web',
    accent: 'violet',
    layers: 'Layer 7 (Application)',
    ports: ['TCP/80', 'TCP/443', 'UDP/443'],
    description: 'Methods, idempotency, status codes, caching, CORS, HTTP/1.1 vs HTTP/2 vs HTTP/3 (QUIC), WebSockets, and SSE.',
    flowTitle: 'HTTP Evolution',
    flow: [
      { code: 'HTTP/1.1 (TCP)', desc: 'Persistent connections, text-based, subject to HTTP HoL blocking' },
      { code: 'HTTP/2 (TCP)', desc: 'Binary framing, multiplexed streams, HPACK header compression' },
      { code: 'HTTP/3 (QUIC/UDP)', desc: 'Built-in TLS 1.3, 0/1-RTT setup, eliminates TCP HoL blocking' }
    ]
  },
  {
    id: 'dns',
    code: 'DNS',
    title: 'DNS & Name Resolution',
    accent: 'amber',
    layers: 'Layer 7 (Application)',
    ports: ['UDP/53', 'TCP/53', 'TCP/853'],
    description: 'Record types, recursive vs iterative lookup, hierarchy, TTL caching, DNSSEC, DoH/DoT, and split-horizon DNS.',
    flowTitle: 'Recursive Resolver Lookup Hierarchy',
    flow: [
      { code: 'Stub → Resolver', desc: 'Checks local cache first; forwards if missing or expired' },
      { code: 'Resolver → Root (.)', desc: 'Returns referral to the TLD nameservers (e.g., .com)' },
      { code: 'Resolver → TLD (.com)', desc: 'Returns referral to domain authoritative nameserver' },
      { code: 'Resolver → Authoritative', desc: 'Returns final record (e.g., A/AAAA) + TTL for caching' }
    ]
  },
  {
    id: 'tls',
    code: 'TLS',
    title: 'TLS & Cryptography',
    accent: 'rose',
    layers: 'Layer 6/7 (Security)',
    ports: ['TCP/443', 'TLS 1.3', 'mTLS'],
    description: 'TLS 1.3 1-RTT handshake, ECDHE forward secrecy, X.509 chains, SNI, ALPN, mTLS, HSTS, and OCSP stapling.',
    flowTitle: 'TLS 1.3 1-RTT Handshake',
    flow: [
      { code: 'ClientHello', desc: 'Cipher suites, SNI, ALPN, and ECDHE key_share sent upfront' },
      { code: 'ServerHello + Encrypted', desc: 'Key share, Certificate, CertificateVerify, Finished' },
      { code: 'Client Finished', desc: 'Verifies server cert & switches to AEAD symmetric traffic keys' },
      { code: '0-RTT (Optional)', desc: 'Session resumption early data (caution: replay risk)' }
    ]
  },
  {
    id: 'bgp',
    code: 'BGP',
    title: 'BGP & Routing',
    accent: 'primary',
    layers: 'Layer 3 / 4 (Control)',
    ports: ['TCP/179', 'AS_PATH', 'OSPF'],
    description: 'Autonomous systems, eBGP vs iBGP, path attributes, best-path selection, OSPF contrast, RPKI/ROA, hijacks, and anycast.',
    flowTitle: 'BGP Best-Path Selection Priority (Key Order)',
    flow: [
      { code: '1. Weight / LOCAL_PREF', desc: 'Highest wins (LOCAL_PREF controls outbound traffic inside AS)' },
      { code: '2. AS_PATH Length', desc: 'Shortest list of Autonomous Systems preferred' },
      { code: '3. Origin & MED', desc: 'Lowest Origin (IGP < EGP < ?), then lowest MED' },
      { code: '4. eBGP > iBGP & IGP', desc: 'Prefer external peer, then lowest IGP cost to NEXT_HOP' }
    ]
  },
  {
    id: 'ports',
    code: 'PORT',
    title: 'Essential Ports & Core',
    accent: 'emerald',
    layers: 'Cross-Layer Core',
    ports: ['SSH/22', 'DHCP/67-68', 'NTP/123', 'SMTP'],
    description: 'Must-know ports, DHCP DORA, SSH, NTP, email protocols, LDAP/LDAPS, SMB, SNMP, CIDR math, and RFC 1918 ranges.',
    flowTitle: 'DHCP Lease Acquisition (DORA)',
    flow: [
      { code: 'Discover (Broadcast)', desc: 'Client (UDP/68) searches for available DHCP servers (UDP/67)' },
      { code: 'Offer', desc: 'Server proposes IP address, subnet mask, gateway, and DNS' },
      { code: 'Request (Broadcast)', desc: 'Client formally requests the chosen offered IP lease' },
      { code: 'Acknowledge (ACK)', desc: 'Server commits the lease and starts the lease timer' }
    ]
  }
];

window.PM.BUILTIN_CARDS = [
  // ===================== OSI & TCP/IP MODEL (12) =====================
  {
    id: 'osi-1', deckId: 'osi', difficulty: 'core', type: 'concept', tag: 'PDUs',
    front: 'What are the Protocol Data Units (PDUs) for OSI Layers 4, 3, 2, and 1?',
    hint: 'Think top-down: Transport → Network → Data Link → Physical.',
    back: 'L4: Segment (TCP) / Datagram (UDP) • L3: Packet • L2: Frame • L1: Bits',
    keyFact: 'Data → Segment → Packet → Frame → Bits',
    detail: 'Each layer wraps the upper layer payload in its own header (and trailer at L2, e.g., Ethernet FCS) during encapsulation, then strips it during decapsulation.'
  },
  {
    id: 'osi-2', deckId: 'osi', difficulty: 'core', type: 'comparison', tag: 'TCP/IP',
    front: 'Which OSI layers are combined into the single Application layer of the 4-layer TCP/IP model?',
    hint: 'It covers everything above Transport (L4).',
    back: 'Layers 7 (Application), 6 (Presentation), and 5 (Session).',
    keyFact: 'OSI L7 + L6 + L5 = TCP/IP Application',
    detail: 'The TCP/IP (DoD) model groups Layers 1–2 into Link/Network Access, maps L3 to Internet, L4 to Transport, and merges L5–L7 into Application.'
  },
  {
    id: 'osi-3', deckId: 'osi', difficulty: 'core', type: 'concept', tag: 'ARP',
    front: 'What problem does ARP solve, and at which OSI layer does it primarily operate?',
    hint: 'A host knows the next-hop IP address, but needs an Ethernet header.',
    back: 'Maps a known IPv4 address to a local-link MAC address (L2/L3 boundary).',
    keyFact: 'ARP Request: Broadcast (FF:FF:FF:FF:FF:FF) • Reply: Unicast',
    detail: 'ARP only works inside a single broadcast domain (subnet). For remote IPs, a host ARPs for its default gateway MAC. IPv6 replaces ARP with ICMPv6 Neighbor Discovery (NDP).'
  },
  {
    id: 'osi-4', deckId: 'osi', difficulty: 'core', type: 'comparison', tag: 'L2 vs L3',
    front: 'As a packet traverses 3 routers from host A to host B, which header addresses change at each hop and which stay the same?',
    hint: 'End-to-end delivery vs hop-by-hop forwarding.',
    back: 'Source/Dest IP stay the same; Source/Dest MAC change at every router hop.',
    keyFact: 'IP = End-to-End • MAC = Hop-by-Hop',
    detail: 'Routers decrement the IPv4 TTL (or IPv6 Hop Limit), recalculate the IPv4 header checksum, and re-encapsulate the packet inside a new L2 frame for the outgoing link. (Exceptions: NAT rewrites IP.)'
  },
  {
    id: 'osi-5', deckId: 'osi', difficulty: 'core', type: 'concept', tag: 'ICMP',
    front: 'Which Layer 3 protocol do both ping and traceroute rely on, and how does traceroute discover intermediate routers?',
    hint: 'Think about a field that decrements on every router hop.',
    back: 'ICMP. Traceroute sends probes with incrementing TTL (1, 2, 3...) and collects ICMP Time Exceeded replies.',
    keyFact: 'ping: Echo Req/Reply • traceroute: TTL 1..N → Type 11',
    detail: 'Linux traceroute defaults to UDP probes, Windows tracert uses ICMP Echo, and TCP-based variants (tcptraceroute) bypass firewalls that drop UDP/ICMP. All listen for ICMP Time Exceeded.'
  },
  {
    id: 'osi-6', deckId: 'osi', difficulty: 'intermediate', type: 'concept', tag: 'MTU',
    front: 'What is the standard Ethernet MTU, and what happens if an IPv4 packet exceeds it with the DF (Don’t Fragment) bit set?',
    hint: 'Common value for untagged Ethernet frames.',
    back: '1500 bytes. With DF=1, the router drops the packet and returns ICMP "Fragmentation Needed" (Type 3, Code 4).',
    keyFact: 'MTU = 1500 B • DF=1 → Path MTU Discovery (PMTUD)',
    detail: 'If ICMP Fragmentation Needed is blocked by a firewall, Path MTU Discovery breaks, creating a "PMTUD black hole" where small packets work (handshakes) but large transfers hang.'
  },
  {
    id: 'osi-7', deckId: 'osi', difficulty: 'intermediate', type: 'concept', tag: 'NAT',
    front: 'How does PAT (Port Address Translation / NAPT) allow thousands of internal devices to share a single public IPv4 address?',
    hint: 'It modifies more than just the Layer 3 IP address.',
    back: 'It maps each internal (private IP, source port) tuple to a unique ephemeral port on the public IP.',
    keyFact: 'Private IP:Port ↔ Public IP:UniquePort',
    detail: 'The NAT gateway maintains a stateful translation table. Return traffic arriving on that public port is rewritten back to the originating internal host and port.'
  },
  {
    id: 'osi-8', deckId: 'osi', difficulty: 'intermediate', type: 'comparison', tag: 'IPv4 vs IPv6',
    front: 'How wide are IPv4 and IPv6 addresses, and which key IPv4 header responsibility did IPv6 remove from routers?',
    hint: 'Think about packet splitting in transit.',
    back: 'IPv4 is 32-bit; IPv6 is 128-bit. IPv6 removed in-transit router fragmentation (only the sender fragments).',
    keyFact: 'IPv4: 32-bit • IPv6: 128-bit (no header checksum / no router frag)',
    detail: 'IPv6 also dropped the IP header checksum (relying on L2/L4 checksums), fixed the base header at 40 bytes, and uses ICMPv6 Packet Too Big for PMTUD (minimum IPv6 MTU is 1280 bytes).'
  },
  {
    id: 'osi-9', deckId: 'osi', difficulty: 'core', type: 'concept', tag: 'VLAN',
    front: 'What does IEEE 802.1Q add to an Ethernet frame, and what is the difference between an access port and a trunk port?',
    hint: 'Used for logical Layer 2 segmentation across switches.',
    back: 'Adds a 4-byte VLAN tag (12-bit VLAN ID, up to 4094 usable VLANs). Access ports carry one untagged VLAN; trunk ports carry multiple tagged VLANs.',
    keyFact: '802.1Q = 4-byte tag • VLAN ID: 1–4094',
    detail: 'Separating subnets into VLANs shrinks broadcast domains and improves security boundaries. Inter-VLAN communication requires a Layer 3 router or L3 switch.'
  },
  {
    id: 'osi-10', deckId: 'osi', difficulty: 'intermediate', type: 'concept', tag: 'Switching',
    front: 'How does an Ethernet switch learn MAC addresses, and what does it do when the destination MAC is not in its CAM table?',
    hint: 'Unknown unicast handling.',
    back: 'It learns the source MAC + ingress port of every incoming frame. For an unknown destination MAC, it floods the frame out all other ports in that VLAN.',
    keyFact: 'Learn Source MAC • Flood Unknown Unicast',
    detail: 'A switch never sends a frame back out the same port it arrived on. Broadcast (FF:FF:FF:FF:FF:FF) and multicast frames are also flooded within the VLAN unless constrained (e.g., IGMP snooping).'
  },
  {
    id: 'osi-11', deckId: 'osi', difficulty: 'advanced', type: 'scenario', tag: 'Troubleshooting',
    front: 'A host can ping 8.8.8.8 by IP, receives timeouts for example.com, and SSH to an IP works. Which OSI layer(s) are healthy vs failing?',
    hint: 'Connectivity works, naming does not.',
    back: 'L1–L4 (and TCP connectivity) are healthy; the fault is at L7 (DNS resolution / stub resolver configuration).',
    keyFact: 'IP works + Name fails → Check /etc/resolv.conf & UDP/53',
    detail: 'Bottom-up troubleshooting isolates quickly: verify link (L1/L2), default gateway & IP routing (L3), port reachability (L4), then DNS/TLS/application payload (L7).'
  },
  {
    id: 'osi-12', deckId: 'osi', difficulty: 'advanced', type: 'concept', tag: 'IPv6 NDP',
    front: 'Which three functions does ICMPv6 Neighbor Discovery Protocol (NDP) replace from IPv4?',
    hint: 'Think address resolution, automatic config, and gateway discovery.',
    back: 'ARP (address resolution), DHCP/static gateway discovery (RS/RA + SLAAC), and duplicate address detection (DAD).',
    keyFact: 'NDP = NS/NA (ARP) + RS/RA (Router/SLAAC) + DAD',
    detail: 'NDP uses solicited-node multicast addresses instead of broadcast frames, dramatically cutting unnecessary Layer 2 noise on large IPv6 networks.'
  },

  // ===================== TCP & UDP TRANSPORT (12) =====================
  {
    id: 'tcp-1', deckId: 'tcp-udp', difficulty: 'core', type: 'concept', tag: 'Handshake',
    front: 'Walk through the TCP 3-way handshake and explain why initial sequence numbers (ISNs) are randomized.',
    hint: 'Three segments exchanged before application data flows.',
    back: 'SYN (ISN=x) → SYN-ACK (ISN=y, ACK=x+1) → ACK (ACK=y+1). Random ISNs prevent stale duplicate packets and spoofing/hijacking attacks.',
    keyFact: 'SYN → SYN-ACK → ACK (1 RTT)',
    detail: 'Both endpoints must agree on starting sequence numbers because TCP is full-duplex and tracks every byte independently in each direction.'
  },
  {
    id: 'tcp-2', deckId: 'tcp-udp', difficulty: 'core', type: 'comparison', tag: 'Flags',
    front: 'What is the difference between closing a TCP connection with FIN versus RST?',
    hint: 'Graceful shutdown vs immediate abort.',
    back: 'FIN performs a graceful, ordered half-close allowing buffered data to drain. RST abruptly aborts the connection immediately without acknowledgment.',
    keyFact: 'FIN = Graceful half-close • RST = Immediate abort',
    detail: 'Because TCP is full-duplex, each side sends its own FIN. RST is sent when a port is closed, a packet arrives for an unknown socket, or a process crashes/forces termination.'
  },
  {
    id: 'tcp-3', deckId: 'tcp-udp', difficulty: 'intermediate', type: 'concept', tag: 'TIME_WAIT',
    front: 'Why does the endpoint that actively closes a TCP connection enter TIME_WAIT for 2×MSL?',
    hint: 'Two classic reliability problems after the final ACK.',
    back: '1) To ensure the final ACK can be retransmitted if lost. 2) To let delayed duplicate packets from the old connection expire before the 4-tuple is reused.',
    keyFact: 'TIME_WAIT = 2 × MSL (often 60s–120s)',
    detail: 'Servers handling massive short-lived outbound connections can exhaust ephemeral ports due to TIME_WAIT; connection pooling (HTTP keep-alive) avoids this cleanly.'
  },
  {
    id: 'tcp-4', deckId: 'tcp-udp', difficulty: 'core', type: 'comparison', tag: 'Flow vs Congestion',
    front: 'Contrast TCP Flow Control with TCP Congestion Control.',
    hint: 'Who are you protecting in each case?',
    back: 'Flow control protects the receiver from buffer overflow (rwnd). Congestion control protects the network links from overload (cwnd).',
    keyFact: 'Effective window = min(cwnd, rwnd)',
    detail: 'Flow control is communicated explicitly in every TCP header’s Window Size field (scaled by Window Scaling option). Congestion control is inferred via packet loss, ECN marks, or RTT delay.'
  },
  {
    id: 'tcp-5', deckId: 'tcp-udp', difficulty: 'intermediate', type: 'concept', tag: 'Congestion',
    front: 'How do TCP Slow Start and Congestion Avoidance grow the congestion window (cwnd)?',
    hint: 'Exponential phase vs linear phase.',
    back: 'Slow Start grows cwnd exponentially (doubles each RTT) until hitting ssthresh. Congestion Avoidance grows cwnd linearly (+1 MSS per RTT) — AIMD.',
    keyFact: 'Slow Start: 2×/RTT → Congestion Avoidance: +1 MSS/RTT',
    detail: 'In AIMD (Additive Increase, Multiplicative Decrease), packet loss halves cwnd (on triple duplicate ACK / fast recovery) or resets it to 1 MSS (on RTO timeout).'
  },
  {
    id: 'tcp-6', deckId: 'tcp-udp', difficulty: 'core', type: 'comparison', tag: 'TCP vs UDP',
    front: 'Why do DNS queries, VoIP, online games, and QUIC choose UDP over TCP?',
    hint: 'Overhead, latency, and retransmission semantics.',
    back: 'UDP has an 8-byte header, zero handshake latency, no retransmission stalls, and no head-of-line blocking—ideal for low-latency or custom-reliability protocols.',
    keyFact: 'UDP header: 8 bytes • TCP header: 20–60 bytes',
    detail: 'For VoIP/gaming, a late packet is useless; retransmitting old audio hurts live quality. QUIC uses UDP so it can implement modern multiplexed reliability and encryption in user space.'
  },
  {
    id: 'tcp-7', deckId: 'tcp-udp', difficulty: 'intermediate', type: 'concept', tag: 'HoL Blocking',
    front: 'What is TCP Head-of-Line (HoL) blocking?',
    hint: 'One dropped segment in an ordered byte stream.',
    back: 'If one TCP segment is lost, all later segments arriving safely must wait in the kernel receive buffer until the missing segment is retransmitted.',
    keyFact: 'Single lost segment stalls ALL multiplexed streams on TCP',
    detail: 'Even HTTP/2 multiplexing suffers from TCP HoL blocking because all HTTP streams share one TCP byte stream. HTTP/3 fixes this using independent QUIC streams over UDP.'
  },
  {
    id: 'tcp-8', deckId: 'tcp-udp', difficulty: 'core', type: 'port', tag: 'Ports',
    front: 'What are the three IANA port number ranges?',
    hint: '0–65535 divided into three groups.',
    back: 'Well-known/System: 0–1023 • Registered/User: 1024–49151 • Dynamic/Ephemeral: 49152–65535.',
    keyFact: '0–1023 System • 1024–49151 Registered • 49152–65535 Ephemeral',
    detail: 'A TCP/UDP socket pair is uniquely identified by the 5-tuple: (protocol, src IP, src port, dst IP, dst port). Note: Linux defaults to 32768–60999 for ephemeral ports.'
  },
  {
    id: 'tcp-9', deckId: 'tcp-udp', difficulty: 'intermediate', type: 'concept', tag: 'Seq / Ack',
    front: 'If a client sends a 500-byte TCP payload starting at SEQ = 1000, what ACK number does the server return?',
    hint: 'TCP uses cumulative byte-based acknowledgments.',
    back: 'ACK = 1500 (indicating the next byte sequence number the server expects to receive).',
    keyFact: 'Next ACK = SEQ + payload_bytes (SYN and FIN count as 1 byte)',
    detail: 'SYN and FIN flags each consume 1 sequence number even with 0 payload bytes, which is why SYN(x) is acknowledged by ACK(x+1).'
  },
  {
    id: 'tcp-10', deckId: 'tcp-udp', difficulty: 'advanced', type: 'concept', tag: 'SACK',
    front: 'What problem does TCP Selective Acknowledgment (SACK) solve?',
    hint: 'Standard cumulative ACKs lose information when multiple segments drop.',
    back: 'Allows the receiver to tell the sender which non-contiguous blocks arrived safely, so only the actually missing segments are retransmitted.',
    keyFact: 'SACK = TCP Option 5 (avoids redundant retransmissions)',
    detail: 'Without SACK, losing 2 non-adjacent segments in a large window can force retransmission of many already-delivered bytes, degrading throughput on high-latency links.'
  },
  {
    id: 'tcp-11', deckId: 'tcp-udp', difficulty: 'advanced', type: 'concept', tag: 'Nagle',
    front: 'Why can combining Nagle’s algorithm with TCP Delayed ACK cause sudden 40ms–200ms latency spikes?',
    hint: 'Each side is waiting for the other before sending.',
    back: 'Nagle delays sending small writes until prior data is ACKed, while Delayed ACK waits for more data before sending that ACK—creating a brief deadlock until the timer fires.',
    keyFact: 'Fix for low-latency RPC/interactive apps: TCP_NODELAY',
    detail: 'Disabling Nagle with TCP_NODELAY lets small messages (like SSH keystrokes or JSON-RPC frames) flush immediately without stalling on the peer’s delayed ACK timer.'
  },
  {
    id: 'tcp-12', deckId: 'tcp-udp', difficulty: 'advanced', type: 'scenario', tag: 'Security',
    front: 'How does a TCP SYN flood attack exhaust a server, and how do SYN cookies mitigate it?',
    hint: 'Half-open connection backlog table.',
    back: 'Attackers send spoofed SYNs without completing ACK, filling the SYN backlog queue. SYN cookies encode connection state cryptographically into the SYN-ACK ISN, allocating zero memory until a valid ACK returns.',
    keyFact: 'SYN flood fills backlog → SYN cookies stay stateless',
    detail: 'In Linux, check net.ipv4.tcp_syncookies. The tradeoff of SYN cookies is slightly limited TCP options (e.g., Window Scaling or SACK may not survive without timestamp encoding).'
  },

  // ===================== HTTP, HTTPS & WEB (12) =====================
  {
    id: 'http-1', deckId: 'http', difficulty: 'core', type: 'comparison', tag: 'Methods',
    front: 'Which standard HTTP methods are safe, and which are idempotent?',
    hint: 'Safe = no state change. Idempotent = repeating gives the same result.',
    back: 'Safe & idempotent: GET, HEAD, OPTIONS. Idempotent (not safe): PUT, DELETE. Neither: POST, PATCH (usually).',
    keyFact: 'Safe: GET/HEAD/OPTIONS • Idempotent: + PUT/DELETE',
    detail: 'Idempotency lets clients and load balancers safely retry timed-out requests. Repeating POST typically creates duplicate resources unless an Idempotency-Key header is used.'
  },
  {
    id: 'http-2', deckId: 'http', difficulty: 'core', type: 'comparison', tag: 'Redirects',
    front: 'Compare HTTP redirect codes 301, 302, 307, and 308.',
    hint: 'Permanent vs temporary, and whether POST can turn into GET.',
    back: '301 (Permanent) & 302 (Temp) historically let browsers change POST→GET. 308 (Permanent) & 307 (Temp) strictly preserve the HTTP method and body.',
    keyFact: '301/308 Permanent • 302/307 Temp • 307/308 keep method',
    detail: 'For API endpoints accepting POST/PUT/DELETE, always prefer 307 or 308 so clients do not silently downgrade requests to GET and drop the body.'
  },
  {
    id: 'http-3', deckId: 'http', difficulty: 'core', type: 'comparison', tag: 'Status Codes',
    front: 'What is the precise difference between HTTP 401 Unauthorized and 403 Forbidden?',
    hint: 'Identity vs permission.',
    back: '401 means unauthenticated (missing or invalid credentials). 403 means authenticated, but the identity lacks permission to access the resource.',
    keyFact: '401 = Who are you? • 403 = I know you, no access',
    detail: 'Despite the legacy name "Unauthorized", 401 always indicates authentication failure and should include a WWW-Authenticate header.'
  },
  {
    id: 'http-4', deckId: 'http', difficulty: 'core', type: 'comparison', tag: '5xx Errors',
    front: 'Distinguish between HTTP 502 Bad Gateway, 503 Service Unavailable, and 504 Gateway Timeout.',
    hint: 'Common reverse-proxy / load-balancer responses.',
    back: '502: Upstream returned an invalid/corrupted response. 503: Server is overloaded or in maintenance. 504: Upstream did not respond before the proxy timeout.',
    keyFact: '502 Bad upstream reply • 503 Overloaded • 504 Timed out',
    detail: 'In Kubernetes/NGINX debugging, 502 often signals a crashed upstream pod or connection reset, whereas 504 signals a slow database query or hung worker past proxy_read_timeout.'
  },
  {
    id: 'http-5', deckId: 'http', difficulty: 'intermediate', type: 'concept', tag: 'Caching',
    front: 'How do ETag and If-None-Match save bandwidth on repeated HTTP requests?',
    hint: 'Conditional validation request.',
    back: 'The server sends a resource hash/tag in ETag. The client sends it back in If-None-Match; if unchanged, the server returns 304 Not Modified with an empty body.',
    keyFact: 'ETag + If-None-Match → 304 Not Modified (no body)',
    detail: 'ETags offer stronger validation than Last-Modified timestamps (which only have 1-second resolution). Cache-Control: no-cache means "revalidate before reuse", NOT "do not store".'
  },
  {
    id: 'http-6', deckId: 'http', difficulty: 'intermediate', type: 'concept', tag: 'CORS',
    front: 'When does a browser send a CORS OPTIONS preflight request, and who actually enforces the Same-Origin Policy?',
    hint: 'Is CORS enforced by curl or the browser?',
    back: 'The browser sends an OPTIONS preflight for non-simple cross-origin requests (e.g., custom headers, JSON Content-Type, PUT/DELETE). Only browsers enforce CORS—servers and curl ignore it.',
    keyFact: 'CORS = Browser-enforced • OPTIONS preflight checks Access-Control-*',
    detail: 'Remember: CORS is NOT server authentication or authorization. It exists to protect a user’s authenticated browser session from malicious third-party websites reading responses.'
  },
  {
    id: 'http-7', deckId: 'http', difficulty: 'intermediate', type: 'comparison', tag: 'HTTP/1.1 vs 2',
    front: 'What are the three headline improvements of HTTP/2 over HTTP/1.1?',
    hint: 'Wire format, concurrency, and headers.',
    back: '1) Binary framing layer. 2) Multiplexed streams over a single TCP connection. 3) HPACK header compression.',
    keyFact: 'HTTP/2: Binary + Multiplexing + HPACK',
    detail: 'HTTP/1.1 forced browsers to open ~6 parallel TCP connections per domain and use hacks like domain sharding or CSS sprites. HTTP/2 removes HTTP-level HoL blocking, though TCP HoL remains.'
  },
  {
    id: 'http-8', deckId: 'http', difficulty: 'intermediate', type: 'concept', tag: 'HTTP/3',
    front: 'How does HTTP/3 eliminate TCP head-of-line blocking and speed up connection setup?',
    hint: 'It runs over QUIC.',
    back: 'HTTP/3 runs over QUIC (UDP). Each HTTP stream is delivered independently so a lost packet only stalls that stream, and QUIC integrates TLS 1.3 into a single 1-RTT (or 0-RTT) handshake.',
    keyFact: 'HTTP/3 = QUIC over UDP/443 • Connection ID supports migration',
    detail: 'QUIC also replaces IP+Port tuple pinning with Connection IDs, so switching a phone from Wi-Fi to 5G keeps active HTTP/3 transfers alive without resetting the connection.'
  },
  {
    id: 'http-9', deckId: 'http', difficulty: 'core', type: 'comparison', tag: 'Real-Time',
    front: 'When should you choose Server-Sent Events (SSE) versus WebSockets?',
    hint: 'Unidirectional vs bidirectional.',
    back: 'Use SSE for one-way server→client streams (dashboards, AI token streaming, alerts) over standard HTTP. Use WebSockets for low-latency full-duplex two-way messaging (chat, games).',
    keyFact: 'SSE: 1-way HTTP text/event-stream • WS: 2-way Upgrade: websocket',
    detail: 'SSE works seamlessly over HTTP/2 multiplexing and has built-in browser reconnection via Last-Event-ID. WebSockets support binary frames and bidirectional traffic after the 101 Switching Protocols upgrade.'
  },
  {
    id: 'http-10', deckId: 'http', difficulty: 'core', type: 'concept', tag: 'Status Codes',
    front: 'What do HTTP 204 No Content and 429 Too Many Requests signify?',
    hint: 'DELETE success & API rate limiting.',
    back: '204 means the request succeeded with intentionally no response body (common for DELETE/heartbeat). 429 means the client hit a rate limit—often paired with a Retry-After header.',
    keyFact: '204 = Success, empty body • 429 = Rate limited (+ Retry-After)',
    detail: 'Well-behaved HTTP clients parse Retry-After (seconds or HTTP-date) and apply exponential backoff with jitter on 429 and 503 responses.'
  },
  {
    id: 'http-11', deckId: 'http', difficulty: 'intermediate', type: 'concept', tag: 'Cookies',
    front: 'What do the HttpOnly, Secure, and SameSite cookie attributes protect against?',
    hint: 'XSS, eavesdropping, and CSRF.',
    back: 'HttpOnly blocks JavaScript (document.cookie) access to mitigate XSS token theft. Secure restricts sending to HTTPS only. SameSite mitigates CSRF on cross-site requests.',
    keyFact: 'HttpOnly → XSS • Secure → Plaintext HTTP • SameSite → CSRF',
    detail: 'SameSite=Lax is the modern browser default: cookies are sent on top-level GET navigations but withheld from cross-site POST forms and background fetch/XHR requests.'
  },
  {
    id: 'http-12', deckId: 'http', difficulty: 'advanced', type: 'concept', tag: 'Keep-Alive',
    front: 'In HTTP/1.1, what happens to the TCP connection by default, and what header is required on every HTTP/1.1 request?',
    hint: 'Think virtual hosting and connection reuse.',
    back: 'Connections stay persistent (keep-alive) by default unless "Connection: close" is sent. The Host header is mandatory so one IP can serve multiple domains.',
    keyFact: 'HTTP/1.1: Persistent by default + mandatory Host header',
    detail: 'HTTP/2 replaces the Host header with the :authority pseudo-header alongside :method, :scheme, and :path.'
  },

  // ===================== DNS & NAME RESOLUTION (12) =====================
  {
    id: 'dns-1', deckId: 'dns', difficulty: 'core', type: 'concept', tag: 'Records',
    front: 'Distinguish A, AAAA, CNAME, and PTR DNS record types.',
    hint: 'IPv4, IPv6, alias, and reverse lookup.',
    back: 'A → IPv4 address • AAAA → IPv6 address • CNAME → alias to another domain name • PTR → reverse lookup (IP → hostname).',
    keyFact: 'A (v4) • AAAA (v6) • CNAME (alias) • PTR (reverse)',
    detail: 'A classic pitfall: per RFC 1034, you cannot place a CNAME at the zone apex (root domain like example.com) because it conflicts with required SOA/NS records. Providers use ALIAS/ANAME flattening instead.'
  },
  {
    id: 'dns-2', deckId: 'dns', difficulty: 'core', type: 'concept', tag: 'Records',
    front: 'What are MX, TXT, NS, and CAA DNS records used for?',
    hint: 'Mail, verification/SPF, delegation, and certificates.',
    back: 'MX: mail servers + priority (lowest wins). TXT: arbitrary text (SPF/DKIM/DMARC/domain verify). NS: authoritative nameservers. CAA: which CAs may issue TLS certs.',
    keyFact: 'MX (lowest prio first) • TXT • NS • CAA (cert control)',
    detail: 'SRV records additionally specify hostname, port, priority, and weight—used heavily by Kubernetes service discovery, SIP, LDAP, and Kerberos.'
  },
  {
    id: 'dns-3', deckId: 'dns', difficulty: 'core', type: 'comparison', tag: 'Resolution',
    front: 'What is the difference between a recursive DNS query and an iterative DNS query?',
    hint: 'Stub client vs recursive resolver.',
    back: 'In a recursive query, the server must return the final answer (or error). In an iterative query, the server returns its best known referral to the next nameserver.',
    keyFact: 'Stub → Resolver: Recursive • Resolver → Root/TLD: Iterative',
    detail: 'Root and TLD servers only answer iteratively so they never bear the burden of chasing referrals for billions of clients.'
  },
  {
    id: 'dns-4', deckId: 'dns', difficulty: 'core', type: 'port', tag: 'Ports',
    front: 'When does standard DNS switch from UDP/53 to TCP/53?',
    hint: 'Payload size limits and zone replication.',
    back: 'When a DNS response exceeds 512 bytes (or the EDNS0 limit, triggering the TC=1 Truncated bit) and during zone transfers (AXFR/IXFR).',
    keyFact: 'UDP/53 normal • TCP/53 if TC=1 (>512 B) or AXFR/IXFR',
    detail: 'Firewalls that block TCP/53 silently break large DNSSEC responses, heavy TXT records, and multi-record answers. Always permit both UDP and TCP on port 53.'
  },
  {
    id: 'dns-5', deckId: 'dns', difficulty: 'core', type: 'concept', tag: 'Caching',
    front: 'What is DNS TTL, and why do engineers lower TTL before migrating a server IP?',
    hint: 'Time To Live controls cache freshness.',
    back: 'TTL tells resolvers how many seconds to cache a record. Lowering it ahead of migration ensures stale cached IPs expire quickly during cutover.',
    keyFact: 'Lower TTL BEFORE cutover (wait at least 1× old TTL)',
    detail: 'Remember: lowering TTL 5 minutes before migration doesn’t flush caches holding the old 24-hour TTL. Lower it at least one full old-TTL cycle prior to the switch.'
  },
  {
    id: 'dns-6', deckId: 'dns', difficulty: 'intermediate', type: 'concept', tag: 'Hierarchy',
    front: 'In order, which three authoritative tiers does a cold recursive resolver query for www.example.com?',
    hint: 'From the trailing dot leftward.',
    back: '1) Root nameservers (.) → 2) TLD nameservers (.com) → 3) Authoritative nameservers (example.com).',
    keyFact: 'Root (.) → TLD (.com) → Authoritative (example.com)',
    detail: 'There are 13 root server logical identities (a.root-servers.net to m.root-servers.net), implemented globally via hundreds of Anycast instances.'
  },
  {
    id: 'dns-7', deckId: 'dns', difficulty: 'intermediate', type: 'concept', tag: 'DNSSEC',
    front: 'Does DNSSEC encrypt DNS queries? What security guarantee does it actually provide?',
    hint: 'Signatures vs confidentiality.',
    back: 'No—DNSSEC does NOT encrypt queries. It cryptographically signs records (RRSIG/DNSKEY/DS) to guarantee authenticity and integrity, preventing cache poisoning.',
    keyFact: 'DNSSEC = Signed (Integrity) • DoT/DoH = Encrypted (Privacy)',
    detail: 'DNSSEC establishes a chain of trust from the Root zone down to your domain’s authoritative zone using DS records published in the parent TLD.'
  },
  {
    id: 'dns-8', deckId: 'dns', difficulty: 'intermediate', type: 'comparison', tag: 'Privacy',
    front: 'Compare DNS over TLS (DoT) and DNS over HTTPS (DoH).',
    hint: 'Ports and firewall visibility.',
    back: 'DoT wraps DNS directly in TLS on dedicated TCP/853 (easy for admins to monitor/allow). DoH sends DNS inside HTTPS on TCP/443 (blends with web traffic, harder to filter).',
    keyFact: 'DoT = TCP/853 • DoH = TCP/443 (HTTPS)',
    detail: 'Both encrypt DNS between client and recursive resolver, protecting against on-path ISP snooping and tampering, though the resolver still sees the queried domains.'
  },
  {
    id: 'dns-9', deckId: 'dns', difficulty: 'intermediate', type: 'concept', tag: 'Negative Cache',
    front: 'What is negative DNS caching, and which record controls how long NXDOMAIN is cached?',
    hint: 'Caching "this domain does not exist".',
    back: 'Resolvers cache NXDOMAIN (non-existent domain) responses to protect authoritative servers from repeated bad queries. Duration uses the min(SOA TTL, SOA Minimum).',
    keyFact: 'NXDOMAIN cache TTL = min(SOA TTL, SOA MINIMUM)',
    detail: 'If you hit a brand-new hostname before creating its DNS record, resolvers can cache the NXDOMAIN—sometimes surprising engineers who expect immediate propagation.'
  },
  {
    id: 'dns-10', deckId: 'dns', difficulty: 'intermediate', type: 'concept', tag: 'Architecture',
    front: 'What is split-horizon (split-brain) DNS?',
    hint: 'Same hostname, different answers by requester IP.',
    back: 'Returning different DNS answers for the same domain name depending on the client’s source network (e.g., private RFC 1918 IP internally vs public IP externally).',
    keyFact: 'Internal client → 10.0.1.5 • External client → Public IP',
    detail: 'Common in enterprise networks and AWS Route 53 private/public hosted zones so internal traffic stays off the public internet without NAT hairpinning.'
  },
  {
    id: 'dns-11', deckId: 'dns', difficulty: 'advanced', type: 'concept', tag: 'Mail Auth',
    front: 'Briefly distinguish SPF, DKIM, and DMARC in DNS-based email authentication.',
    hint: 'Authorized IP, cryptographic signature, and policy.',
    back: 'SPF lists authorized sender IPs (TXT). DKIM signs emails with a private key verified via DNS public key. DMARC defines policy (none/quarantine/reject) + alignment + reporting.',
    keyFact: 'SPF (IP) + DKIM (Signature) + DMARC (Policy)',
    detail: 'DMARC stops spoofing of the visible "From:" header by requiring SPF or DKIM to pass AND align with the From domain.'
  },
  {
    id: 'dns-12', deckId: 'dns', difficulty: 'advanced', type: 'concept', tag: 'Performance',
    front: 'What is a Glue Record in DNS, and when is it mandatory?',
    hint: 'Think of circular resolution dependencies.',
    back: 'An A/AAAA record placed directly at the parent TLD zone alongside an NS record. Required when a domain’s nameserver is a subdomain of itself (e.g., ns1.example.com for example.com).',
    keyFact: 'Prevents chicken-and-egg lookup loop for in-bailiwick NS',
    detail: 'Without a glue record, a resolver asking .com for example.com would be told "ask ns1.example.com", which it could not resolve without already knowing example.com’s IP.'
  },

  // ===================== TLS & CRYPTOGRAPHY (12) =====================
  {
    id: 'tls-1', deckId: 'tls', difficulty: 'core', type: 'concept', tag: 'Handshake',
    front: 'Why does TLS use both asymmetric cryptography and symmetric cryptography?',
    hint: 'Trust/key-exchange vs bulk data speed.',
    back: 'Asymmetric crypto handles authentication and key agreement (slow, solves shared-key distribution). Symmetric AEAD crypto encrypts all bulk application data (fast, hardware-accelerated).',
    keyFact: 'Asymmetric → Handshake • Symmetric (AES-GCM/ChaCha20) → Data',
    detail: 'In TLS 1.3, RSA key transport is removed entirely; ephemeral Diffie-Hellman (ECDHE/X25519) performs key exchange while RSA/ECDSA certificates provide signatures.'
  },
  {
    id: 'tls-2', deckId: 'tls', difficulty: 'core', type: 'concept', tag: 'TLS 1.3',
    front: 'How many round trips (RTT) does a full TLS 1.3 handshake take, and how did it cut 1 RTT from TLS 1.2?',
    hint: 'The client makes an educated guess in ClientHello.',
    back: '1 RTT (down from 2 RTT in TLS 1.2). The client proactively includes its ECDHE key_share inside ClientHello so shared keys are derived on the first response.',
    keyFact: 'TLS 1.2: 2-RTT • TLS 1.3: 1-RTT (0-RTT resumption)',
    detail: 'TLS 1.3 also encrypts the server certificate immediately after ServerHello and drops legacy weak ciphers (RC4, 3DES, SHA-1, static RSA, CBC mode).'
  },
  {
    id: 'tls-3', deckId: 'tls', difficulty: 'intermediate', type: 'concept', tag: 'Forward Secrecy',
    front: 'What is Perfect Forward Secrecy (PFS), and which key-exchange algorithm provides it in modern TLS?',
    hint: 'What happens if the server’s long-term private key is stolen later?',
    back: 'PFS ensures that compromising a server’s long-term private key cannot decrypt previously recorded traffic. Provided by ephemeral Diffie-Hellman (ECDHE / X25519).',
    keyFact: 'Ephemeral session keys discarded after each connection',
    detail: 'With deprecated static RSA key exchange, an attacker recording encrypted traffic today could decrypt all historical sessions if the private key leaked years later.'
  },
  {
    id: 'tls-4', deckId: 'tls', difficulty: 'core', type: 'concept', tag: 'Certificates',
    front: 'What are the three levels of a standard X.509 certificate chain of trust?',
    hint: 'Root → ? → Your domain.',
    back: 'Root CA (pre-installed in OS/browser trust store) → Intermediate CA (signs leaf certs) → Leaf / End-Entity Certificate (for your domain).',
    keyFact: 'Leaf → Intermediate(s) → Trusted Root CA',
    detail: 'Forgetting to serve the Intermediate CA causes a classic error: desktop browsers may cache it and succeed while curl, Java, or mobile apps fail with "unable to verify issuer".'
  },
  {
    id: 'tls-5', deckId: 'tls', difficulty: 'intermediate', type: 'concept', tag: 'SNI',
    front: 'Why is the Server Name Indication (SNI) TLS extension necessary on modern web servers?',
    hint: 'One IPv4 address hosting dozens of HTTPS domains.',
    back: 'SNI lets the client send the target hostname inside ClientHello so the server picks the matching TLS certificate before reading the HTTP Host header.',
    keyFact: 'SNI = Hostname in ClientHello (unencrypted unless ECH)',
    detail: 'Encrypted Client Hello (ECH) is the emerging extension designed to hide SNI from passive network observers.'
  },
  {
    id: 'tls-6', deckId: 'tls', difficulty: 'intermediate', type: 'concept', tag: 'ALPN',
    front: 'What does ALPN (Application-Layer Protocol Negotiation) accomplish during the TLS handshake?',
    hint: 'How does the client know to speak h2 instead of http/1.1?',
    back: 'Allows client and server to negotiate the Layer 7 protocol (e.g., h2, http/1.1) inside the TLS handshake itself, avoiding an extra round trip.',
    keyFact: 'ALPN negotiates h2 vs http/1.1 inside ClientHello/ServerHello',
    detail: 'Modern browsers require ALPN with TLS to use HTTP/2 over HTTPS.'
  },
  {
    id: 'tls-7', deckId: 'tls', difficulty: 'core', type: 'concept', tag: 'mTLS',
    front: 'How does Mutual TLS (mTLS) differ from standard TLS?',
    hint: 'Who presents a certificate?',
    back: 'In standard TLS, only the server presents a certificate. In mTLS, BOTH server and client present and verify X.509 certificates—standard for zero-trust service-to-service auth.',
    keyFact: 'mTLS = Bidirectional certificate authentication',
    detail: 'Service meshes (Istio, Linkerd) and B2B payment APIs use mTLS heavily so stolen bearer tokens alone cannot impersonate a workload.'
  },
  {
    id: 'tls-8', deckId: 'tls', difficulty: 'intermediate', type: 'concept', tag: 'HSTS',
    front: 'What attack does the HSTS header prevent?',
    hint: 'First-request plaintext downgrade.',
    back: 'HTTP Strict Transport Security forces browsers to connect strictly over HTTPS for a set max-age, preventing SSL stripping / HTTP downgrade attacks.',
    keyFact: 'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    detail: 'For complete first-visit protection, domains can submit to the browser HSTS preload list so even the very first navigation never touches port 80.'
  },
  {
    id: 'tls-9', deckId: 'tls', difficulty: 'intermediate', type: 'concept', tag: 'Revocation',
    front: 'How does OCSP Stapling improve on traditional CRL and live OCSP revocation checks?',
    hint: 'Who contacts the CA?',
    back: 'The web server periodically fetches a signed, timestamped OCSP revocation proof from the CA and "staples" it directly into the TLS handshake—faster and private.',
    keyFact: 'Server caches CA proof → No client phone-home to CA',
    detail: 'Live OCSP leaked browsing history to the CA and added handshake latency (plus soft-fail risks if the CA went down).'
  },
  {
    id: 'tls-10', deckId: 'tls', difficulty: 'core', type: 'concept', tag: 'AEAD',
    front: 'What extra guarantee does an AEAD cipher (like AES-GCM or ChaCha20-Poly1305) give over plain encryption?',
    hint: 'Look at the letter "A" in AEAD.',
    back: 'Authenticated Encryption with Associated Data provides BOTH confidentiality and cryptographic integrity/authenticity, detecting any ciphertext tampering.',
    keyFact: 'AEAD = Encryption + Integrity Tag (MAC) in one step',
    detail: 'ChaCha20-Poly1305 is typically preferred on devices without hardware AES-NI instructions (like many older ARM mobile devices).'
  },
  {
    id: 'tls-11', deckId: 'tls', difficulty: 'advanced', type: 'concept', tag: '0-RTT',
    front: 'What is the main security risk of enabling TLS 1.3 0-RTT early data?',
    hint: 'Packets sent before server freshness challenge.',
    back: 'Replay attacks. Because early data lacks a fresh server nonce, an eavesdropper can capture and replay it—so 0-RTT should only be allowed for idempotent requests (e.g., GET).',
    keyFact: '0-RTT early data is NOT replay-protected',
    detail: 'Reverse proxies often return HTTP 425 Too Early if a non-idempotent request arrives inside 0-RTT early data.'
  },
  {
    id: 'tls-12', deckId: 'tls', difficulty: 'advanced', type: 'concept', tag: 'SAN',
    front: 'Why do modern browsers ignore the certificate Common Name (CN) and require SAN (Subject Alternative Name)?',
    hint: 'Multi-domain and strict RFC 2818 compliance.',
    back: 'SAN supports multiple DNS names, wildcards, and IP addresses cleanly. Modern TLS clients exclusively validate the hostname against SAN entries.',
    keyFact: 'Always populate SAN — CN alone fails modern TLS validation',
    detail: 'Note also that wildcard certificates like *.example.com only match ONE subdomain level (api.example.com, NOT a.b.example.com or bare example.com).'
  },

  // ===================== BGP & ROUTING (12) =====================
  {
    id: 'bgp-1', deckId: 'bgp', difficulty: 'core', type: 'port', tag: 'Transport',
    front: 'Which transport protocol and TCP port does BGP use, and why?',
    hint: 'Unlike OSPF (IP proto 89), BGP sits above Layer 4.',
    back: 'TCP port 179. TCP handles reliable delivery and segmentation of massive internet routing tables (950k+ IPv4 prefixes) without BGP reimplementing reliability.',
    keyFact: 'BGP = TCP/179 (Path-Vector protocol)',
    detail: 'BGP exchanges incremental UPDATE messages and periodic KEEPALIVEs after forming an explicit neighbor peering session.'
  },
  {
    id: 'bgp-2', deckId: 'bgp', difficulty: 'core', type: 'comparison', tag: 'eBGP vs iBGP',
    front: 'What is the core difference between eBGP and iBGP?',
    hint: 'Same AS vs different AS.',
    back: 'eBGP peers run between different Autonomous Systems (ASes). iBGP peers run within the same AS to distribute externally learned routes internally.',
    keyFact: 'eBGP: Diff AS (default TTL=1) • iBGP: Same AS (split-horizon)',
    detail: 'Because iBGP does not prepend AS_PATH, it enforces a split-horizon rule: routes learned from one iBGP peer are NOT advertised to another iBGP peer (requiring full mesh, route reflectors, or confederations).'
  },
  {
    id: 'bgp-3', deckId: 'bgp', difficulty: 'core', type: 'concept', tag: 'Loop Prevention',
    front: 'How does eBGP prevent routing loops across the global internet?',
    hint: 'Check an attribute attached to every UPDATE.',
    back: 'Every AS prepends its own ASN to the AS_PATH attribute when advertising. If a router receives a route containing its own ASN in AS_PATH, it discards it.',
    keyFact: 'Own ASN found in AS_PATH → Drop route',
    detail: 'Engineers also intentionally use "AS_PATH prepending" (repeating their own ASN multiple times) to make an inbound path look longer and less attractive.'
  },
  {
    id: 'bgp-4', deckId: 'bgp', difficulty: 'core', type: 'comparison', tag: 'IGP vs EGP',
    front: 'Compare OSPF (an IGP) with BGP (an EGP) in metric and use case.',
    hint: 'Fast shortest-path inside one org vs policy between orgs.',
    back: 'OSPF is a link-state protocol optimizing lowest-cost path inside one organization (fast convergence). BGP is a path-vector protocol optimizing routing POLICY between ASes.',
    keyFact: 'OSPF = Cost/Bandwidth (IGP) • BGP = Policy/Business (EGP)',
    detail: 'OSPF floods LSAs to build a complete topology map running Dijkstra’s SPF algorithm. BGP scales to the entire internet because it shares only chosen best paths plus policy attributes.'
  },
  {
    id: 'bgp-5', deckId: 'bgp', difficulty: 'intermediate', type: 'comparison', tag: 'Attributes',
    front: 'Which BGP attribute influences OUTBOUND traffic leaving your AS, and which suggests INBOUND preference to a neighbor AS?',
    hint: 'LOCAL_PREF vs MED.',
    back: 'LOCAL_PREF (highest wins, stays inside your AS) steers outbound traffic. MED (lowest wins, sent to neighbor AS) hints at preferred inbound entry point.',
    keyFact: 'Outbound: High LOCAL_PREF • Inbound: Low MED / AS_PATH prepend',
    detail: 'Remember: MED is only a polite suggestion and is only compared between routes from the same neighboring AS by default. Longest Prefix Match always beats BGP attributes!'
  },
  {
    id: 'bgp-6', deckId: 'bgp', difficulty: 'intermediate', type: 'concept', tag: 'LPM',
    front: 'Before BGP best-path selection even runs, what rule always wins when forwarding a packet?',
    hint: '/24 vs /22.',
    back: 'Longest Prefix Match (LPM). A more specific prefix (e.g., /24) always wins over a less specific prefix (e.g., /22), regardless of LOCAL_PREF or AS_PATH.',
    keyFact: '198.51.100.0/24 ALWAYS beats 198.51.100.0/22',
    detail: 'This exact property is why attackers (or misconfigured routers) hijack traffic by announcing a more-specific /24 covering a victim’s /22.'
  },
  {
    id: 'bgp-7', deckId: 'bgp', difficulty: 'intermediate', type: 'concept', tag: 'Anycast',
    front: 'How does BGP Anycast let multiple data centers worldwide share the exact same IP address?',
    hint: 'DNS root servers and CDNs rely on this.',
    back: 'Multiple geographically distributed locations announce the same IP prefix via BGP. Routers naturally forward users to the topologically closest (shortest AS_PATH) site.',
    keyFact: 'Same IP announced from N POPs → BGP routes to nearest',
    detail: 'Anycast provides automatic latency reduction, DDoS absorption, and seamless failover when a data center withdraws its prefix. Works best with stateless/UDP services (DNS) or ECMP-stable TCP.'
  },
  {
    id: 'bgp-8', deckId: 'bgp', difficulty: 'intermediate', type: 'concept', tag: 'Security',
    front: 'What is RPKI / Route Origin Validation (ROV), and what BGP threat does it mitigate?',
    hint: 'Cryptographic proof of who owns a prefix.',
    back: 'Resource Public Key Infrastructure publishes signed ROAs (Route Origin Authorizations) tying an IP prefix to its authorized origin ASN, stopping origin hijacks.',
    keyFact: 'ROA maps (Origin ASN, Prefix, MaxLength) → Valid/Invalid',
    detail: 'Major transit providers now drop RPKI Invalid announcements. Note: ROV validates the origin ASN, not the full AS_PATH (ASPA/BGPsec target path/leak validation).'
  },
  {
    id: 'bgp-9', deckId: 'bgp', difficulty: 'advanced', type: 'comparison', tag: 'Security',
    front: 'Distinguish a BGP Route Hijack from a BGP Route Leak.',
    hint: 'Unauthorized announcement vs policy violation.',
    back: 'A hijack announces a prefix the AS is not authorized to originate. A leak propagates valid routes beyond their intended scope (e.g., customer advertising one ISP’s routes to another ISP).',
    keyFact: 'Hijack = Wrong Origin/Prefix • Leak = Violated Valley-Free Policy',
    detail: 'Route leaks often happen accidentally via missing export prefix-lists or missing BGP community filters, pulling massive global traffic through a tiny unprepared network.'
  },
  {
    id: 'bgp-10', deckId: 'bgp', difficulty: 'advanced', type: 'concept', tag: 'Attributes',
    front: 'What does the BGP route-scaling "Route Reflector" eliminate inside an AS?',
    hint: 'iBGP mesh growth is n(n−1)/2.',
    back: 'Eliminates the need for an O(n²) full mesh of iBGP peering sessions by allowing designated reflectors to re-advertise selected routes to their iBGP clients.',
    keyFact: 'Replaces n(n-1)/2 full mesh with hub-and-spoke reflection',
    detail: 'Route Reflectors add ORIGINATOR_ID and CLUSTER_LIST attributes specifically to prevent iBGP routing loops.'
  },
  {
    id: 'bgp-11', deckId: 'bgp', difficulty: 'advanced', type: 'concept', tag: 'Convergence',
    front: 'What is BGP Prefix Summarization (Aggregation), and why is it critical for the global routing table?',
    hint: 'Combining adjacent subnets into one CIDR block.',
    back: 'Combining multiple contiguous prefixes (e.g., four /24s into one /22) reduces DFZ routing table size, router memory use, and update churn.',
    keyFact: '4× /24 contiguous prefixes → 1× /22 aggregate',
    detail: 'Note that the global internet generally filters out IPv4 prefixes more specific than /24 (and IPv6 more specific than /48) to prevent table explosion.'
  },
  {
    id: 'bgp-12', deckId: 'bgp', difficulty: 'advanced', type: 'concept', tag: 'Attribute Types',
    front: 'Give one example of a Well-Known Mandatory BGP attribute and one Optional Transitive attribute.',
    hint: 'Must appear in every UPDATE vs passed even if unrecognized.',
    back: 'Well-Known Mandatory: AS_PATH, NEXT_HOP, ORIGIN. Optional Transitive: COMMUNITY, AGGREGATOR.',
    keyFact: 'Mandatory: AS_PATH/NEXT_HOP/ORIGIN • Transitive: COMMUNITY',
    detail: 'BGP Communities are lightweight tags (e.g., 64512:100) attached to routes so ISPs and customers can signal actions like "prepend twice", "blackhole (RTBH)", or "do not export".'
  },

  // ===================== ESSENTIAL PORTS & CORE PROTOCOLS (12) =====================
  {
    id: 'port-1', deckId: 'ports', difficulty: 'core', type: 'concept', tag: 'DHCP',
    front: 'List the four messages of DHCP (DORA) and the UDP ports used by server and client.',
    hint: 'Client starts with IP 0.0.0.0.',
    back: 'Discover → Offer → Request → Acknowledge. Server listens on UDP/67; client listens on UDP/68.',
    keyFact: 'DORA • Server: UDP/67 • Client: UDP/68',
    detail: 'Because DHCP Discover is an L2 broadcast, routers drop it by default. Cross-subnet environments use a DHCP Relay agent (ip helper-address) to forward requests as unicast.'
  },
  {
    id: 'port-2', deckId: 'ports', difficulty: 'core', type: 'port', tag: 'SSH',
    front: 'What port does SSH use, and how do SFTP and FTPS differ?',
    hint: 'One runs inside SSH; the other adds TLS to FTP.',
    back: 'SSH uses TCP/22. SFTP runs as a subsystem over SSH (TCP/22). FTPS wraps legacy FTP (TCP/20/21) in TLS.',
    keyFact: 'SSH/SFTP/SCP: TCP/22 • FTP: 20/21 • FTPS: 990 (or explicit 21)',
    detail: 'SFTP is strongly preferred over FTP/FTPS behind firewalls because it requires only a single TCP port (22) instead of separate control and passive data port ranges.'
  },
  {
    id: 'port-3', deckId: 'ports', difficulty: 'core', type: 'port', tag: 'Email',
    front: 'List the standard ports for SMTP (relay & submission), IMAP/IMAPS, and POP3/POP3S.',
    hint: 'Sending vs reading mail.',
    back: 'SMTP: 25 (relay), 587 (STARTTLS submit), 465 (SMTPS). IMAP: 143 / IMAPS 993. POP3: 110 / POP3S 995.',
    keyFact: 'SMTP 25/587/465 • IMAPS 993 • POP3S 995',
    detail: 'IMAP syncs folders and read state across multiple devices on the server; POP3 historically downloads messages to a single client and optionally deletes them from the server.'
  },
  {
    id: 'port-4', deckId: 'ports', difficulty: 'core', type: 'port', tag: 'NTP',
    front: 'Which protocol and port synchronize system clocks, and why is accurate time critical to TLS and Kerberos?',
    hint: 'UDP time protocol + certificate validity windows.',
    back: 'NTP on UDP/123. TLS certificate validity, OCSP/DNSSEC signatures, and Kerberos tickets (default 5-min skew limit) all fail if clocks drift.',
    keyFact: 'NTP = UDP/123 (Stratum 0 = atomic/GPS clock)',
    detail: 'Stratum 1 servers connect directly to Stratum 0 hardware clocks; Stratum 2 sync from Stratum 1, etc. Also vital for correlating distributed logs and traces.'
  },
  {
    id: 'port-5', deckId: 'ports', difficulty: 'core', type: 'concept', tag: 'RFC 1918',
    front: 'List the three RFC 1918 private IPv4 address blocks in CIDR notation.',
    hint: '10.x, 172.x, and 192.168.x.',
    back: '10.0.0.0/8 • 172.16.0.0/12 (172.16–172.31) • 192.168.0.0/16.',
    keyFact: '10/8 • 172.16/12 • 192.168/16 (non-routable on public internet)',
    detail: 'Bonus blocks: 127.0.0.0/8 (loopback), 169.254.0.0/16 (APIPA link-local / cloud metadata!), and 100.64.0.0/10 (Carrier-Grade NAT RFC 6598).'
  },
  {
    id: 'port-6', deckId: 'ports', difficulty: 'core', type: 'concept', tag: 'CIDR',
    front: 'How many total IP addresses and usable host addresses exist in a /24, /26, and /28 IPv4 subnet?',
    hint: 'Total = 2^(32 - prefix); usable = total - 2 (network & broadcast).',
    back: '/24: 256 (254 usable) • /26: 64 (62 usable) • /28: 16 (14 usable).',
    keyFact: '/24→254 • /25→126 • /26→62 • /27→30 • /28→14 • /30→2',
    detail: 'Point-to-point router links often use /31 (RFC 3021) where both addresses are usable, avoiding wasted IPs.'
  },
  {
    id: 'port-7', deckId: 'ports', difficulty: 'intermediate', type: 'port', tag: 'Directory',
    front: 'What ports do LDAP, LDAPS, and SMB use?',
    hint: 'Enterprise identity & Windows file sharing.',
    back: 'LDAP: TCP/389 • LDAPS: TCP/636 • SMB (modern direct): TCP/445.',
    keyFact: 'LDAP 389 • LDAPS 636 • SMB 445',
    detail: 'Never expose SMB (445) or LDAP (389/636) directly to the public internet—they are frequent targets for ransomware and credential stuffing.'
  },
  {
    id: 'port-8', deckId: 'ports', difficulty: 'intermediate', type: 'port', tag: 'Monitoring',
    front: 'What ports does SNMP use for polling versus traps, and why should SNMPv3 replace v1/v2c?',
    hint: 'Two consecutive UDP ports.',
    back: 'Polling/Queries: UDP/161 • Traps/Notifications: UDP/162. SNMPv1/v2c send plaintext "community strings"; SNMPv3 adds authentication and encryption.',
    keyFact: 'SNMP: UDP/161 (poll) • UDP/162 (trap) • Always use v3',
    detail: 'In SNMP, "community string" acts like a password—leaving defaults like "public" or "private" exposes network topology and device configuration.'
  },
  {
    id: 'port-9', deckId: 'ports', difficulty: 'intermediate', type: 'port', tag: 'Databases',
    front: 'Name the default TCP ports for PostgreSQL, MySQL/MariaDB, Redis, and MongoDB.',
    hint: 'Four everyday backend stores.',
    back: 'PostgreSQL: 5432 • MySQL: 3306 • Redis: 6379 • MongoDB: 27017.',
    keyFact: 'PG 5432 • MySQL 3306 • Redis 6379 • Mongo 27017',
    detail: 'Keep all database ports bound to private VPC subnets or loopback interfaces behind strict security groups/firewalls.'
  },
  {
    id: 'port-10', deckId: 'ports', difficulty: 'intermediate', type: 'port', tag: 'VPN',
    front: 'Which UDP ports are commonly used by WireGuard and IPsec IKE/NAT-T?',
    hint: 'Modern lightweight VPN vs classic enterprise VPN.',
    back: 'WireGuard: UDP/51820 • IPsec IKE: UDP/500 & NAT-Traversal: UDP/4500 (ESP is IP protocol 50).',
    keyFact: 'WireGuard: UDP/51820 • IPsec: UDP/500 & 4500 + ESP(50)',
    detail: 'NAT-T encapsulates IPsec ESP packets inside UDP/4500 so encrypted VPN tunnels can traverse home and office NAT routers.'
  },
  {
    id: 'port-11', deckId: 'ports', difficulty: 'advanced', type: 'port', tag: 'Remote',
    front: 'What is the difference between SSH local (-L), remote (-R), and dynamic (-D) port forwarding?',
    hint: 'Expose remote service locally, expose local service remotely, or SOCKS proxy.',
    back: '-L: forwards a local port to a remote destination. -R: forwards a remote server port back to your local target. -D: creates a local SOCKS5 proxy through the SSH host.',
    keyFact: '-L local→remote • -R remote→local • -D SOCKS proxy',
    detail: 'Example: ssh -L 5432:db.internal:5432 bastion lets you connect localhost:5432 securely through a bastion host.'
  },
  {
    id: 'port-12', deckId: 'ports', difficulty: 'advanced', type: 'concept', tag: 'Proxy',
    front: 'Contrast a Forward Proxy, a Reverse Proxy, and a Load Balancer.',
    hint: 'Who does each proxy act on behalf of?',
    back: 'Forward proxy sits in front of clients (outbound filtering/anonymity). Reverse proxy sits in front of servers (TLS termination, caching, routing). Load balancer distributes requests across healthy backend pools.',
    keyFact: 'Forward = Client side • Reverse = Server side • LB = Scale/HA',
    detail: 'In practice, modern tools like NGINX, Envoy, HAProxy, and Cloudflare act as both reverse proxies and Layer 4/7 load balancers simultaneously.'
  }
];
