/* ===== Vienna — Premium 3D GSAP Engine ===== */

document.addEventListener("DOMContentLoaded", () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = window.matchMedia("(hover: hover)").matches;
  const isMobile = window.innerWidth < 768;

  /* =========================================================
     GSAP SETUP — Register plugins
  ========================================================= */
  gsap.registerPlugin(ScrollTrigger);

  /* =========================================================
     PAGE CURTAIN — intro + transition between pages
  ========================================================= */
  const curtain = document.querySelector("[data-curtain]");
  const bar = document.querySelector("[data-curtain-bar]");
  if (curtain) {
    let p = 0;
    const tick = setInterval(() => {
      p = Math.min(100, p + Math.random() * 28);
      if (bar) bar.style.width = p + "%";
      if (p >= 100) {
        clearInterval(tick);
        setTimeout(() => { curtain.classList.add("is-open"); startHero(); }, 320);
      }
    }, 110);
  } else { startHero(); }

  // Page transitions
  document.querySelectorAll('a[href$=".html"]').forEach((a) => {
    const href = a.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("http")) return;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      if (curtain && !reduce) {
        curtain.classList.remove("is-open");
        curtain.classList.add("is-cover");
        setTimeout(() => (window.location.href = href), 650);
      } else { window.location.href = href; }
    });
  });

  /* =========================================================
     AMBIENT SOUND — generative café music (no files)
  ========================================================= */
  let actx = null, ambBus = null, ambGain = null, ambStarted = false;
  let soundOn = localStorage.getItem("vienna-sound") !== "off";
  let ambVolume = parseFloat(localStorage.getItem("vienna-vol") || "0.5");

  function ensureAudio() {
    if (actx) return;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { actx = null; }
  }

  // ── Selectable music vibes ──
  const STYLES = ["warm", "lofi", "rain"];
  const STYLE_LABEL = { warm: "🎵 Warm", lofi: "🎵 Lo-Fi", rain: "🌧 Rain" };
  let musicStyle = localStorage.getItem("vienna-music") || "warm";
  if (!STYLES.includes(musicStyle)) musicStyle = "warm";
  let live = [];                      // nodes to stop when switching styles
  let styleToken = 0;                 // invalidates old schedulers on switch
  let lpRef = null, delayRef = null;

  function stopLive() {
    live.forEach((n) => { try { if (n.stop) n.stop(); if (n.disconnect) n.disconnect(); } catch (e) {} });
    live = [];
  }

  function startAmbient() {
    if (ambStarted || !actx) return;
    ambStarted = true;

    ambGain = actx.createGain();
    ambGain.gain.value = soundOn ? ambVolume * 0.15 : 0;

    const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 0.4; // warm, muffled
    const delay = actx.createDelay(); delay.delayTime.value = 0.55;
    const fb = actx.createGain(); fb.gain.value = 0.34;
    delay.connect(fb); fb.connect(delay);
    lp.connect(ambGain); delay.connect(lp);
    ambGain.connect(actx.destination);
    ambBus = lp; lpRef = lp; delayRef = delay;

    startStyle();
  }

  // ONE soundscape: warm cozy pad + a touch of low rain
  function startStyle() {
    if (!actx || !lpRef) return;
    stopLive();
    const token = ++styleToken;
    const lp = lpRef, delay = delayRef;

    // Warm, continuous pad — voices swell in, hold long, and overlap into the
    // next chord so the sound is never empty (cozy, lush, always-present warmth).
    const padChord = (freqs, vol) => {
      const t0 = actx.currentTime;
      freqs.forEach((f, vi) => {
        const o = actx.createOscillator(); o.type = "sine"; o.frequency.value = f;
        const o2 = actx.createOscillator(); o2.type = "triangle"; o2.frequency.value = f * 1.006; // warm detune
        const og2 = actx.createGain(); og2.gain.value = 0.5; o2.connect(og2);
        const g = actx.createGain(); g.gain.value = 0;
        const lfo = actx.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 0.03 + Math.random() * 0.03;
        const lfoG = actx.createGain(); lfoG.gain.value = vol * 0.3;
        lfo.connect(lfoG); lfoG.connect(g.gain);
        o.connect(g); og2.connect(g); g.connect(lp);
        const v = vol * (vi === 0 ? 1.2 : 1); // a touch more low-end warmth
        g.gain.linearRampToValueAtTime(v, t0 + 4);     // gentle swell
        g.gain.setValueAtTime(v, t0 + 12);
        g.gain.linearRampToValueAtTime(0.0001, t0 + 17); // long overlap fade
        o.start(t0); o2.start(t0); lfo.start(t0);
        o.stop(t0 + 17.3); o2.stop(t0 + 17.3); lfo.stop(t0 + 17.3);
        live.push(o, o2, lfo, g);
      });
    };
    // warm, mellow ii–IV–I–vi voicings in low octaves
    const prog = [
      [82.41, 110.0, 130.81, 164.81],  // Am7 (E2 A2 C3 E3)
      [87.31, 110.0, 130.81, 164.81],  // Fmaj7 (F2 A2 C3 E3)
      [65.41, 98.0, 130.81, 164.81],   // Cmaj (C2 G2 C3 E3)
      [73.42, 110.0, 146.83, 174.61],  // G/D warm (D2 A2 D3 F3)
    ];
    let idx = 0;
    const swell = () => {
      if (token !== styleToken) return;
      padChord(prog[idx], 0.06); idx = (idx + 1) % prog.length;
      setTimeout(swell, 9000); // new chord arrives while the last still rings = continuous
    };
    swell();

    // very low rain bed (soft brown noise, warm lowpass)
    const bufSize = 2 * actx.sampleRate;
    const buf = actx.createBuffer(1, bufSize, actx.sampleRate);
    const data = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < bufSize; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3; }
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    const rlp = actx.createBiquadFilter(); rlp.type = "lowpass"; rlp.frequency.value = 900; rlp.Q.value = 0.4;
    const rg = actx.createGain(); rg.gain.value = 0;
    src.connect(rlp); rlp.connect(rg); rg.connect(ambGain);
    rg.gain.linearRampToValueAtTime(0.03, actx.currentTime + 4); // gentle rain
    src.start(); live.push(src, rlp, rg);

    // soft "vinyl crackle" — sparse warm pops for a cozy, lived-in feel
    const crackle = () => {
      if (token !== styleToken) return;
      if (soundOn && actx.state === "running" && Math.random() < 0.75) {
        const t = actx.currentTime;
        const o = actx.createOscillator(); o.type = "triangle";
        o.frequency.value = 900 + Math.random() * 1600;
        const g = actx.createGain();
        g.gain.setValueAtTime(0.01 + Math.random() * 0.012, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
        const hp = actx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 700;
        o.connect(g); g.connect(hp); hp.connect(ambGain);
        o.start(t); o.stop(t + 0.04);
      }
      setTimeout(crackle, 110 + Math.random() * 420);
    };
    crackle();
  }
  window.startStyle = startStyle;

  // Cute, peaceful click — a soft glass-bell "droplet" with a gentle rise
  function uiBlip(freq) {
    if (!actx || !soundOn || actx.state !== "running") return;
    const t = actx.currentTime;
    const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2000;
    lp.connect(actx.destination);
    const f = freq || 720;
    // soft sine bell that lifts slightly in pitch (cute)
    const o = actx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(f * 0.82, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.016);   // soft attack
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); // gentle, peaceful tail
    o.connect(g); g.connect(lp);
    // airy shimmer overtone
    const o2 = actx.createOscillator(); o2.type = "sine"; o2.frequency.value = f * 2.01;
    const g2 = actx.createGain();
    g2.gain.setValueAtTime(0, t);
    g2.gain.linearRampToValueAtTime(0.014, t + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o2.connect(g2); g2.connect(lp);
    o.start(t); o.stop(t + 0.55); o2.start(t); o2.stop(t + 0.36);
  }
  window.uiBlip = uiBlip;
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button, .pill, .mrow__add, .cart-item__qty button, .mascot")) {
      uiBlip(e.target.closest(".mrow__add") ? 880 : 720);
    }
  });

  // Unlock audio on first gesture
  const unlock = () => {
    ensureAudio(); if (!actx) return;
    if (actx.state === "suspended") actx.resume();
    startAmbient();
    if (ambGain) ambGain.gain.setTargetAtTime(soundOn ? ambVolume * 0.15 : 0, actx.currentTime, 0.05);
  };
  ["click", "scroll", "keydown", "touchstart"].forEach((ev) =>
    window.addEventListener(ev, unlock, { once: true, passive: true })
  );

  // Pause/resume audio
  document.addEventListener("visibilitychange", () => {
    if (!actx) return;
    if (document.hidden) actx.suspend();
    else if (soundOn) actx.resume();
  });
  const stopAudio = () => { if (actx) { try { actx.suspend(); actx.close(); } catch (e) {} } };
  window.addEventListener("pagehide", stopAudio);
  window.addEventListener("beforeunload", stopAudio);

  // Sound toggle + volume
  const toggle = document.querySelector("[data-sound-toggle]");
  if (toggle) {
    const wrap = document.createElement("div"); wrap.className = "sound-ctrl";
    toggle.parentNode.insertBefore(wrap, toggle);
    wrap.appendChild(toggle);
    const slider = document.createElement("input");
    slider.type = "range"; slider.min = "0"; slider.max = "100"; slider.value = String(ambVolume * 100);
    slider.className = "sound-vol"; slider.setAttribute("aria-label", "Volume");
    wrap.appendChild(slider);

    const paint = () => { toggle.textContent = soundOn ? "🔊 Music" : "🔇 Muted"; toggle.classList.toggle("is-off", !soundOn); };
    paint();
    toggle.addEventListener("click", () => {
      soundOn = !soundOn;
      localStorage.setItem("vienna-sound", soundOn ? "on" : "off");
      ensureAudio();
      if (actx && actx.state === "suspended") actx.resume();
      if (!ambStarted) startAmbient();
      if (ambGain && actx) ambGain.gain.setTargetAtTime(soundOn ? ambVolume * 0.15 : 0, actx.currentTime, 0.08);
      paint();
    });
    slider.addEventListener("input", () => {
      ambVolume = +slider.value / 100;
      localStorage.setItem("vienna-vol", String(ambVolume));
      if (ambGain && soundOn) ambGain.gain.setTargetAtTime(ambVolume * (0.15 + scrollDepth() * 0.8), actx.currentTime, 0.1);
    });

  }

  // SCROLL-DRIVEN SOUNDSCAPE — brightens & swells low → high as you scroll
  function scrollDepth() {
    const h = document.documentElement.scrollHeight - innerHeight;
    return h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0;
  }
  window.addEventListener("scroll", () => {
    if (!ambBus || !actx || actx.state !== "running" || !soundOn) return;
    const p = scrollDepth();
    ambBus.frequency.setTargetAtTime(420 + p * 2400, actx.currentTime, 0.25);   // warm low → gently brighter
    if (ambGain) ambGain.gain.setTargetAtTime(ambVolume * (0.15 + p * 0.8), actx.currentTime, 0.3); // gentle swell
  }, { passive: true });

  /* =========================================================
     SMOOTH SCROLLING (Lenis) + CURSOR-REACTIVE "DANCING" TEXT
  ========================================================= */
  if (!reduce) {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@studio-freight/lenis@1.0.42/dist/lenis.min.js";
    s.onload = () => {
      const lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      window.__lenis = lenis;
      // Drive Lenis from GSAP's single ticker (no competing RAF loop) + sync ScrollTrigger
      lenis.on("scroll", () => { if (window.ScrollTrigger) ScrollTrigger.update(); });
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
      // smooth anchor links through Lenis
      document.querySelectorAll('a[href^="#"]').forEach((a) => {
        a.addEventListener("click", (e) => {
          const id = a.getAttribute("href");
          if (id.length > 1 && document.querySelector(id)) { e.preventDefault(); lenis.scrollTo(id, { offset: -20 }); }
        });
      });
    };
    document.head.appendChild(s);
  }

  // Headings sway left/right with the cursor (GSAP quickTo keeps it smooth & conflict-free)
  if (!reduce && canHover && window.gsap) {
    const dancers = gsap.utils.toArray(".h2, .page-hero__title, .cta__title, .hero__tag, .quote p");
    const setters = dancers.map((el) => gsap.quickTo(el, "x", { duration: 0.7, ease: "power3" }));
    window.addEventListener("mousemove", (e) => {
      const dx = e.clientX / window.innerWidth - 0.5;
      setters.forEach((set, i) => set(dx * (18 + (i % 4) * 7) * (i % 2 ? -1 : 1)));
    }, { passive: true });
  }

  // Playful letter-wave on nav links — wrap each letter so it can bounce on hover
  document.querySelectorAll(".nav__right a, .topbar__links a").forEach((a) => {
    if (a.dataset.waved) return; a.dataset.waved = "1";
    a.classList.add("nav-wave");
    const text = a.textContent;
    a.innerHTML = "";
    [...text].forEach((ch, i) => {
      const s = document.createElement("span");
      s.textContent = ch === " " ? " " : ch;
      s.style.setProperty("--i", i);
      a.appendChild(s);
    });
  });

  // Brand mark divider between every section
  document.querySelectorAll("body > section").forEach((sec, i) => {
    if (i === 0 || sec.classList.contains("hero")) return;
    const d = document.createElement("div");
    d.className = "logo-divider";
    d.innerHTML = '<img src="assets/img/mark.svg" alt="" aria-hidden="true" />';
    sec.parentNode.insertBefore(d, sec);
    if (window.gsap) {
      gsap.from(d.firstChild, {
        scale: 0.4, opacity: 0, rotate: -18, duration: 0.8, ease: "back.out(1.7)",
        scrollTrigger: { trigger: d, start: "top 92%", toggleActions: "play none none none" },
      });
    }
  });

  /* =========================================================
     MASCOT — "Beanie" the coffee cup
  ========================================================= */
  const mascot = document.querySelector("[data-mascot]");
  if (mascot) {
    const bubble = mascot.querySelector(".mascot__bubble");
    const lines = [
      "Need a refill? ☕", "Slow down, sip up!", "Smells amazing, right?",
      "Try the Hazelnut Frappe!", "Stay a little longer.", "You + coffee = ❤️",
      "Freshly brewed for you!", "Pick a cozy corner.",
    ];
    let sayT;
    const say = (txt) => {
      if (bubble) bubble.textContent = txt || lines[Math.floor(Math.random() * lines.length)];
      mascot.classList.add("say");
      clearTimeout(sayT);
      sayT = setTimeout(() => mascot.classList.remove("say"), 2600);
    };
    mascot.addEventListener("click", () => {
      mascot.classList.remove("jump"); void mascot.offsetWidth; mascot.classList.add("jump");
      say();
    });
    // occasional friendly pop-up
    setInterval(() => { if (Math.random() < 0.5) say(); }, 14000);
    setTimeout(() => say("Welcome to Vienna!"), 2600);
  }

  /* =========================================================
     HERO — Giant word reveal, floating cups, scroll zoom-out
  ========================================================= */
  const giant = document.querySelector("[data-giant]");
  if (giant) {
    const text = giant.textContent.trim();
    giant.innerHTML = "";
    [...text].forEach((ch) => {
      const s = document.createElement("span"); s.textContent = ch; giant.appendChild(s);
    });
  }

  function startHero() {
    if (giant) {
      const chars = giant.querySelectorAll("span");
      gsap.fromTo(chars,
        { y: "130%", rotateX: -40, opacity: 0 },
        {
          y: "0%", rotateX: 0, opacity: 1,
          duration: 1.1, ease: "expo.out",
          stagger: 0.06, delay: 0.15,
        }
      );
    }
    // Reveal hero copy and CTA
    document.querySelectorAll(".hero [data-reveal]").forEach((el, i) => {
      gsap.fromTo(el,
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 1, ease: "power3.out", delay: 0.6 + i * 0.15 }
      );
    });
  }

  // Hero scroll zoom-out effect
  const heroFrame = document.querySelector(".hero__frame");
  if (heroFrame && !reduce) {
    gsap.to(heroFrame, {
      scale: 0.92,
      borderRadius: "40px",
      opacity: 0.85,
      ease: "none",
      scrollTrigger: {
        trigger: ".hero",
        start: "top top",
        end: "bottom top",
        scrub: 1.2,
      },
    });
  }

  // Floating product cards — parallax + mouse tracking
  if (!reduce) {
    const cups = document.querySelectorAll(".hero [data-float]");
    const group = document.querySelector(".hero__products");
    if (cups.length) {
      let mx = 0, my = 0;
      const base = [{ x: -92, y: -52, rot: -9 }, { x: -8, y: -40, rot: 11 }];
      window.addEventListener("mousemove", (e) => {
        mx = (e.clientX / innerWidth - 0.5) * 2;
        my = (e.clientY / innerHeight - 0.5) * 2;
      });

      // Parallax on scroll
      if (group) {
        gsap.to(group, {
          y: () => window.innerHeight * 0.4,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero",
            start: "top top",
            end: "bottom top",
            scrub: 1,
          },
        });
      }

      let t = 0;
      const loop = () => {
        t += 0.015;
        cups.forEach((cup, i) => {
          const b = base[i] || base[0]; const dir = i === 0 ? -1 : 1;
          const bob = Math.sin(t + i * 1.3) * 10, sway = Math.cos(t * 0.7 + i) * 2.5;
          cup.style.transform = `translate(${b.x + mx * 5 * dir}%, ${b.y + bob + my * 3}%) rotateX(${-my * 8}deg) rotateY(${mx * 14 * dir}deg) rotateZ(${b.rot + sway}deg)`;
        });
        requestAnimationFrame(loop);
      };
      loop();
    }
  }

  /* =========================================================
     GSAP SCROLL-DRIVEN REVEALS
  ========================================================= */
  // Standard data-reveal — slide up + fade
  document.querySelectorAll("[data-reveal]").forEach((el) => {
    if (el.closest(".hero")) return; // hero handled separately
    gsap.fromTo(el,
      { y: 50, opacity: 0 },
      {
        y: 0, opacity: 1,
        duration: 1, ease: "power3.out",
        scrollTrigger: {
          trigger: el,
          start: "top 88%",
          end: "top 55%",
          toggleActions: "play none none none",
        },
      }
    );
  });

  /* =========================================================
     3D CARD TILT — Experience cards, Explore cards, Gallery
  ========================================================= */
  if (!reduce && canHover) {
    document.querySelectorAll(".exp-card, .g, .split__media, .cat-card, .hscroll__card").forEach((el) => {
      const intensity = el.classList.contains("g") || el.classList.contains("split__media") ? 5 : 8;
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        gsap.to(el, {
          rotateY: px * intensity,
          rotateX: -py * intensity,
          y: -6,
          duration: 0.4,
          ease: "power2.out",
          overwrite: "auto",
          transformPerspective: 900,
        });
      });
      el.addEventListener("mouseleave", () => {
        gsap.to(el, {
          rotateY: 0, rotateX: 0, y: 0,
          duration: 0.6, ease: "elastic.out(1, 0.5)",
          overwrite: "auto",
        });
      });
    });
  }

  /* =========================================================
     3D CARD REVEAL ON SCROLL — Cards rotate in from side
  ========================================================= */
  document.querySelectorAll(".cat-card").forEach((card, i) => {
    if (reduce) return;
    gsap.fromTo(card,
      { rotateY: i % 2 === 0 ? -15 : 15, x: i % 2 === 0 ? -60 : 60, opacity: 0, scale: 0.92 },
      {
        rotateY: 0, x: 0, opacity: 1, scale: 1,
        duration: 1.2, ease: "power3.out",
        scrollTrigger: {
          trigger: card,
          start: "top 85%",
          toggleActions: "play none none none",
        },
        delay: i * 0.12,
        transformPerspective: 1200,
      }
    );
  });

  /* =========================================================
     HORIZONTAL SCROLL — Signature drinks carousel
  ========================================================= */
  const hscrollTrack = document.querySelector(".hscroll__track");
  const hscrollSection = document.querySelector(".hscroll");
  if (hscrollTrack && hscrollSection && !reduce) {
    const cards = hscrollTrack.querySelectorAll(".hscroll__card");
    if (cards.length > 0) {
      // Calculate how far to scroll
      const getScrollAmount = () => {
        return -(hscrollTrack.scrollWidth - window.innerWidth + 100);
      };

      gsap.to(hscrollTrack, {
        x: getScrollAmount,
        ease: "none",
        scrollTrigger: {
          trigger: hscrollSection,
          start: "top 10%",
          end: () => `+=${hscrollTrack.scrollWidth - window.innerWidth + 200}`,
          scrub: 1.2,
          pin: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // Staggered card reveal
      cards.forEach((card, i) => {
        gsap.fromTo(card,
          { y: 60, opacity: 0, rotateX: 8 },
          {
            y: 0, opacity: 1, rotateX: 0,
            duration: 0.8, ease: "power3.out",
            scrollTrigger: {
              trigger: hscrollSection,
              start: "top 70%",
              toggleActions: "play none none none",
            },
            delay: i * 0.1,
          }
        );
      });
    }
  }

  /* =========================================================
     PARALLAX IMAGE BREAK
  ========================================================= */
  document.querySelectorAll(".parallax-break__img").forEach((img) => {
    if (reduce) return;
    gsap.to(img, {
      y: "-15%",
      ease: "none",
      scrollTrigger: {
        trigger: img.closest(".parallax-break"),
        start: "top bottom",
        end: "bottom top",
        scrub: 1,
      },
    });
  });

  /* =========================================================
     SPLIT SECTION — Parallax image
  ========================================================= */
  document.querySelectorAll(".split__media").forEach((media) => {
    if (reduce) return;
    gsap.fromTo(media,
      { y: 60, scale: 0.95, opacity: 0 },
      {
        y: 0, scale: 1, opacity: 1,
        duration: 1.2, ease: "power3.out",
        scrollTrigger: {
          trigger: media,
          start: "top 85%",
          toggleActions: "play none none none",
        },
      }
    );
  });

  /* =========================================================
     EXPERIENCE CARDS — 3D Reveal
  ========================================================= */
  document.querySelectorAll(".exp-card").forEach((card, i) => {
    if (reduce) return;
    gsap.fromTo(card,
      { y: 80, rotateX: 12, opacity: 0, scale: 0.9 },
      {
        y: 0, rotateX: 0, opacity: 1, scale: 1,
        duration: 1, ease: "power3.out",
        scrollTrigger: {
          trigger: card,
          start: "top 88%",
          toggleActions: "play none none none",
        },
        delay: i * 0.15,
        transformPerspective: 1000,
      }
    );
  });

  /* =========================================================
     GALLERY — Staggered parallax
  ========================================================= */
  document.querySelectorAll(".g").forEach((g, i) => {
    if (reduce) return;
    gsap.fromTo(g,
      { y: 40 + (i % 3) * 20, opacity: 0, scale: 0.94 },
      {
        y: 0, opacity: 1, scale: 1,
        duration: 1, ease: "power3.out",
        scrollTrigger: {
          trigger: g,
          start: "top 90%",
          toggleActions: "play none none none",
        },
        delay: i * 0.08,
      }
    );
  });

  /* =========================================================
     JOURNEY TIMELINE — Staggered slide-in
  ========================================================= */
  document.querySelectorAll(".jstep").forEach((step, i) => {
    if (reduce) return;
    gsap.fromTo(step,
      { x: -50, opacity: 0 },
      {
        x: 0, opacity: 1,
        duration: 1, ease: "power3.out",
        scrollTrigger: {
          trigger: step,
          start: "top 85%",
          toggleActions: "play none none none",
        },
        delay: i * 0.1,
      }
    );
  });

  /* =========================================================
     QUOTE — Scale-up on scroll
  ========================================================= */
  document.querySelectorAll(".quote p").forEach((q) => {
    if (reduce) return;
    gsap.fromTo(q,
      { scale: 0.85, opacity: 0 },
      {
        scale: 1, opacity: 1,
        duration: 1.2, ease: "power3.out",
        scrollTrigger: {
          trigger: q,
          start: "top 80%",
          toggleActions: "play none none none",
        },
      }
    );
  });

  /* =========================================================
     CTA — Title reveal
  ========================================================= */
  document.querySelectorAll(".cta__title").forEach((title) => {
    if (reduce) return;
    gsap.fromTo(title,
      { y: 80, opacity: 0, scale: 0.9 },
      {
        y: 0, opacity: 1, scale: 1,
        duration: 1.4, ease: "power3.out",
        scrollTrigger: {
          trigger: title,
          start: "top 82%",
          toggleActions: "play none none none",
        },
      }
    );
  });

  /* =========================================================
     MENU CATEGORY ROWS — Staggered reveal
  ========================================================= */
  document.querySelectorAll(".cat").forEach((cat) => {
    if (reduce) return;
    const rows = cat.querySelectorAll(".mrow");
    rows.forEach((row, i) => {
      gsap.fromTo(row,
        { y: 20, opacity: 0 },
        {
          y: 0, opacity: 1,
          duration: 0.6, ease: "power2.out",
          scrollTrigger: {
            trigger: row,
            start: "top 92%",
            toggleActions: "play none none none",
          },
          delay: i * 0.04,
        }
      );
    });
  });

  /* =========================================================
     STICKY MENU NAV — Highlight active category
  ========================================================= */
  const menuNav = document.querySelector(".menu-nav");
  if (menuNav) {
    const navLinks = menuNav.querySelectorAll("a");
    const sections = document.querySelectorAll(".cat[id]");

    sections.forEach((section) => {
      ScrollTrigger.create({
        trigger: section,
        start: "top 40%",
        end: "bottom 40%",
        onEnter: () => highlightNav(section.id),
        onEnterBack: () => highlightNav(section.id),
      });
    });

    function highlightNav(id) {
      navLinks.forEach((link) => {
        link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
      });
    }

    // Smooth scroll to section
    navLinks.forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const targetId = link.getAttribute("href");
        const target = document.querySelector(targetId);
        if (target) {
          gsap.to(window, { scrollTo: { y: target, offsetY: 100 }, duration: 1, ease: "power3.inOut" });
        }
      });
    });
  }

  /* =========================================================
     TOPBAR — Hide on scroll down, show on scroll up
  ========================================================= */
  const topbar = document.querySelector(".topbar");
  if (topbar) {
    let lastScroll = 0;
    const handleTopbar = () => {
      const current = window.scrollY;
      if (current > lastScroll && current > 100) {
        topbar.classList.add("is-hidden");
      } else {
        topbar.classList.remove("is-hidden");
      }
      lastScroll = current;
    };
    window.addEventListener("scroll", handleTopbar, { passive: true });
  }

  /* =========================================================
     CUSTOM CURSOR
  ========================================================= */
  const cursor = document.querySelector("[data-cursor]");
  if (cursor && canHover) {
    let cx = 0, cy = 0, tx = 0, ty = 0;
    window.addEventListener("mousemove", (e) => { tx = e.clientX; ty = e.clientY; });
    const renderCursor = () => {
      cx += (tx - cx) * 0.15;
      cy += (ty - cy) * 0.15;
      cursor.style.left = cx + "px";
      cursor.style.top = cy + "px";
      requestAnimationFrame(renderCursor);
    };
    renderCursor();
    document.querySelectorAll("a, .pill, .exp-card, .g, input, button, .cat-card, .mrow, .hscroll__card").forEach((el) => {
      el.addEventListener("mouseenter", () => cursor.classList.add("is-hover"));
      el.addEventListener("mouseleave", () => cursor.classList.remove("is-hover"));
    });
  }

  /* =========================================================
     SCROLL PROGRESS BAR
  ========================================================= */
  const prog = document.createElement("div");
  prog.className = "scroll-progress";
  prog.innerHTML = "<span></span>";
  document.body.appendChild(prog);
  const progBar = prog.firstElementChild;
  const updateProg = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    progBar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%";
  };
  window.addEventListener("scroll", updateProg, { passive: true });
  updateProg();

  /* =========================================================
     MAGNETIC BUTTONS
  ========================================================= */
  if (!reduce && canHover) {
    document.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("mousemove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        gsap.to(btn, { x: x * 0.22, y: y * 0.35, duration: 0.3, ease: "power2.out", overwrite: "auto" });
      });
      btn.addEventListener("mouseleave", () => {
        gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
      });
    });
  }

  /* =========================================================
     MARQUEE — Velocity effect on scroll
  ========================================================= */
  const marqueeTrack = document.querySelector(".marquee__track");
  if (marqueeTrack && !reduce) {
    ScrollTrigger.create({
      trigger: ".marquee",
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => {
        const speed = 1 + Math.abs(self.getVelocity()) / 2000;
        gsap.to(marqueeTrack, {
          animationDuration: 22 / speed + "s",
          duration: 0.3,
          overwrite: "auto",
        });
      },
    });
  }

  /* =========================================================
     WHATSAPP ORDER CART (menu page)
  ========================================================= */
  const rows = document.querySelectorAll(".mrow");
  if (rows.length) initCart(rows);

  function initCart(rows) {
    const WHATSAPP = "919623325634";
    let cart = JSON.parse(localStorage.getItem("vienna-cart") || "{}");
    const save = () => localStorage.setItem("vienna-cart", JSON.stringify(cart));

    const fab = document.createElement("button");
    fab.className = "cart-fab"; fab.innerHTML = `🛒 <span data-cart-count>0</span> · ₹<span data-cart-total>0</span>`;
    document.body.appendChild(fab);

    const panel = document.createElement("div");
    panel.className = "cart-panel";
    panel.innerHTML = `
      <div class="cart-panel__head"><h3>Your Order</h3><button class="cart-close" aria-label="Close">✕</button></div>
      <div class="cart-list" data-cart-list></div>
      <div class="cart-empty" data-cart-empty>Your order is empty. Tap "Add" on any item.</div>
      <div class="cart-foot">
        <div class="cart-total-row"><span>Total</span><strong>₹<span data-cart-foot-total>0</span></strong></div>
        <button class="pill pill--lg cart-send" data-cart-send>Send order on WhatsApp →</button>
        <button class="cart-clear" data-cart-clear>Clear order</button>
      </div>`;
    document.body.appendChild(panel);

    const $ = (s, r = document) => r.querySelector(s);
    const els = {
      count: $("[data-cart-count]"), total: $("[data-cart-total]"),
      list: $("[data-cart-list]"), empty: $("[data-cart-empty]"),
      footTotal: $("[data-cart-foot-total]"),
    };

    const priceOf = (s) => parseInt(String(s).replace(/[^\d]/g, ""), 10) || 0;

    function add(name, price) {
      if (!cart[name]) cart[name] = { price, qty: 0 };
      cart[name].qty++; save(); render(); bump();
    }
    function setQty(name, q) { if (q <= 0) delete cart[name]; else cart[name].qty = q; save(); render(); }

    function render() {
      const items = Object.entries(cart);
      let count = 0, total = 0;
      items.forEach(([, v]) => { count += v.qty; total += v.qty * v.price; });
      els.count.textContent = count; els.total.textContent = total; els.footTotal.textContent = total;
      els.empty.style.display = items.length ? "none" : "block";
      els.list.innerHTML = items.map(([name, v]) => `
        <div class="cart-item">
          <div class="cart-item__info"><span class="cart-item__name">${name}</span><span class="cart-item__price">₹${v.price}</span></div>
          <div class="cart-item__qty">
            <button data-dec="${encodeURIComponent(name)}">−</button>
            <span>${v.qty}</span>
            <button data-inc="${encodeURIComponent(name)}">+</button>
          </div>
        </div>`).join("");
      els.list.querySelectorAll("[data-inc]").forEach((b) => b.onclick = () => { const n = decodeURIComponent(b.dataset.inc); setQty(n, cart[n].qty + 1); });
      els.list.querySelectorAll("[data-dec]").forEach((b) => b.onclick = () => { const n = decodeURIComponent(b.dataset.dec); setQty(n, cart[n].qty - 1); });
      fab.classList.toggle("has-items", count > 0);
    }

    let bumpT;
    function bump() { fab.classList.add("bump"); clearTimeout(bumpT); bumpT = setTimeout(() => fab.classList.remove("bump"), 300); }

    rows.forEach((row) => {
      const name = row.querySelector(".mrow__name")?.textContent.trim();
      const price = priceOf(row.querySelector(".mrow__price")?.textContent);
      if (!name || !price) return;
      const btn = document.createElement("button");
      btn.className = "mrow__add"; btn.type = "button"; btn.textContent = "+ Add";
      btn.setAttribute("aria-label", "Add " + name);
      btn.addEventListener("click", () => add(name, price));
      row.appendChild(btn);
    });

    fab.addEventListener("click", () => panel.classList.add("is-open"));
    panel.querySelector(".cart-close").addEventListener("click", () => panel.classList.remove("is-open"));
    panel.querySelector("[data-cart-clear]").addEventListener("click", () => { cart = {}; save(); render(); });

    panel.querySelector("[data-cart-send]").addEventListener("click", () => {
      const items = Object.entries(cart);
      if (!items.length) { panel.classList.add("shake"); setTimeout(() => panel.classList.remove("shake"), 400); return; }
      let total = 0;
      const lines = items.map(([name, v]) => { total += v.qty * v.price; return `• ${v.qty}× ${name} — ₹${v.qty * v.price}`; });
      const msg =
        "Hi Vienna! I'd like to place an order:\n\n" +
        lines.join("\n") +
        `\n\nTotal: ₹${total}\n\n(Sent from the Vienna website)`;
      window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    });

    render();
  }
});
