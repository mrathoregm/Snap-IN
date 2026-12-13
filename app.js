
/* =========================================
   SNAP IN - APP.JS
   Authentication, Profiles, Friends,
   Posts, Feed, Privacy, Notifications,
   Camera, Location, Themes, Navigation
   + 20 NEW PREMIUM RINGTONES
========================================= */

/* 1. SUPABASE CONFIGURATION */

const SUPABASE_URL = "https://qxmrjwugyoqxnvtruznd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_c6So9hrRFHCO-sKU0_4dqQ_aDYP3bq1";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

/* 2. HTML ELEMENTS */

const $ = id => document.getElementById(id);

const splashScreen = $("splash-screen");
const authScreen = $("auth-screen");
const mainScreen = $("main-screen");

const usernameInput = $("username-input");
const emailInput = $("email-input");
const passwordInput = $("password-input");
const loginBtn = $("login-btn");
const displayUsername = $("display-username");

const settingsBtn = $("settings-btn");
const settingsMenu = $("settings-menu");
const privacySelect = $("privacy-select");
const toggleDeviceMode = $("toggle-device-mode");
const enableNotifBtn = $("enable-notif-btn");
const logoutBtn = $("logout-btn");

const postContentInput = $("post-content-input");
const postImageInput = $("post-image-input");
const createPostBtn = $("create-post-btn");
const feedContainer = $("feed-container");
const filterSelect = $("filter-select");

const friendSearchInput = $("friend-search-input");
const friendSearchBtn = $("friend-search-btn");
const friendSearchResults = $("friend-search-results");
const friendRequestsContainer = $("friend-requests-container");
const friendsContainer = $("friends-container");

const notificationsContainer = $("notifications-container");

const locationFriendSelect = $("location-friend-select");
const locationDurationSelect = $("location-duration-select");
const sendLocationBtn = $("send-location-btn");
const stopLocationBtn = $("stop-location-btn");

const shareWhatsAppBtn = $("share-wa-btn");

const openCameraBtn = $("open-camera-btn");
const cameraModal = $("camera-modal");
const closeCameraBtn = $("close-camera-btn");
const cameraPreview = $("camera-preview");
const photoCanvas = $("photo-canvas");
const captureBtn = $("capture-btn");
const switchCamBtn = $("switch-cam-btn");

const callFriendSelect = $("call-friend-select");
const startAudioCallBtn = $("start-audio-call");
const startVideoCallBtn = $("start-video-call");
const callModal = $("call-modal");
const callStatus = $("call-status");
const remoteVideo = $("remote-video");
const localVideo = $("local-video");
const muteBtn = $("mute-btn");
const endCallBtn = $("end-call-btn");

const chatList = $("chat-list");
const conversationView = $("conversation-view");
const welcomePanel = $("welcome-panel");

/* 3. APP STATE */

let currentUser = null;
let currentProfile = null;
let currentStream = null;
let currentCamera = "environment";
let currentFriends = [];
let realtimeChannels = [];
let selectedPostImage = null;
let interfaceLoadingUserId = null;

/* 4. GENERAL HELPERS */

function showMessage(message) {
  alert(message);
}

function showScreen(screen) {
  [splashScreen, authScreen, mainScreen].forEach(item => {
    if (item) item.classList.remove("active");
  });

  if (screen) screen.classList.add("active");
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function getUsername(user) {
  return (
    user?.user_metadata?.username ||
    user?.email?.split("@")[0] ||
    "User"
  );
}

function formatDate(date) {
  return new Date(date).toLocaleString();
}

function showEmpty(container, message) {
  if (container) {
    container.innerHTML =
      `<p class="empty-message">${escapeHTML(message)}</p>`;
  }
}

/* =========================================
   5. NEW PREMIUM RINGTONE SYSTEM
   10 NOTIFICATION + 10 CALL TUNES
========================================= */

const SnapINRingtones = (() => {
  let audioContext = null;
  let activeNodes = [];
  let activeTimer = null;
  let activePreview = null;
  let generation = 0;
  let ringtoneEnabled = true;

  const STORAGE_KEYS = {
    notification: "snapin-notification-ringtone",
    call: "snapin-call-ringtone"
  };

  /*
    Original synthesized melodies.
    These are inspired by polished modern
    smartphone ringtone styles, not copied
    Samsung or Xiaomi recordings.
  */

  const notificationTunes = [
    {
      id: "notification-1",
      name: "Crystal Signature",
      style: "Bright crystal bells",
      bpm: 118,
      voice: "bell",
      bass: "soft",
      bars: [
        ["E6", "G6", "B6", "E7"],
        ["B6", "G6", "E6"]
      ]
    },
    {
      id: "notification-2",
      name: "Soft Piano Drop",
      style: "Warm piano",
      bpm: 92,
      voice: "piano",
      bass: "warm",
      bars: [
        ["C5", "E5", "G5", "C6"],
        ["G5", "E5", "D5"]
      ]
    },
    {
      id: "notification-3",
      name: "Digital Bloom",
      style: "Modern digital pluck",
      bpm: 128,
      voice: "pluck",
      bass: "pulse",
      bars: [
        ["A5", "C6", "E6", "G6"],
        ["E6", "C6", "A5"]
      ]
    },
    {
      id: "notification-4",
      name: "Golden Horizon",
      style: "Soft orchestral chime",
      bpm: 105,
      voice: "chime",
      bass: "soft",
      bars: [
        ["D5", "F#5", "A5", "D6"],
        ["A5", "F#5", "D5"]
      ]
    },
    {
      id: "notification-5",
      name: "Retro Spark",
      style: "Retro electronic",
      bpm: 135,
      voice: "retro",
      bass: "pulse",
      bars: [
        ["G5", "B5", "D6", "F6"],
        ["D6", "B5", "G5"]
      ]
    },
    {
      id: "notification-6",
      name: "Moonlight Keys",
      style: "Dreamy electric keys",
      bpm: 88,
      voice: "electric",
      bass: "warm",
      bars: [
        ["F5", "A5", "C6", "E6"],
        ["C6", "A5", "F5"]
      ]
    },
    {
      id: "notification-7",
      name: "Neon Tap",
      style: "Futuristic synth",
      bpm: 145,
      voice: "synth",
      bass: "pulse",
      bars: [
        ["C6", "D#6", "G6", "C7"],
        ["G6", "D#6", "C6"]
      ]
    },
    {
      id: "notification-8",
      name: "Silver Waves",
      style: "Airy glass tones",
      bpm: 100,
      voice: "glass",
      bass: "soft",
      bars: [
        ["A5", "C#6", "E6", "A6"],
        ["E6", "C#6", "A5"]
      ]
    },
    {
      id: "notification-9",
      name: "Classic Touch",
      style: "Classic melodic chime",
      bpm: 112,
      voice: "bell",
      bass: "warm",
      bars: [
        ["D6", "A5", "F#5", "A5"],
        ["D6", "F#6", "A6"]
      ]
    },
    {
      id: "notification-10",
      name: "Pulse Wave",
      style: "Modern rhythmic synth",
      bpm: 124,
      voice: "pluck",
      bass: "pulse",
      bars: [
        ["E5", "B5", "D6", "G6"],
        ["D6", "B5", "E6"]
      ]
    }
  ];

  const callTunes = [
    {
      id: "call-1",
      name: "Grand Symphony",
      style: "Cinematic orchestral",
      bpm: 108,
      voice: "orchestra",
      bass: "deep",
      bars: [
        ["C4", "G4", "C5", "E5", "G5", "E5", "D5", "C5"],
        ["A4", "C5", "E5", "A5", "G5", "E5", "D5", "C5"],
        ["F4", "A4", "C5", "F5", "E5", "D5", "C5", "A4"],
        ["G4", "B4", "D5", "G5", "F5", "D5", "B4", "G4"]
      ]
    },
    {
      id: "call-2",
      name: "Modern Galaxy",
      style: "Futuristic electronic",
      bpm: 122,
      voice: "synth",
      bass: "electro",
      bars: [
        ["E4", "B4", "E5", "G5", "B5", "G5", "E5", "D5"],
        ["C5", "G4", "C5", "E5", "G5", "E5", "C5", "B4"],
        ["A4", "E5", "A5", "C6", "E6", "C6", "A5", "G5"],
        ["B4", "F#5", "B5", "D6", "F#6", "D6", "B5", "A5"]
      ]
    },
    {
      id: "call-3",
      name: "Royal Piano",
      style: "Grand piano melody",
      bpm: 96,
      voice: "piano",
      bass: "warm",
      bars: [
        ["C4", "E4", "G4", "C5", "E5", "D5", "C5", "G4"],
        ["A3", "E4", "A4", "C5", "E5", "C5", "A4", "G4"],
        ["F3", "C4", "F4", "A4", "C5", "A4", "F4", "E4"],
        ["G3", "D4", "G4", "B4", "D5", "B4", "G4", "C5"]
      ]
    },
    {
      id: "call-4",
      name: "Ocean Drive",
      style: "Chill tropical electronic",
      bpm: 112,
      voice: "marimba",
      bass: "round",
      bars: [
        ["A4", "C5", "E5", "A5", "G5", "E5", "C5", "A4"],
        ["F4", "A4", "C5", "F5", "E5", "C5", "A4", "F4"],
        ["C4", "G4", "C5", "E5", "G5", "E5", "C5", "G4"],
        ["G4", "B4", "D5", "G5", "F5", "D5", "B4", "G4"]
      ]
    },
    {
      id: "call-5",
      name: "Night Rider",
      style: "Deep synthwave",
      bpm: 116,
      voice: "retro",
      bass: "electro",
      bars: [
        ["E3", "B3", "E4", "G4", "B4", "G4", "E4", "D4"],
        ["A3", "E4", "A4", "C5", "E5", "C5", "A4", "G4"],
        ["C4", "G4", "C5", "E5", "G5", "E5", "C5", "B4"],
        ["B3", "F#4", "B4", "D5", "F#5", "D5", "B4", "A4"]
      ]
    },
    {
      id: "call-6",
      name: "Dream Garden",
      style: "Soft ambient bells",
      bpm: 90,
      voice: "glass",
      bass: "soft",
      bars: [
        ["F4", "A4", "C5", "E5", "F5", "E5", "C5", "A4"],
        ["D4", "F4", "A4", "D5", "F5", "D5", "A4", "F4"],
        ["B3", "D4", "F4", "A4", "D5", "A4", "F4", "D4"],
        ["C4", "E4", "G4", "C5", "E5", "G5", "E5", "C5"]
      ]
    },
    {
      id: "call-7",
      name: "Urban Beat",
      style: "Contemporary rhythmic",
      bpm: 126,
      voice: "pluck",
      bass: "punch",
      bars: [
        ["G4", "D5", "G5", "B5", "D6", "B5", "G5", "F5"],
        ["E4", "B4", "E5", "G5", "B5", "G5", "E5", "D5"],
        ["C4", "G4", "C5", "E5", "G5", "E5", "C5", "B4"],
        ["D4", "A4", "D5", "F#5", "A5", "F#5", "D5", "C5"]
      ]
    },
    {
      id: "call-8",
      name: "Elegant Strings",
      style: "Warm string ensemble",
      bpm: 102,
      voice: "strings",
      bass: "orchestral",
      bars: [
        ["D4", "A4", "D5", "F#5", "A5", "F#5", "E5", "D5"],
        ["B3", "F#4", "B4", "D5", "F#5", "D5", "B4", "A4"],
        ["G3", "D4", "G4", "B4", "D5", "B4", "G4", "F#4"],
        ["A3", "E4", "A4", "C#5", "E5", "C#5", "A4", "D5"]
      ]
    },
    {
      id: "call-9",
      name: "Digital Sunrise",
      style: "Bright modern pop",
      bpm: 120,
      voice: "electric",
      bass: "round",
      bars: [
        ["C4", "G4", "C5", "E5", "G5", "E5", "D5", "C5"],
        ["F4", "C5", "F5", "A5", "C6", "A5", "G5", "F5"],
        ["A3", "E4", "A4", "C5", "E5", "C5", "B4", "A4"],
        ["G3", "D4", "G4", "B4", "D5", "B4", "G4", "C5"]
      ]
    },
    {
      id: "call-10",
      name: "Snap IN Signature",
      style: "Original signature melody",
      bpm: 114,
      voice: "signature",
      bass: "deep",
      bars: [
        ["E4", "G4", "B4", "E5", "G5", "B5", "G5", "E5"],
        ["D4", "F#4", "A4", "D5", "F#5", "A5", "F#5", "D5"],
        ["C4", "E4", "G4", "C5", "E5", "G5", "E5", "C5"],
        ["B3", "D4", "F#4", "B4", "D5", "F#5", "D5", "E5"]
      ]
    }
  ];

  const NOTE_MAP = {
    C: 0, "C#": 1, Db: 1,
    D: 2, "D#": 3, Eb: 3,
    E: 4, F: 5, "F#": 6,
    Gb: 6, G: 7, "G#": 8,
    Ab: 8, A: 9, "A#": 10,
    Bb: 10, B: 11
  };

  function noteFrequency(note) {
    const match = /^([A-G]#?b?)(-?\d)$/.exec(note);

    if (!match) return 440;

    const pitch = NOTE_MAP[match[1]];
    const octave = Number(match[2]);
    const midi = (octave + 1) * 12 + pitch;

    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function getAudioContext() {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Audio is not supported by this browser.");
    }

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    return audioContext;
  }

  function track(node) {
    activeNodes.push(node);
    return node;
  }

  function stop() {
    generation++;

    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }

    activeNodes.forEach(node => {
      try {
        if (typeof node.stop === "function") node.stop();
      } catch (_) {}

      try {
        node.disconnect();
      } catch (_) {}
    });

    activeNodes = [];
    activePreview = null;

    document.querySelectorAll("[data-ringtone-stop]")
      .forEach(button => {
        button.disabled = true;
        button.textContent = "Stop Preview";
      });
  }

  function setEnvelope(gain, start, length, peak) {
    gain.gain.setValueAtTime(0.0001, start);

    gain.gain.exponentialRampToValueAtTime(
      peak,
      start + Math.min(0.04, length * 0.18)
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      start + length
    );
  }

  function addOscillator(
    frequency,
    start,
    length,
    wave,
    volume,
    detune = 0
  ) {
    const ctx = getAudioContext();

    const oscillator = track(ctx.createOscillator());
    const gain = track(ctx.createGain());

    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.detune.setValueAtTime(detune, start);

    setEnvelope(gain, start, length, volume);

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(start);
    oscillator.stop(start + length + 0.04);
  }

  function addBell(freq, start, length, volume) {
    addOscillator(freq, start, length, "sine", volume);

    addOscillator(
      freq * 2.01,
      start,
      length * 0.55,
      "sine",
      volume * 0.28
    );

    addOscillator(
      freq * 3.9,
      start,
      length * 0.28,
      "sine",
      volume * 0.09
    );
  }

  function addPiano(freq, start, length, volume) {
    addOscillator(freq, start, length, "triangle", volume);

    addOscillator(
      freq * 2,
      start,
      length * 0.62,
      "sine",
      volume * 0.24
    );

    addOscillator(
      freq * 3,
      start,
      length * 0.3,
      "sine",
      volume * 0.08
    );
  }

  function addPluck(freq, start, length, volume) {
    addOscillator(
      freq,
      start,
      length * 0.75,
      "triangle",
      volume
    );

    addOscillator(
      freq * 2,
      start,
      length * 0.22,
      "sawtooth",
      volume * 0.1
    );
  }

  function addStrings(freq, start, length, volume) {
    addOscillator(
      freq,
      start,
      length,
      "sawtooth",
      volume * 0.34,
      -7
    );

    addOscillator(
      freq,
      start,
      length,
      "sawtooth",
      volume * 0.34,
      7
    );

    addOscillator(
      freq * 2,
      start,
      length * 0.7,
      "triangle",
      volume * 0.12
    );
  }

  function addVoice(freq, start, length, volume, voice) {
    switch (voice) {
      case "bell":
      case "chime":
      case "glass":
        addBell(freq, start, length, volume);
        break;

      case "piano":
        addPiano(freq, start, length, volume);
        break;

      case "pluck":
      case "marimba":
        addPluck(freq, start, length, volume);
        break;

      case "strings":
      case "orchestra":
        addStrings(freq, start, length, volume);
        break;

      case "retro":
        addOscillator(
          freq,
          start,
          length,
          "square",
          volume * 0.42
        );

        addOscillator(
          freq * 0.5,
          start,
          length,
          "triangle",
          volume * 0.4
        );
        break;

      case "synth":
        addOscillator(
          freq,
          start,
          length,
          "sawtooth",
          volume * 0.28
        );

        addOscillator(
          freq * 2,
          start,
          length * 0.65,
          "triangle",
          volume * 0.2
        );
        break;

      case "electric":
        addOscillator(
          freq,
          start,
          length,
          "triangle",
          volume * 0.7
        );

        addOscillator(
          freq * 2.01,
          start,
          length * 0.5,
          "sine",
          volume * 0.2
        );
        break;

      case "signature":
        addPiano(freq, start, length, volume * 0.55);
        addBell(freq * 2, start, length * 0.65, volume * 0.28);
        break;

      default:
        addOscillator(freq, start, length, "sine", volume);
    }
  }

  function addBass(freq, start, length, style) {
    const settings = {
      soft: ["sine", 0.045],
      warm: ["triangle", 0.06],
      pulse: ["square", 0.035],
      deep: ["sine", 0.09],
      electro: ["sawtooth", 0.045],
      round: ["triangle", 0.07],
      punch: ["square", 0.045],
      orchestral: ["sine", 0.065]
    };

    const [wave, volume] = settings[style] || settings.soft;

    addOscillator(
      freq / 2,
      start,
      length,
      wave,
      volume
    );
  }

  function scheduleTune(tune, type, shouldRepeat) {
    stop();

    const runId = generation;
    const ctx = getAudioContext();
    const start = ctx.currentTime + 0.08;

    const isCall = type === "call";
    const beat = 60 / tune.bpm;
    const barLength = beat * 4;
    const bars = tune.bars;
    const totalDuration = barLength * bars.length;

    bars.forEach((bar, barIndex) => {
      const barStart = start + barIndex * barLength;

      bar.forEach((note, noteIndex) => {
        const noteStart =
          barStart + noteIndex * beat * 0.5;

        const frequency = noteFrequency(note);
        const length = isCall ? beat * 0.68 : beat * 0.55;

        addVoice(
          frequency,
          noteStart,
          length,
          isCall ? 0.15 : 0.12,
          tune.voice
        );

        if (isCall && noteIndex % 2 === 0) {
          addBass(
            frequency,
            noteStart,
            beat * 0.85,
            tune.bass
          );
        }
      });

      if (isCall) {
        const root = noteFrequency(bar[0]);

        [1, 1.25, 1.5].forEach(ratio => {
          addOscillator(
            root * ratio,
            barStart,
            barLength * 0.92,
            "sine",
            0.018
          );
        });
      }
    });

    activePreview = tune.id;

    if (shouldRepeat) {
      activeTimer = setTimeout(() => {
        if (
          generation === runId &&
          activePreview === tune.id
        ) {
          scheduleTune(tune, type, true);
        }
      }, totalDuration * 1000);
    } else {
      activeTimer = setTimeout(() => {
        if (generation === runId) stop();
      }, totalDuration * 1000 + 250);
    }

    return true;
  }

  function getTunes(type) {
    return type === "notification"
      ? notificationTunes
      : callTunes;
  }

  function getSaved(type) {
    try {
      return localStorage.getItem(STORAGE_KEYS[type]);
    } catch (_) {
      return null;
    }
  }

  function save(type, id) {
    try {
      localStorage.setItem(STORAGE_KEYS[type], id);
      return true;
    } catch (error) {
      console.warn("Could not save ringtone.", error);
      showMessage("Could not save ringtone on this device.");
      return false;
    }
  }

  function getSelected(type) {
    const tunes = getTunes(type);
    const savedId = getSaved(type);

    return tunes.find(tune => tune.id === savedId) || tunes[0];
  }

  function renderCategory(type) {
    const tunes = getTunes(type);
    const selected = getSelected(type);

    return tunes.map(tune => {
      const isSelected = selected.id === tune.id;

      return `
        <div class="snapin-tone-item">
          <div class="snapin-tone-info">
            <strong>${escapeHTML(tune.name)}</strong>
            <small>${escapeHTML(tune.style)}</small>
          </div>

          <div class="snapin-tone-actions">
            <button
              type="button"
              class="snapin-tone-preview"
              data-tone-preview="${tune.id}"
              data-tone-type="${type}">
              ▶ Preview
            </button>

            <button
              type="button"
              class="snapin-tone-select ${isSelected ? "is-selected" : ""}"
              data-tone-select="${tune.id}"
              data-tone-type="${type}">
              ${isSelected ? "Selected ✓" : "Select"}
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderSettings() {
    const host = $("snapin-ringtone-settings");

    if (!host) return;

    host.innerHTML = `
      <div class="snapin-ringtone-heading">
        <span class="snapin-ringtone-icon">♫</span>
        <div>
          <strong>Premium Ringtones</strong>
          <small>20 original melodies for Snap IN</small>
        </div>
      </div>

      <section class="snapin-tone-section">
        <h4>🔔 Notification Ringtones</h4>
        <p>Short, distinct notification sounds.</p>
        <div class="snapin-tone-list">
          ${renderCategory("notification")}
        </div>
      </section>

      <section class="snapin-tone-section">
        <h4>📞 Call Ringtones</h4>
        <p>Longer multi-layer melodies that repeat during preview.</p>
        <div class="snapin-tone-list">
          ${renderCategory("call")}
        </div>
      </section>

      <button
        type="button"
        class="snapin-tone-stop"
        data-ringtone-stop
        disabled>
        Stop Preview
      </button>

      <p class="snapin-tone-note">
        Selected ringtones are saved on this device.
      </p>
    `;
  }

  function handleClick(event) {
    const preview = event.target.closest("[data-tone-preview]");
    const select = event.target.closest("[data-tone-select]");
    const stopButton = event.target.closest("[data-ringtone-stop]");

    if (stopButton) {
      stop();
      return;
    }

    if (preview) {
      const type = preview.dataset.toneType;
      const id = preview.dataset.tonePreview;

      const tune = getTunes(type).find(item => item.id === id);

      if (!tune) return;

      try {
        const played = scheduleTune(tune, type, false);

        if (played) {
          document.querySelectorAll("[data-ringtone-stop]")
            .forEach(button => {
              button.disabled = false;
              button.textContent = "■ Stop Preview";
            });
        }
      } catch (error) {
        console.error(error);
        showMessage(error.message || "Could not play ringtone.");
      }

      return;
    }

    if (select) {
      const type = select.dataset.toneType;
      const id = select.dataset.toneSelect;

      if (!getTunes(type).some(item => item.id === id)) return;

      stop();

      if (save(type, id)) {
        renderSettings();

        showMessage(
          type === "notification"
            ? "Notification ringtone saved."
            : "Call ringtone saved."
        );
      }
    }
  }

  function addStyles() {
    if ($("snapin-ringtone-style")) return;

    const style = document.createElement("style");
    style.id = "snapin-ringtone-style";

    style.textContent = `
      #snapin-ringtone-settings {
        margin-top: 14px;
        padding: 14px 0;
        border-top: 1px solid var(--wa-border);
      }

      .snapin-ringtone-heading {
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 15px;
      }

      .snapin-ringtone-icon {
        width: 39px;
        height: 39px;
        display: grid;
        place-items: center;
        border-radius: 12px;
        color: #fff;
        background: linear-gradient(135deg, #0b9d85, #5369d8);
        font-size: 23px;
      }

      .snapin-ringtone-heading strong,
      .snapin-ringtone-heading small {
        display: block;
      }

      .snapin-ringtone-heading strong {
        color: var(--wa-text);
        font-size: 14px;
      }

      .snapin-ringtone-heading small {
        margin-top: 3px;
        color: var(--wa-muted);
        font-size: 10px;
      }

      .snapin-tone-section {
        margin: 13px 0;
      }

      .snapin-tone-section h4 {
        margin: 0 0 5px;
        color: var(--wa-text);
        font-size: 12px;
      }

      .snapin-tone-section > p {
        margin: 0 0 9px;
        color: var(--wa-muted);
        font-size: 10px;
      }

      .snapin-tone-list {
        display: grid;
        gap: 7px;
      }

      .snapin-tone-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px;
        border: 1px solid var(--wa-border);
        border-radius: 11px;
        background: var(--wa-input);
      }

      .snapin-tone-info {
        min-width: 0;
      }

      .snapin-tone-info strong,
      .snapin-tone-info small {
        display: block;
      }

      .snapin-tone-info strong {
        color: var(--wa-text);
        font-size: 11px;
      }

      .snapin-tone-info small {
        margin-top: 3px;
        color: var(--wa-muted);
        font-size: 9px;
      }

      .snapin-tone-actions {
        display: flex;
        flex-shrink: 0;
        gap: 5px;
      }

      .snapin-tone-actions button,
      .snapin-tone-stop {
        border: 1px solid var(--wa-border);
        border-radius: 8px;
        padding: 7px 9px;
        font-size: 9px;
        font-weight: 700;
        cursor: pointer;
      }

      .snapin-tone-preview,
      .snapin-tone-select {
        color: var(--wa-text);
        background: transparent;
      }

      .snapin-tone-select.is-selected {
        color: #fff;
        background: #078b78;
        border-color: #078b78;
      }

      .snapin-tone-stop {
        width: 100%;
        margin-top: 8px;
        color: #fff;
        background: #a33d48;
        border-color: #a33d48;
      }

      .snapin-tone-stop:disabled {
        opacity: .45;
        cursor: not-allowed;
      }

      .snapin-tone-note {
        margin: 9px 0 0;
        color: var(--wa-muted);
        font-size: 9px;
        line-height: 1.5;
      }

      @media (max-width: 420px) {
        .snapin-tone-item {
          align-items: flex-start;
          flex-direction: column;
        }

        .snapin-tone-actions {
          width: 100%;
        }

        .snapin-tone-actions button {
          flex: 1;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function initialize() {
    const menu = $("settings-menu");

    if (!menu) return;

    let host = $("snapin-ringtone-settings");

    if (!host) {
      host = document.createElement("div");
      host.id = "snapin-ringtone-settings";
      menu.appendChild(host);
    }

    addStyles();
    renderSettings();

    if (!menu.dataset.ringtoneListenerAdded) {
      menu.addEventListener("click", handleClick);
      menu.dataset.ringtoneListenerAdded = "true";
    }
  }

  function playNotification() {
    if (!ringtoneEnabled) return;

    try {
      scheduleTune(
        getSelected("notification"),
        "notification",
        false
      );
    } catch (error) {
      console.error("Notification ringtone error:", error);
    }
  }

  function startCall() {
    if (!ringtoneEnabled) return;

    try {
      scheduleTune(getSelected("call"), "call", true);
    } catch (error) {
      console.error("Call ringtone error:", error);
    }
  }

  function stopCall() {
    stop();
  }

  return {
    initialize,
    stop,
    playNotification,
    startCall,
    stopCall,
    getSelected,
    notificationTunes,
    callTunes
  };
})();

/* Incoming-call / call-ended events */

window.addEventListener("snapin:incoming-call", () => {
  SnapINRingtones.startCall();
});

window.addEventListener("snapin:call-ended", () => {
  SnapINRingtones.stopCall();
});

/* 6. AUTHENTICATION */

async function loginOrSignup() {
  const username = usernameInput?.value.trim() || "";
  const email = emailInput?.value.trim() || "";
  const password = passwordInput?.value || "";

  if (!email || !password) {
    showMessage("Please enter email and password.");
    return;
  }

  if (password.length < 6) {
    showMessage("Password must contain at least 6 characters.");
    return;
  }

  if (loginBtn) {
    loginBtn.disabled = true;
    loginBtn.textContent = "Please wait...";
  }

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (!error && data.user) {
      passwordInput.value = "";
      await updateUserInterface(data.user);
      return;
    }

    const createAccount = confirm(
      "Login failed.\n\n" +
      "Press OK only if you want to create a new account.\n" +
      "Press Cancel to check your login details."
    );

    if (!createAccount) return;

    if (!username) {
      showMessage("Enter a username for your new account.");
      return;
    }

    const { data: signupData, error: signupError } =
      await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { username } }
      });

    if (signupError) throw signupError;

    if (signupData.session) {
      await updateUserInterface(signupData.user);
      showMessage("Account created successfully.");
    } else {
      showMessage(
        "Registration submitted. Please verify your email, then log in."
      );
    }

  } catch (error) {
    console.error(error);
    showMessage(error.message || "Authentication failed.");

  } finally {
    if (loginBtn) {
      loginBtn.disabled = false;
      loginBtn.textContent = "Login / Sign Up";
    }
  }
}

loginBtn?.addEventListener("click", loginOrSignup);

/* 7. USER PROFILE */

async function loadProfile() {
  if (!currentUser) return;

  const { data, error } = await supabaseClient
    .from("profiles")
    .select("id, username, created_at, is_private")
    .eq("id", currentUser.id)
    .single();

  if (error) throw error;

  currentProfile = data;

  if (displayUsername) {
    displayUsername.textContent =
      data.username || getUsername(currentUser);
  }

  if (privacySelect) {
    privacySelect.value = data.is_private ? "private" : "public";
  }
}

async function updatePrivacy() {
  if (!currentUser || !privacySelect) return;

  const isPrivate = privacySelect.value === "private";

  const { error } = await supabaseClient
    .from("profiles")
    .update({ is_private: isPrivate })
    .eq("id", currentUser.id);

  if (error) {
    showMessage(error.message);
    return;
  }

  if (currentProfile) currentProfile.is_private = isPrivate;

  showMessage("Privacy settings updated.");
}

privacySelect?.addEventListener("change", updatePrivacy);

/* 8. MAIN INTERFACE */

async function updateUserInterface(user) {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    interfaceLoadingUserId = null;
    showScreen(authScreen);
    return;
  }

  if (interfaceLoadingUserId === user.id) return;

  interfaceLoadingUserId = user.id;
  currentUser = user;

  try {
    await loadProfile();
    showScreen(mainScreen);

    await Promise.allSettled([
      loadFeed(),
      loadFriendRequests(),
      loadFriends(),
      loadNotifications()
    ]);

    subscribeToUpdates();

  } catch (error) {
    console.error("Profile loading error:", error);
    showMessage(error.message || "Could not load profile.");

  } finally {
    interfaceLoadingUserId = null;
  }
}

/* 9. SESSION CHECK */

async function checkLoginSession() {
  try {
    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await updateUserInterface(data.session.user);
    } else {
      showScreen(authScreen);
    }

  } catch (error) {
    console.error(error);
    showScreen(authScreen);
  }
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    setTimeout(() => {
      if (
        currentUser?.id !== session.user.id &&
        interfaceLoadingUserId !== session.user.id
      ) {
        updateUserInterface(session.user);
      }
    }, 0);
  }

  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    interfaceLoadingUserId = null;

    realtimeChannels.forEach(channel => {
      supabaseClient.removeChannel(channel);
    });

    realtimeChannels = [];
    SnapINRingtones.stop();
    showScreen(authScreen);
  }
});

/* 10. LOGOUT */

logoutBtn?.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to logout?")) return;

  try {
    await stopCamera();
    await endCurrentCall();
    SnapINRingtones.stop();

    realtimeChannels.forEach(channel => {
      supabaseClient.removeChannel(channel);
    });

    realtimeChannels = [];

    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    if (passwordInput) passwordInput.value = "";

    settingsMenu?.classList.add("hidden");

  } catch (error) {
    showMessage(error.message || "Logout failed.");
  }
});

/* 11. SETTINGS MENU */

settingsBtn?.addEventListener("click", event => {
  event.stopPropagation();
  settingsMenu?.classList.toggle("hidden");
});

settingsMenu?.addEventListener("click", event => {
  event.stopPropagation();
});

document.addEventListener("click", event => {
  if (
    settingsBtn &&
    settingsMenu &&
    !settingsBtn.contains(event.target) &&
    !settingsMenu.contains(event.target)
  ) {
    settingsMenu.classList.add("hidden");
  }
});

/* 12. DEVICE MODE */

toggleDeviceMode?.addEventListener("click", () => {
  document.body.classList.toggle("desktop-mode");

  showMessage(
    document.body.classList.contains("desktop-mode")
      ? "Desktop mode enabled."
      : "Mobile mode enabled."
  );
});

/* 13. BROWSER NOTIFICATION PERMISSION */

enableNotifBtn?.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    showMessage("Notifications are not supported.");
    return;
  }

  try {
    const permission = await Notification.requestPermission();

    showMessage(
      permission === "granted"
        ? "Browser notification permission enabled."
        : "Notification permission was not granted."
    );

  } catch (error) {
    showMessage(error.message);
  }
});

/* 14. WHATSAPP SHARE */

shareWhatsAppBtn?.addEventListener("click", () => {
  const url = "https://wa.me/?text=" +
    encodeURIComponent("Check out Snap IN!");

  window.open(url, "_blank", "noopener,noreferrer");
});

/* 15. FRIEND SEARCH */

friendSearchBtn?.addEventListener("click", searchFriends);

async function searchFriends() {
  const term = friendSearchInput?.value.trim();

  if (!term) {
    showMessage("Enter a username to search.");
    return;
  }

  if (!currentUser || !friendSearchBtn) return;

  friendSearchBtn.disabled = true;

  try {
    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id, username, is_private")
      .ilike("username", `%${term}%`)
      .neq("id", currentUser.id)
      .limit(20);

    if (error) throw error;

    if (!data.length) {
      showEmpty(friendSearchResults, "No users found.");
      return;
    }

    friendSearchResults.innerHTML = data.map(profile => `
      <div class="friend-card">
        <span>${escapeHTML(profile.username || "User")}</span>
        <button class="action-btn"
          data-send-request="${escapeHTML(profile.id)}">
          Add Friend
        </button>
      </div>
    `).join("");

  } catch (error) {
    showMessage(error.message);

  } finally {
    friendSearchBtn.disabled = false;
  }
}

friendSearchResults?.addEventListener("click", async event => {
  const button = event.target.closest("[data-send-request]");
  if (!button || !currentUser) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .insert({
        sender_id: currentUser.id,
        receiver_id: button.dataset.sendRequest,
        status: "pending"
      });

    if (error) throw error;

    button.disabled = true;
    button.textContent = "Request Sent";

    showMessage("Friend request sent.");

  } catch (error) {
    showMessage(error.message);
  }
});

/* 16. FRIEND REQUESTS */

async function loadFriendRequests() {
  if (!currentUser || !friendRequestsContainer) return;

  const { data, error } = await supabaseClient
    .from("friend_requests")
    .select("id, sender_id, created_at")
    .eq("receiver_id", currentUser.id)
    .eq("status", "pending");

  if (error) throw error;

  if (!data.length) {
    showEmpty(friendRequestsContainer, "No pending requests.");
    return;
  }

  const senderIds = data.map(item => item.sender_id);

  const { data: profiles, error: profileError } =
    await supabaseClient
      .from("profiles")
      .select("id, username")
      .in("id", senderIds);

  if (profileError) throw profileError;

  const profileMap = Object.fromEntries(
    profiles.map(profile => [profile.id, profile.username])
  );

  friendRequestsContainer.innerHTML = data.map(request => `
    <div class="friend-card">
      <span>${escapeHTML(profileMap[request.sender_id] || "User")}</span>
      <button class="action-btn"
        data-accept-request="${escapeHTML(request.id)}">
        Accept
      </button>
      <button class="danger-btn"
        data-reject-request="${escapeHTML(request.id)}">
        Reject
      </button>
    </div>
  `).join("");
}

friendRequestsContainer?.addEventListener("click", async event => {
  const accept = event.target.closest("[data-accept-request]");
  const reject = event.target.closest("[data-reject-request]");

  if ((!accept && !reject) || !currentUser) return;

  try {
    if (accept) {
      const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status: "accepted" })
        .eq("id", accept.dataset.acceptRequest)
        .eq("receiver_id", currentUser.id);

      if (error) throw error;

      showMessage("Friend request accepted.");
    }

    if (reject) {
      const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status: "rejected" })
        .eq("id", reject.dataset.rejectRequest)
        .eq("receiver_id", currentUser.id);

      if (error) throw error;

      showMessage("Friend request rejected.");
    }

    await loadFriendRequests();
    await loadFriends();

  } catch (error) {
    showMessage(error.message);
  }
});

/* 17. FRIEND LIST */

async function loadFriends() {
  if (!currentUser) return;

  const { data, error } = await supabaseClient
    .from("friend_requests")
    .select("sender_id, receiver_id")
    .eq("status", "accepted")
    .or(
      `sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
    );

  if (error) throw error;

  const friendIds = [...new Set(data.map(item =>
    item.sender_id === currentUser.id
      ? item.receiver_id
      : item.sender_id
  ))];

  if (!friendIds.length) {
    currentFriends = [];
    showEmpty(friendsContainer, "No friends added yet.");
    updateFriendDropdowns();
    return;
  }

  const { data: profiles, error: profileError } =
    await supabaseClient
      .from("profiles")
      .select("id, username")
      .in("id", friendIds);

  if (profileError) throw profileError;

  currentFriends = profiles || [];

  if (friendsContainer) {
    friendsContainer.innerHTML = currentFriends.map(friend => `
      <div class="friend-card">
        ${escapeHTML(friend.username || "User")}
      </div>
    `).join("");
  }

  updateFriendDropdowns();
}

function updateFriendDropdowns() {
  [locationFriendSelect, callFriendSelect].forEach(select => {
    if (!select) return;

    const oldValue = select.value;

    select.innerHTML =
      '<option value="">Select a friend</option>' +
      currentFriends.map(friend => `
        <option value="${escapeHTML(friend.id)}">
          ${escapeHTML(friend.username || "User")}
        </option>
      `).join("");

    if (currentFriends.some(friend => friend.id === oldValue)) {
      select.value = oldValue;
    }
  });
}

/* 18. CREATE POST AND PHOTO UPLOAD */

createPostBtn?.addEventListener("click", createPost);

async function createPost() {
  if (!currentUser || !createPostBtn) return;

  const content = postContentInput?.value.trim() || "";
  const file = postImageInput?.files?.[0] || selectedPostImage;

  if (!content && !file) {
    showMessage("Write something or select a photo.");
    return;
  }

  if (file && !file.type.startsWith("image/")) {
    showMessage("Please select an image file.");
    return;
  }

  createPostBtn.disabled = true;
  let uploadedImagePath = null;

  try {
    let imagePath = null;

    if (file) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      imagePath = `${currentUser.id}/${Date.now()}_${safeName}`;

      const { error: uploadError } =
        await supabaseClient.storage
          .from("snappin-media")
          .upload(imagePath, file, {
            contentType: file.type,
            upsert: false
          });

      if (uploadError) throw uploadError;
      uploadedImagePath = imagePath;
    }

    const { error } = await supabaseClient
      .from("posts")
      .insert({
        user_id: currentUser.id,
        content,
        image_url: imagePath
      });

    if (error) throw error;

    if (postContentInput) postContentInput.value = "";
    if (postImageInput) postImageInput.value = "";

    selectedPostImage = null;

    showMessage("Post published successfully.");
    await loadFeed();

  } catch (error) {
    console.error(error);

    if (uploadedImagePath) {
      await supabaseClient.storage
        .from("snappin-media")
        .remove([uploadedImagePath]);
    }

    showMessage(error.message || "Could not publish post.");

  } finally {
    createPostBtn.disabled = false;
  }
}

/* 19. LOAD FEED */

async function loadFeed() {
  if (!currentUser || !feedContainer) return;

  feedContainer.innerHTML = "Loading posts...";

  try {
    const { data: posts, error } = await supabaseClient
      .from("posts")
      .select("id, user_id, content, image_url, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    if (!posts.length) {
      showEmpty(feedContainer, "No posts available yet.");
      return;
    }

    const userIds = [...new Set(posts.map(post => post.user_id))];

    const { data: profiles, error: profileError } =
      await supabaseClient
        .from("profiles")
        .select("id, username")
        .in("id", userIds);

    if (profileError) throw profileError;

    const profileMap = Object.fromEntries(
      profiles.map(profile => [profile.id, profile.username])
    );

    let html = "";

    for (const post of posts) {
      let imageHTML = "";

      if (post.image_url) {
        const { data: signedData, error: signedError } =
          await supabaseClient.storage
            .from("snappin-media")
            .createSignedUrl(post.image_url, 3600);

        if (!signedError && signedData?.signedUrl) {
          imageHTML = `
            <img class="post-image"
              src="${escapeHTML(signedData.signedUrl)}"
              alt="Post image">
          `;
        }
      }

      html += `
        <article class="post-card">
          <div class="post-header">
            <strong>${escapeHTML(profileMap[post.user_id] || "User")}</strong>
            <small>${escapeHTML(formatDate(post.created_at))}</small>
          </div>

          <p>${escapeHTML(post.content || "")}</p>
          ${imageHTML}

          ${
            post.user_id === currentUser.id
              ? `<button class="danger-btn"
                   data-delete-post="${escapeHTML(post.id)}">
                   Delete
                 </button>`
              : ""
          }
        </article>
      `;
    }

    feedContainer.innerHTML = html;

  } catch (error) {
    console.error("Feed error:", error);
    showEmpty(feedContainer, "Could not load feed: " + error.message);
  }
}

filterSelect?.addEventListener("change", loadFeed);

/* 20. DELETE OWN POST */

feedContainer?.addEventListener("click", async event => {
  const button = event.target.closest("[data-delete-post]");

  if (!button || !currentUser) return;
  if (!confirm("Delete this post?")) return;

  try {
    const postId = button.dataset.deletePost;

    const { data: post, error: readError } = await supabaseClient
      .from("posts")
      .select("id, image_url")
      .eq("id", postId)
      .eq("user_id", currentUser.id)
      .single();

    if (readError) throw readError;

    const { error } = await supabaseClient
      .from("posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", currentUser.id);

    if (error) throw error;

    if (post.image_url) {
      await supabaseClient.storage
        .from("snappin-media")
        .remove([post.image_url]);
    }

    await loadFeed();

  } catch (error) {
    showMessage(error.message);
  }
});

/* 21. NOTIFICATIONS */

async function loadNotifications() {
  if (!currentUser || !notificationsContainer) return;

  const { data, error } = await supabaseClient
    .from("notifications")
    .select("id, title, message, is_read, created_at")
    .eq("recipient_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  if (!data.length) {
    showEmpty(notificationsContainer, "No notifications.");
    return;
  }

  notificationsContainer.innerHTML = data.map(item => `
    <div class="notification-card">
      <strong>${escapeHTML(item.title || "Notification")}</strong>
      <p>${escapeHTML(item.message || "")}</p>
      <small>${escapeHTML(formatDate(item.created_at))}</small>

      ${
        !item.is_read
          ? `<button data-read-notification="${escapeHTML(item.id)}">
               Mark as read
             </button>`
          : "<small>Read</small>"
      }
    </div>
  `).join("");
}

notificationsContainer?.addEventListener("click", async event => {
  const button = event.target.closest("[data-read-notification]");

  if (!button || !currentUser) return;

  const { error } = await supabaseClient
    .from("notifications")
    .update({ is_read: true })
    .eq("id", button.dataset.readNotification)
    .eq("recipient_id", currentUser.id);

  if (error) {
    showMessage(error.message);
    return;
  }

  await loadNotifications();
});

/* 22. ONE-TIME LOCATION SHARING */

sendLocationBtn?.addEventListener("click", async () => {
  if (!currentUser) return;

  const receiverId = locationFriendSelect?.value;

  if (!receiverId) {
    showMessage("Select a friend first.");
    return;
  }

  if (!confirm(
    "This shares your current location once with the selected friend. Continue?"
  )) return;

  if (!navigator.geolocation) {
    showMessage("Location is not supported by this browser.");
    return;
  }

  sendLocationBtn.disabled = true;

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        const duration = Number(locationDurationSelect?.value || 15);

        if (![15, 30, 60].includes(duration)) {
          throw new Error("Invalid sharing duration.");
        }

        const expiresAt = new Date(
          Date.now() + duration * 60 * 1000
        ).toISOString();

        const { error } = await supabaseClient
          .from("private_location_shares")
          .upsert({
            sender_id: currentUser.id,
            receiver_id: receiverId,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            updated_at: new Date().toISOString(),
            expires_at: expiresAt
          }, {
            onConflict: "sender_id,receiver_id"
          });

        if (error) throw error;

        showMessage(
          "Your location has been shared once. " +
          "It will expire according to the selected duration."
        );

      } catch (error) {
        showMessage(error.message);

      } finally {
        sendLocationBtn.disabled = false;
      }
    },

    () => {
      sendLocationBtn.disabled = false;
      showMessage("Location permission denied or unavailable.");
    },

    {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 0
    }
  );
});

stopLocationBtn?.addEventListener("click", async () => {
  if (!currentUser) return;

  const receiverId = locationFriendSelect?.value;

  if (!receiverId) {
    showMessage("Select a friend first.");
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("private_location_shares")
      .delete()
      .eq("sender_id", currentUser.id)
      .eq("receiver_id", receiverId);

    if (error) throw error;

    showMessage("Location sharing stopped.");

  } catch (error) {
    showMessage(error.message);
  }
});

/* 23. CAMERA */

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("Camera requires HTTPS or localhost.");
    return;
  }

  try {
    await stopCamera();

    currentStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: currentCamera },
      audio: false
    });

    if (cameraPreview) {
      cameraPreview.srcObject = currentStream;
    }

    cameraModal?.classList.remove("hidden");
    await cameraPreview?.play();

  } catch (error) {
    console.error(error);
    showMessage("Could not open camera. Check camera permission.");
    await stopCamera();
  }
}

async function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
    currentStream = null;
  }

  if (cameraPreview) {
    cameraPreview.srcObject = null;
  }
}

openCameraBtn?.addEventListener("click", startCamera);

closeCameraBtn?.addEventListener("click", async () => {
  await stopCamera();
  cameraModal?.classList.add("hidden");
});

switchCamBtn?.addEventListener("click", async () => {
  if (!currentStream) return;

  currentCamera =
    currentCamera === "environment" ? "user" : "environment";

  await startCamera();
});

/* 24. CAPTURE PHOTO */

captureBtn?.addEventListener("click", () => {
  if (
    !currentStream ||
    !cameraPreview?.videoWidth ||
    !photoCanvas
  ) {
    showMessage("Camera is not ready.");
    return;
  }

  photoCanvas.width = cameraPreview.videoWidth;
  photoCanvas.height = cameraPreview.videoHeight;

  const context = photoCanvas.getContext("2d");

  context.drawImage(
    cameraPreview,
    0,
    0,
    photoCanvas.width,
    photoCanvas.height
  );

  photoCanvas.toBlob(blob => {
    if (!blob) {
      showMessage("Could not capture photo.");
      return;
    }

    selectedPostImage = new File(
      [blob],
      `SnapIN_${Date.now()}.jpg`,
      { type: "image/jpeg" }
    );

    if (postImageInput) {
      const transfer = new DataTransfer();
      transfer.items.add(selectedPostImage);
      postImageInput.files = transfer.files;
    }

    showMessage(
      "Photo captured. Now press Create Post to publish it."
    );

    stopCamera();
    cameraModal?.classList.add("hidden");

  }, "image/jpeg", 0.92);
});

/* 25. REALTIME UPDATES */

function subscribeToUpdates() {
  realtimeChannels.forEach(channel => {
    supabaseClient.removeChannel(channel);
  });

  realtimeChannels = [];

  if (!currentUser) return;

  const tables = [
    ["posts", loadFeed],

    ["friend_requests", async () => {
      await loadFriendRequests();
      await loadFriends();
    }],

    ["notifications", loadNotifications]
  ];

  tables.forEach(([table, refresh]) => {
    const channel = supabaseClient
      .channel(`snap-in-${table}-${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table
        },
        payload => {
          if (
            table === "notifications" &&
            payload.eventType === "INSERT" &&
            payload.new?.recipient_id === currentUser?.id
          ) {
            SnapINRingtones.playNotification();
          }

          refresh();
        }
      )
      .subscribe();

    realtimeChannels.push(channel);
  });
}

/* 26. CALLING STATUS */

function showCallSetupMessage(type) {
  callModal?.classList.remove("hidden");

  if (callStatus) {
    callStatus.textContent =
      `${type} calling is not connected yet.`;
  }

  showMessage(
    "Audio and video calling will be connected in the next step. " +
    "No call has been started."
  );
}

startAudioCallBtn?.addEventListener("click", () => {
  showCallSetupMessage("Audio");
});

startVideoCallBtn?.addEventListener("click", () => {
  showCallSetupMessage("Video");
});

muteBtn?.addEventListener("click", () => {
  showMessage("No active call.");
});

async function endCurrentCall() {
  SnapINRingtones.stopCall();

  if (localVideo) localVideo.srcObject = null;
  if (remoteVideo) remoteVideo.srcObject = null;
}

endCallBtn?.addEventListener("click", async () => {
  await endCurrentCall();

  callModal?.classList.add("hidden");

  if (callStatus) {
    callStatus.textContent = "Ready to connect.";
  }
});

/* 27. THEMES AND BACKGROUND DECORATIONS */

(() => {
  const body = document.body;
  const messenger = document.querySelector(".messenger-app");
  const conversation = $("conversation-view");
  const welcome = $("welcome-panel");
  const menu = $("settings-menu");

  if (!messenger) return;

  const themes = ["kids", "mens", "girls", "romance"];

  const themeDecorations = {
    kids: [
      "🧸", "⭐", "🌈", "🦋", "🎈", "🍭",
      "🐻", "🌼", "🚀", "🐣", "💫", "🎨"
    ],

    mens: [
      "⚡", "⚽", "🎧", "🚀", "🎮", "🏀",
      "💻", "◇", "◆", "✦", "◈", "⬡"
    ],

    girls: [
      "🌸", "♡", "✿", "🦋", "✨", "🌷",
      "💜", "🌙", "⭐", "🎀", "❀", "♥"
    ],

    romance: [
      "❤️", "💕", "💞", "💘", "🌹", "💌",
      "💗", "✨", "🕊️", "🌷", "💓", "♥"
    ]
  };

  function updateDecorations(theme) {
    const layer = $("snapin-theme-decoration");
    if (!layer) return;

    const symbols = themeDecorations[theme];
    if (!symbols) return;

    layer.querySelectorAll(".theme-deco").forEach((element, index) => {
      element.textContent = symbols[index % symbols.length];
    });
  }

  function applyTheme(theme) {
    if (!themes.includes(theme)) return;

    body.dataset.theme = theme;

    try {
      localStorage.setItem("snapin-theme", theme);
    } catch (error) {
      console.warn("Theme preference could not be saved.", error);
    }

    const selector = $("snapin-theme-select");

    if (selector) selector.value = theme;

    document.querySelectorAll("[data-snapin-theme]").forEach(button => {
      button.classList.toggle(
        "selected",
        button.dataset.snapinTheme === theme
      );
    });

    updateDecorations(theme);
  }

  let savedTheme = "mens";

  try {
    const storedTheme = localStorage.getItem("snapin-theme");

    if (themes.includes(storedTheme)) {
      savedTheme = storedTheme;
    }
  } catch (error) {
    console.warn("Could not read saved theme.", error);
  }

  if (menu && !$("snapin-theme-settings")) {
    const themeBox = document.createElement("div");

    themeBox.id = "snapin-theme-settings";
    themeBox.className = "snapin-theme-settings";

    themeBox.innerHTML = `
      <div class="theme-heading">Appearance</div>

      <label for="snapin-theme-select">
        Choose your theme
      </label>

      <select id="snapin-theme-select">
        <option value="kids">🧸 Kids Theme</option>
        <option value="mens">⚡ Men's Theme</option>
        <option value="girls">🌸 Girls' Theme</option>
        <option value="romance">❤️ Romance Theme</option>
      </select>

      <p class="theme-description">
        Change the look and background of Snap IN.
      </p>
    `;

    menu.prepend(themeBox);

    themeBox.querySelector("select").addEventListener(
      "change",
      event => applyTheme(event.target.value)
    );
  }

  function createDecorationLayer() {
    if ($("snapin-theme-decoration")) return;

    const layer = document.createElement("div");

    layer.id = "snapin-theme-decoration";
    layer.setAttribute("aria-hidden", "true");

    layer.innerHTML = `
      <span class="theme-deco deco-1"></span>
      <span class="theme-deco deco-2"></span>
      <span class="theme-deco deco-3"></span>
      <span class="theme-deco deco-4"></span>
      <span class="theme-deco deco-5"></span>
      <span class="theme-deco deco-6"></span>
      <span class="theme-deco deco-7"></span>
      <span class="theme-deco deco-8"></span>
      <span class="theme-deco deco-9"></span>
      <span class="theme-deco deco-10"></span>
      <span class="theme-deco deco-11"></span>
      <span class="theme-deco deco-12"></span>
    `;

    messenger.appendChild(layer);
  }

  if (!$("snapin-theme-style")) {
    const style = document.createElement("style");

    style.id = "snapin-theme-style";

    style.textContent = `
      .snapin-theme-settings {
        padding: 8px 0 14px;
        border-bottom: 1px solid var(--wa-border);
      }

      .snapin-theme-settings .theme-heading {
        margin-bottom: 12px;
        color: var(--wa-text);
        font-size: 14px;
        font-weight: 800;
      }

      .snapin-theme-settings label {
        display: block;
        margin-bottom: 8px;
        color: var(--wa-muted);
        font-size: 11px;
      }

      .snapin-theme-settings select {
        width: 100%;
        height: 42px;
        padding: 0 10px;
        color: var(--wa-text);
        background: var(--wa-input);
        border: 1px solid var(--wa-border);
        border-radius: 10px;
        outline: none;
      }

      .theme-description {
        margin-top: 9px;
        color: var(--wa-muted);
        font-size: 10px;
        line-height: 1.5;
      }

      #snapin-theme-decoration {
        position: absolute;
        inset: 76px 0 0;
        overflow: hidden;
        pointer-events: none;
        z-index: 0;
        opacity: .12;
      }

      #snapin-theme-decoration .theme-deco {
        position: absolute;
        display: block;
        font-size: 30px;
        line-height: 1;
        user-select: none;
        opacity: .55;
        animation: snapin-float 9s ease-in-out infinite alternate;
      }

      #snapin-theme-decoration .deco-1 { top: 8%; left: 8%; }
      #snapin-theme-decoration .deco-2 { top: 17%; right: 12%; }
      #snapin-theme-decoration .deco-3 { top: 36%; left: 18%; }
      #snapin-theme-decoration .deco-4 { top: 48%; right: 8%; }
      #snapin-theme-decoration .deco-5 { top: 68%; left: 7%; }
      #snapin-theme-decoration .deco-6 { top: 78%; right: 19%; }
      #snapin-theme-decoration .deco-7 { top: 25%; left: 48%; }
      #snapin-theme-decoration .deco-8 { top: 58%; left: 43%; }
      #snapin-theme-decoration .deco-9 { top: 88%; left: 38%; }
      #snapin-theme-decoration .deco-10 { top: 10%; left: 76%; }
      #snapin-theme-decoration .deco-11 { top: 42%; left: 78%; }
      #snapin-theme-decoration .deco-12 { top: 84%; left: 72%; }

      @keyframes snapin-float {
        from { transform: translateY(-5px) rotate(-7deg); }
        to { transform: translateY(8px) rotate(7deg); }
      }

      .messenger-app {
        position: relative;
        isolation: isolate;
      }

      .conversation-view,
      .welcome-panel,
      .message-area,
      .conversation-header,
      .composer {
        position: relative;
      }

      .conversation-view,
      .welcome-panel {
        z-index: 1;
      }

      #snapin-theme-decoration {
        z-index: 0;
      }

      #snapin-back-button {
        display: none;
        flex-shrink: 0;
        margin-right: 8px;
      }

      @media (max-width: 760px) {
        #snapin-back-button {
          display: inline-grid;
          place-items: center;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        #snapin-theme-decoration .theme-deco {
          animation: none;
        }
      }
    `;

    document.head.appendChild(style);
  }

  createDecorationLayer();
  applyTheme(savedTheme);

  document.querySelectorAll(
    '[data-chat^="demo"], .demo-chat, .demo-message'
  ).forEach(element => element.remove());

  if (conversation) {
    const header = conversation.querySelector(".conversation-header");

    if (header && !$("snapin-back-button")) {
      const backButton = document.createElement("button");

      backButton.id = "snapin-back-button";
      backButton.type = "button";
      backButton.className = "icon-btn";
      backButton.textContent = "‹";
      backButton.setAttribute("aria-label", "Back to chats");

      header.prepend(backButton);

      backButton.addEventListener("click", () => {
        messenger.classList.remove("chat-open");
        conversation.classList.remove("active");

        if (welcome) welcome.style.display = "";

        document.querySelectorAll(".chat-item").forEach(item => {
          item.classList.remove("selected");
        });
      });
    }
  }

  const sidebar = document.querySelector(".chat-sidebar");

  sidebar?.addEventListener("click", event => {
    const chat = event.target.closest(".chat-item");

    if (!chat || !sidebar.contains(chat)) return;

    sidebar.querySelectorAll(".chat-item").forEach(item => {
      item.classList.remove("selected");
    });

    chat.classList.add("selected");

    messenger.classList.add("chat-open");
    conversation?.classList.add("active");

    if (welcome) welcome.style.display = "none";
  });

  if (window.matchMedia("(min-width: 761px)").matches) {
    conversation?.classList.remove("active");
  }

})();

/* 28. INITIALIZE RINGTONES */

SnapINRingtones.initialize();

/* 29. CLEANUP */

window.addEventListener("beforeunload", () => {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }

  SnapINRingtones.stop();
});

/* 30. START APPLICATION */

checkLoginSession();
