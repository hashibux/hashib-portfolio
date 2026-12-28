const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let audioContext;
let audioUnlocked = false;
let audioUnlockPromise = null;
let audioPrimed = false;
let audioOutput;
let lastHoverSoundAt = 0;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function initProjectImageLoading() {
  const images = Array.from(document.querySelectorAll(".project-shot img"));

  images.forEach((image) => {
    const shot = image.closest(".project-shot");

    if (!shot) {
      return;
    }

    const markLoaded = () => {
      shot.classList.remove("is-loading");
      shot.classList.add("is-loaded");
    };

    if (image.complete) {
      markLoaded();
      return;
    }

    shot.classList.add("is-loading");

    const finishLoading = () => {
      if (image.decode) {
        image.decode().then(markLoaded).catch(markLoaded);
        return;
      }

      markLoaded();
    };

    image.addEventListener("load", finishLoading, { once: true });
    image.addEventListener("error", markLoaded, { once: true });
  });
}

initProjectImageLoading();

function initProjectTitleReveal() {
  const headers = Array.from(document.querySelectorAll(".project-header"));

  if (!headers.length || prefersReducedMotion) {
    return;
  }

  headers.forEach((header) => {
    header.classList.add("project-header--animated");
  });

  let ticking = false;

  function updateHeaders() {
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const revealStart = viewportHeight * 0.92;
    const revealEnd = viewportHeight * 0.52;

    headers.forEach((header) => {
      const rect = header.getBoundingClientRect();
      const progress = clamp((revealStart - rect.top) / (revealStart - revealEnd), 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const blur = (1 - eased) * 10;
      const y = (1 - eased) * 14;

      header.style.setProperty("--title-opacity", String(0.2 + eased * 0.8));
      header.style.setProperty("--title-blur", `${blur.toFixed(2)}px`);
      header.style.setProperty("--title-y", `${y.toFixed(2)}px`);
    });

    ticking = false;
  }

  function requestUpdate() {
    if (ticking) {
      return;
    }

    ticking = true;
    window.requestAnimationFrame(updateHeaders);
  }

  updateHeaders();
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
}

initProjectTitleReveal();

function initCollaborationTextShine() {
  const shineElements = Array.from(document.querySelectorAll(".project-collaboration-shine"));

  if (!shineElements.length || prefersReducedMotion) {
    return;
  }

  const vertexShaderSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;

    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;
  const fragmentShaderSource = `
    precision mediump float;

    varying vec2 v_uv;
    uniform float u_time;

    void main() {
      float phase = mod(u_time, 9.0) / 9.0;
      float center = mix(-0.45, 1.65, phase);
      float diagonal = v_uv.x + (v_uv.y - 0.5) * 0.32;
      float core = 1.0 - smoothstep(0.0, 0.12, abs(diagonal - center));
      float glow = 1.0 - smoothstep(0.0, 0.3, abs(diagonal - center));
      float alpha = core * 0.42 + glow * 0.18;

      gl_FragColor = vec4(vec3(alpha), alpha);
    }
  `;
  const instances = [];
  let animationFrame = 0;

  function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  function createInstance(element) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: "low-power",
      premultipliedAlpha: true
    });

    if (!gl) {
      return null;
    }

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);

    if (!vertexShader || !fragmentShader) {
      return null;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const positionLocation = gl.getAttribLocation(program, "a_position");
    const timeLocation = gl.getUniformLocation(program, "u_time");
    const instance = { element, canvas, gl, program, buffer, positionLocation, timeLocation, active: false };

    element.appendChild(canvas);
    return instance;
  }

  function resize(instance) {
    const rect = instance.element.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * pixelRatio));
    const height = Math.max(1, Math.round(rect.height * pixelRatio));

    if (instance.canvas.width !== width || instance.canvas.height !== height) {
      instance.canvas.width = width;
      instance.canvas.height = height;
      instance.gl.viewport(0, 0, width, height);
    }
  }

  function draw(time) {
    animationFrame = 0;
    let hasActiveInstance = false;

    instances.forEach((instance) => {
      if (!instance.active) {
        return;
      }

      hasActiveInstance = true;
      resize(instance);

      const { gl } = instance;
      gl.useProgram(instance.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, instance.buffer);
      gl.enableVertexAttribArray(instance.positionLocation);
      gl.vertexAttribPointer(instance.positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(instance.timeLocation, time * 0.001);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    });

    if (hasActiveInstance) {
      animationFrame = window.requestAnimationFrame(draw);
    }
  }

  function requestDraw() {
    if (!animationFrame && instances.some((instance) => instance.active)) {
      animationFrame = window.requestAnimationFrame(draw);
    }
  }

  shineElements.forEach((element) => {
    const instance = createInstance(element);

    if (instance) {
      instances.push(instance);
    }
  });

  if (!instances.length) {
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const instance = instances.find((item) => item.element === entry.target);

      if (instance) {
        instance.active = entry.isIntersecting;
      }
    });

    requestDraw();
  });

  instances.forEach((instance) => observer.observe(instance.element));
  window.addEventListener("resize", requestDraw);
}

initCollaborationTextShine();

function initProjectMediaReveal() {
  const shots = Array.from(document.querySelectorAll(".project-shot"));

  if (!shots.length || prefersReducedMotion) {
    return;
  }

  shots.forEach((shot) => {
    shot.classList.add("project-shot--animated");
  });

  let ticking = false;

  function updateShots() {
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const revealStart = viewportHeight * 0.98;
    const revealEnd = viewportHeight * 0.42;

    shots.forEach((shot) => {
      const rect = shot.getBoundingClientRect();
      const progress = clamp((revealStart - rect.top) / (revealStart - revealEnd), 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const blur = (1 - eased) * 8;
      const y = (1 - eased) * 18;
      const scale = 1.012 - eased * 0.012;

      shot.style.setProperty("--media-opacity", String(0.34 + eased * 0.66));
      shot.style.setProperty("--media-blur", `${blur.toFixed(2)}px`);
      shot.style.setProperty("--media-y", `${y.toFixed(2)}px`);
      shot.style.setProperty("--media-scale", scale.toFixed(4));
    });

    ticking = false;
  }

  function requestUpdate() {
    if (ticking) {
      return;
    }

    ticking = true;
    window.requestAnimationFrame(updateShots);
  }

  updateShots();
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
}

initProjectMediaReveal();

function initProjectLikes() {
  const likedStorageKey = "projectImageLikes:v1";
  const localCountStorageKey = "projectImageLikeCounts:v1";
  const saving = new Set();
  const feedItems = Array.from(document.querySelectorAll(".shot[data-like-id]")).map((shot) => ({
    imageSrc: shot.querySelector(".shot-media")?.getAttribute("src") || "",
    itemId: shot.dataset.likeId,
    projectTitle: shot.dataset.likeTitle || "",
    shot
  }));
  const items = Array.from(document.querySelectorAll(".project-section[id] .project-shot"))
    .map((shot) => {
      const section = shot.closest(".project-section[id]");
      const image = shot.querySelector("img");
      const projectId = section?.id || "";
      const projectTitle = section?.querySelector("h2 span")?.textContent?.trim() || projectId;
      const imageSrc = image?.getAttribute("src") || "";
      const itemId = `${projectId}:${imageSrc}`;

      return { imageSrc, itemId, projectTitle, shot };
    })
    .filter((item) => item.imageSrc && item.itemId)
    .concat(feedItems);

  if (!items.length) {
    return;
  }

  const likeState = {
    counts: Object.fromEntries(items.map(({ itemId }) => [itemId, 0])),
    liked: readStoredJson(likedStorageKey, []),
    localCounts: readStoredJson(localCountStorageKey, {}),
    apiAvailable: true
  };

  const buttonsByItem = new Map(items.map(({ itemId }) => [itemId, []]));

  function readStoredJson(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStoredJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Likes still work for the current page view when storage is unavailable.
    }
  }

  function getDisplayCount(itemId) {
    const minimumCount = isLiked(itemId) ? 1 : 0;

    if (likeState.apiAvailable) {
      return Math.max(likeState.counts[itemId] || 0, minimumCount);
    }

    return Math.max(likeState.localCounts[itemId] || 0, minimumCount);
  }

  function isLiked(itemId) {
    return likeState.liked.includes(itemId);
  }

  function updateItemButtons(itemId) {
    const count = getDisplayCount(itemId);
    const liked = isLiked(itemId);

    (buttonsByItem.get(itemId) || []).forEach((button) => {
      const countElement = button.querySelector(".project-like-count");
      button.classList.toggle("is-liked", liked);
      button.setAttribute("aria-pressed", liked ? "true" : "false");
      button.setAttribute("aria-label", liked ? "Unlike this image" : "Like this image");
      button.disabled = button.classList.contains("is-saving");

      if (countElement) {
        countElement.textContent = String(count);
      }
    });
  }

  function updateAllButtons() {
    items.forEach(({ itemId }) => updateItemButtons(itemId));
  }

  function animateItemButtons(itemId) {
    (buttonsByItem.get(itemId) || []).forEach((button) => {
      button.classList.remove("is-popping");
      window.requestAnimationFrame(() => {
        button.classList.add("is-popping");
      });
    });
  }

  function setItemSaving(itemId, isSaving) {
    (buttonsByItem.get(itemId) || []).forEach((button) => {
      button.classList.toggle("is-saving", isSaving);
      button.disabled = isSaving;
    });
  }

  async function loadCounts() {
    try {
      const searchParams = new URLSearchParams();
      items.forEach(({ itemId }) => searchParams.append("itemId", itemId));

      const response = await fetch(`/api/project-likes?${searchParams.toString()}`);

      if (!response.ok) {
        throw new Error("Likes API unavailable.");
      }

      const payload = await response.json();
      likeState.apiAvailable = true;
      likeState.counts = {
        ...likeState.counts,
        ...(payload.counts || {})
      };
    } catch (error) {
      likeState.apiAvailable = false;
    }

    updateAllButtons();
  }

  async function toggleLike(itemId) {
    if (saving.has(itemId)) return;
    saving.add(itemId);
    const shouldUnlike = isLiked(itemId);
    const action = shouldUnlike ? "unlike" : "like";
    setItemSaving(itemId, true);

    try {
      const response = await fetch("/api/project-likes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ itemId, action })
      });

      if (!response.ok) {
        throw new Error("Likes API unavailable.");
      }

      const payload = await response.json();
      likeState.apiAvailable = true;
      if (!Number.isSafeInteger(payload.count)) throw new Error("Invalid like count");
      likeState.counts[itemId] = payload.count;
    } catch {
      return;
    } finally {
      saving.delete(itemId);
      setItemSaving(itemId, false);
    }

    likeState.liked = shouldUnlike
      ? likeState.liked.filter((likedItemId) => likedItemId !== itemId)
      : Array.from(new Set([...likeState.liked, itemId]));
    writeStoredJson(likedStorageKey, likeState.liked);
    updateItemButtons(itemId);
    animateItemButtons(itemId);
    playSound(shouldUnlike ? "press" : "dismiss");
  }

  items.forEach(({ itemId, projectTitle, shot }) => {
    const button = document.createElement("button");
    button.className = "project-like-button";
    button.type = "button";
    button.setAttribute("aria-label", `Like ${projectTitle} image`);
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = '<span class="project-like-heart" aria-hidden="true"></span><span class="project-like-count">0</span>';

    button.addEventListener("pointerenter", () => playHoverSound("hover"));
    button.addEventListener("focus", () => playHoverSound("hover"));
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleLike(itemId);
    });
    button.addEventListener("animationend", (event) => {
      if (event.animationName === "project-like-count-pop") {
        button.classList.remove("is-popping");
      }
    });

    shot.append(button);
    buttonsByItem.get(itemId).push(button);
  });

  updateAllButtons();
  loadCounts();
}

initProjectLikes();

const soundPalette = {
  hover: {
    gain: 0.1,
    duration: 0.045,
    layers: [
      { type: "sine", start: 1040, end: 860, gain: 0.55 },
      { type: "triangle", start: 520, end: 480, gain: 0.18 }
    ]
  },
  textHover: {
    gain: 0.05,
    duration: 0.055,
    layers: [
      { type: "triangle", start: 760, end: 680, gain: 0.42 },
      { type: "sine", start: 1180, end: 980, gain: 0.18 }
    ]
  },
  press: {
    gain: 0.1,
    duration: 0.07,
    layers: [
      { type: "sine", start: 620, end: 300, gain: 0.52 },
      { type: "triangle", start: 220, end: 180, gain: 0.18 }
    ]
  },
  notify: {
    gain: 0.075,
    duration: 0.16,
    layers: [
      { type: "sine", start: 660, end: 920, gain: 0.36 },
      { type: "triangle", start: 1320, end: 1580, gain: 0.14 }
    ]
  },
  dismiss: {
    gain: 0.06,
    duration: 0.09,
    layers: [
      { type: "sine", start: 460, end: 280, gain: 0.34 },
      { type: "triangle", start: 760, end: 520, gain: 0.12 }
    ]
  }
};

function getAudioContext() {
  if (prefersReducedMotion) {
    return null;
  }

  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return null;
    }
    audioContext = new AudioContextClass();
  }

  return audioContext;
}

function primeAudio() {
  const context = getAudioContext();
  if (!context || audioPrimed) {
    return;
  }

  audioOutput = context.createGain();
  audioOutput.gain.value = 1;
  audioOutput.connect(context.destination);

  const oscillator = context.createOscillator();
  const silentGain = context.createGain();

  silentGain.gain.value = 0.0001;
  oscillator.frequency.value = 20;
  oscillator.connect(silentGain);
  silentGain.connect(audioOutput);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.001);

  audioPrimed = true;
}

async function unlockAudio() {
  const context = getAudioContext();
  if (!context) {
    return false;
  }

  if (audioUnlockPromise) {
    return audioUnlockPromise;
  }

  audioUnlockPromise = (async () => {
    try {
      primeAudio();

      if (context.state === "suspended") {
        await context.resume();
      }

      audioUnlocked = context.state === "running";
      return audioUnlocked;
    } catch (error) {
      audioUnlocked = false;
      return false;
    } finally {
      audioUnlockPromise = null;
    }
  })();

  return audioUnlockPromise;
}

async function playSound(name) {
  const context = getAudioContext();
  const sound = soundPalette[name];

  if (!context || !sound) {
    return;
  }

  if (!audioUnlocked || context.state !== "running") {
    const unlocked = await unlockAudio();
    if (!unlocked || context.state !== "running") {
      return;
    }
  }

  if (context.state === "closed") {
    return;
  }

  const now = context.currentTime;
  const output = context.createGain();
  output.gain.setValueAtTime(0.0001, now);
  output.gain.exponentialRampToValueAtTime(sound.gain, now + 0.006);
  output.gain.exponentialRampToValueAtTime(0.0001, now + sound.duration);
  output.connect(audioOutput || context.destination);

  sound.layers.forEach((layer) => {
    const oscillator = context.createOscillator();
    const layerGain = context.createGain();

    oscillator.type = layer.type;
    oscillator.frequency.setValueAtTime(layer.start, now);
    oscillator.frequency.exponentialRampToValueAtTime(layer.end, now + sound.duration);

    layerGain.gain.setValueAtTime(layer.gain, now);
    oscillator.connect(layerGain);
    layerGain.connect(output);
    oscillator.start(now);
    oscillator.stop(now + sound.duration + 0.01);
  });
}

function playHoverSound(name) {
  const now = performance.now();
  if (now - lastHoverSoundAt < 90) {
    return;
  }

  lastHoverSoundAt = now;
  playSound(name);
}

["pointermove", "pointerenter", "mouseover"].forEach((eventName) => {
  document.addEventListener(eventName, () => {
    primeAudio();
  }, { once: true, passive: true });
});

["pointerdown", "touchstart", "keydown"].forEach((eventName) => {
  document.addEventListener(eventName, () => {
    primeAudio();
    unlockAudio();
  }, { capture: true, passive: true });
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && audioContext?.state === "suspended") {
    unlockAudio();
  }
});

function initProjectToc() {
  const toc = document.querySelector(".project-toc");
  const links = Array.from(document.querySelectorAll(".project-toc a"));

  if (!toc || !links.length) {
    return;
  }

  const sections = links
    .map((link) => {
      const id = link.hash.slice(1);
      const section = document.getElementById(id);
      return section ? { id, link, section } : null;
    })
    .filter(Boolean);

  if (!sections.length) {
    return;
  }

  let activeId = "";
  let hoveredLink = null;
  let hoverClearTimeout;
  const previewStates = new Map();

  function preloadPreviewImage(image) {
    if (image.ready) {
      return image.ready;
    }

    const preload = new Image();

    image.ready = new Promise((resolve) => {
      preload.addEventListener("load", resolve, { once: true });
      preload.addEventListener("error", resolve, { once: true });
    });

    preload.src = image.src;
    image.preload = preload;

    return image.ready;
  }

  function setPreviewIndex(link, index, animate = true) {
    const state = previewStates.get(link);

    if (!state || !state.images.length) {
      return;
    }

    const nextIndex = ((index % state.images.length) + state.images.length) % state.images.length;
    const nextImage = state.images[nextIndex];

    state.index = nextIndex;
    state.switchToken += 1;
    const switchToken = state.switchToken;

    state.dots.forEach((dot, dotIndex) => {
      dot.classList.toggle("is-active", dotIndex === nextIndex);
    });

    const updateImage = () => {
      if (state.switchToken !== switchToken) {
        return;
      }

      if (!animate) {
        state.image.src = nextImage.src;
        state.image.alt = "";
        state.image.classList.add("is-visible");
        state.standbyImage.classList.remove("is-visible");
        state.standbyImage.removeAttribute("src");
        return;
      }

      const incomingImage = state.standbyImage;
      const outgoingImage = state.image;

      incomingImage.src = nextImage.src;
      incomingImage.alt = "";
      incomingImage.classList.remove("is-visible");

      window.requestAnimationFrame(() => {
        if (state.switchToken !== switchToken) {
          return;
        }

        incomingImage.classList.add("is-visible");
        outgoingImage.classList.remove("is-visible");
      });

      window.setTimeout(() => {
        if (state.switchToken !== switchToken) {
          return;
        }

        state.image = incomingImage;
        state.standbyImage = outgoingImage;
        state.standbyImage.removeAttribute("src");
      }, 340);
    };

    if (animate) {
      preloadPreviewImage(nextImage).then(() => {
        updateImage();
      });
    } else {
      updateImage();
    }
  }

  function stopPreview(link) {
    const state = previewStates.get(link);

    if (!state?.timer) {
      return;
    }

    window.clearInterval(state.timer);
    state.timer = null;
  }

  function startPreview(link) {
    const state = previewStates.get(link);

    if (!state || state.images.length < 2 || prefersReducedMotion) {
      return;
    }

    stopPreview(link);
    state.timer = window.setInterval(() => {
      setPreviewIndex(link, state.index + 1);
    }, 1500);
  }

  /* ── THE STAGE ────────────────────────────────────────────
     The open panel has a second column, right of the rows, where the
     hovered project's shots play as a carousel that crossfades from
     one to the next; with no row hovered it shows the project being
     read. On Welcome, or over its row, there is no project, so the
     column folds shut and the panel is the rows alone. Each row keeps its own slide in the stage and only one
     shows. Shots load when first shown, not with the page. */
  const stage = document.createElement("div");
  stage.className = "project-toc-stage";
  stage.setAttribute("aria-hidden", "true");
  /* the list and the stage share one panel: one dropdown, the rows
     on the left and the shots on the right */
  const panel = document.createElement("div");
  panel.className = "project-toc-panel";
  const list = toc.querySelector(".lsb-list");
  list.before(panel);
  panel.append(list, stage);

  function buildPreview(link, section) {
    const copy = link.querySelector(".project-toc-copy");

    /* feed rows gather every card of their project, wherever it sits */
    const project = section.dataset.tocProject;
    const scope = project
      ? Array.from(document.querySelectorAll(".shot[data-project]")).filter((card) => card.dataset.project === project)
      : [section];
    const images = scope
      .flatMap((root) => Array.from(root.querySelectorAll(".project-shot img, .shot img")))
      .map((image) => {
        const shot = image.closest(".project-shot, .shot");
        const rect = shot?.getBoundingClientRect();
        const width = rect?.width || image.naturalWidth || 4;
        const height = rect?.height || image.naturalHeight || 3;

        return {
          ratio: `${width} / ${height}`,
          src: image.currentSrc || image.getAttribute("src")
        };
      })
      .filter((image) => image.src)
      .slice(0, 10);

    if (!images.length) {
      return;
    }

    const slide = document.createElement("div");
    slide.className = "project-toc-slide";

    const preview = document.createElement("span");
    preview.className = "project-toc-preview";
    preview.style.setProperty("--toc-preview-ratio", images[0].ratio);

    const previewImage = document.createElement("img");
    previewImage.className = "project-toc-preview-image is-visible";
    previewImage.decoding = "async";
    previewImage.alt = "";

    const standbyImage = document.createElement("img");
    standbyImage.className = "project-toc-preview-image";
    standbyImage.decoding = "async";
    standbyImage.alt = "";

    const dots = document.createElement("span");
    dots.className = "project-toc-preview-dots";

    const dotElements = images.map(() => {
      const dot = document.createElement("span");
      dot.className = "project-toc-preview-dot";
      dots.appendChild(dot);
      return dot;
    });

    preview.append(previewImage, standbyImage, dots);
    slide.appendChild(preview);
    if (copy) {
      slide.appendChild(copy);
    }
    stage.appendChild(slide);

    previewStates.set(link, {
      dots: dotElements,
      image: previewImage,
      images,
      index: 0,
      preview,
      slide,
      standbyImage,
      switchToken: 0,
      timer: null
    });
  }

  /* the slide the stage shows: the hovered project, else the one being
     read, else the first; none while the panel is closed */
  let shownLink = null;

  /* Welcome has no shots, so on it the stage stays shut */
  function idleLink() {
    const active = sections.find((item) => item.id === activeId)?.link;
    return active && previewStates.has(active) ? active : null;
  }

  function showSlide(link) {
    if (shownLink === link) {
      return;
    }

    if (shownLink) {
      stopPreview(shownLink);
      previewStates.get(shownLink).slide.classList.remove("is-shown");
    }

    shownLink = link;
    const state = link && previewStates.get(link);
    panel.classList.toggle("has-stage", Boolean(state));

    if (state) {
      state.images.forEach(preloadPreviewImage);
      setPreviewIndex(link, 0, false);
      state.slide.classList.add("is-shown");
      startPreview(link);
    }
  }

  function setHoveredLink(link) {
    if (hoverClearTimeout) {
      window.clearTimeout(hoverClearTimeout);
      hoverClearTimeout = null;
    }

    if (hoveredLink === link) {
      return;
    }

    hoveredLink?.classList.remove("is-hovered");
    hoveredLink = link;
    hoveredLink?.classList.add("is-hovered");

    if (toc.classList.contains("is-open")) {
      /* a row without shots (Welcome) shuts the stage; off the rows it
         falls back to the section being read */
      showSlide(link ? (previewStates.has(link) ? link : null) : idleLink());
    }
  }

  /* ══ Line sidebar ═════════════════════════════════════════
     A table of contents drawn as a ruler: every section is a short
     line with its number and name beside it, and between them the
     finer ticks of a scale. Run the pointer down it and the lines
     nearest reach out, their words lean right and come up to full
     ink, falling off across the neighbours like a magnifier; press
     one and it stays out as the current section.

     ── ONE NUMBER PER LINE ─────────────────────────────────
     Each row and each tick carries a single "pull", 0 to 1: how near
     the pointer is, through a bell curve whose width is Reach. The
     line's length, the word's lean and its ink are all read off it,
     so the three cannot disagree. The current section holds a pull
     of 1 of its own; the pointer's adds on top of nothing more.

     ── EASED TOWARD, NOT SET ───────────────────────────────
     The pulls follow their targets on a short exponential ease each
     frame, so the bulge glides with the pointer instead of jumping
     row to row, and sinks back when it leaves. Written to the rows
     directly; the loop runs only while something is still moving.

     ── ON THIS PAGE ────────────────────────────────────────
     Ported from the React block to plain DOM. The current section
     is the one the scroll position says you are reading (setActive
     below), and keyboard focus points the bulge at the focused row
     the way the pointer would. */
  const RULER_ROW = 24; // px from one section to the next (the block's 34, closed up for this page; matches .project-toc .lsb-slot)
  const RULER_BASE = 10; // a line at rest, px (the block's 22, cut down: at rest the ruler should barely be there)
  const rulerReach = 50; // how far the pull spreads, in rows (0-100)
  const rulerLength = 8; // how far a line reaches out, px (0-100); ~14px of reach, so a pulled line (the current one, in the panel) is ~24px
  const rulerList = toc.querySelector(".lsb-list");
  const rulerRows = sections.map(({ link }) => link);
  /* this page draws no ticks between rows; the tick code below is
     kept so the block stays whole, and simply finds none */
  const rulerTicks = Array.from(toc.querySelectorAll(".lsb-tick"));
  const ruler = {
    y: null, // the pointer, in rows from the top
    pull: new Float32Array(rulerRows.length),
    tick: new Float32Array(rulerTicks.length),
    current: -1,
    raf: 0
  };

  toc.style.height = `${rulerRows.length * RULER_ROW + 24}px`;

  /* the bell: 1 under the pointer, falling to nothing by `width` rows */
  function rulerBell(d) {
    const width = 0.6 + (rulerReach / 100) * 2.4;
    return Math.exp(-((d / width) ** 2));
  }

  function drawRuler() {
    const reachOut = 10 + (rulerLength / 100) * 52;

    ruler.pull.forEach((p, i) => {
      const el = rulerRows[i];
      el.style.setProperty("--p", p.toFixed(3));
      el.style.setProperty("--len", `${(RULER_BASE + p * reachOut).toFixed(1)}px`);
    });
    ruler.tick.forEach((p, i) => {
      rulerTicks[i].style.width = `${(6 + p * reachOut * 0.55).toFixed(1)}px`;
    });
  }

  function runRuler() {
    if (ruler.raf) {
      return;
    }

    let prev = performance.now();
    const run = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const k = 1 - Math.exp(-dt * 14);
      let moving = false;

      for (let i = 0; i < ruler.pull.length; i++) {
        const hand = ruler.y === null ? 0 : rulerBell(i + 0.5 - ruler.y);
        /* on this page the current section only stands out while the
           ruler is in use (pointer, focus, or the phone panel open);
           at rest it is a bare line like the rest, darker (see CSS) */
        const goal = Math.max(hand, i === ruler.current && rulerEngaged() ? 1 : 0);
        ruler.pull[i] += (goal - ruler.pull[i]) * k;
        if (Math.abs(goal - ruler.pull[i]) > 0.002) moving = true;
      }
      for (let i = 0; i < ruler.tick.length; i++) {
        /* a tick sits on the boundary between two rows */
        const goal = ruler.y === null ? 0 : rulerBell(i + 1 - ruler.y) * 0.8;
        ruler.tick[i] += (goal - ruler.tick[i]) * k;
        if (Math.abs(goal - ruler.tick[i]) > 0.002) moving = true;
      }
      drawRuler();
      ruler.raf = moving || ruler.y !== null ? window.requestAnimationFrame(run) : 0;
    };
    ruler.raf = window.requestAnimationFrame(run);
  }

  function rulerEngaged() {
    return ruler.y !== null || toc.classList.contains("is-open");
  }

  /* in rows, from the list's own top, whatever scale it is drawn at */
  function rulerRowsAt(clientY) {
    const r = rulerList.getBoundingClientRect();
    return ((clientY - r.top) / r.height) * rulerRows.length;
  }

  function pointRulerAt(link) {
    ruler.y = rulerRows.indexOf(link) + 0.5;
    runRuler();
  }

  function releaseRuler() {
    ruler.y = null;
    runRuler();
  }

  function shouldMoveRuler(event) {
    return !(event.target instanceof Element && event.target.closest(".project-toc-tooltip"));
  }

  function clearHoveredLink(link, delay = 90) {
    if (hoverClearTimeout) {
      window.clearTimeout(hoverClearTimeout);
    }

    hoverClearTimeout = window.setTimeout(() => {
      if (hoveredLink === link) {
        stopPreview(link);
        setHoveredLink(null);
      }
    }, delay);
  }

  /* ── THE PILL ─────────────────────────────────────────────
     On every screen the ruler folds into a pill fixed at the bottom
     centre that names the current section, drawn as one row of the
     ruler. Pressing it opens the whole ruler above it; choosing a row,
     pressing outside or Escape closes it. */
  const tocToggle = toc.querySelector(".project-toc-toggle");
  /* the right-click Shots submenu borrows the TOC as a cursor menu
     (is-cursor); otherwise it is the pill stuck to the bottom */
  let cursorTimer = 0;
  function dropCursorMode() {
    window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(() => {
      if (toc.classList.contains("is-open")) return;
      toc.classList.remove("is-cursor");
      toc.style.left = "";
      toc.style.top = "";
    }, 240);
  }
  /* the bottom fade lifts once the list is scrolled to its end */
  const tocList = toc.querySelector(".lsb-list");
  const syncListEnd = () =>
    tocList.classList.toggle("is-end", tocList.scrollTop + tocList.clientHeight >= tocList.scrollHeight - 2);
  tocList.addEventListener("scroll", syncListEnd, { passive: true });
  new ResizeObserver(syncListEnd).observe(tocList);
  const tocToggleNum = toc.querySelector(".project-toc-toggle-num");
  const tocToggleName = toc.querySelector(".project-toc-toggle-name");

  function setTocOpen(open) {
    if (!tocToggle || toc.classList.contains("is-open") === open) {
      return;
    }

    toc.classList.toggle("is-open", open);
    tocToggle.setAttribute("aria-expanded", String(open));

    if (open) {
      runRuler();
      /* the first shot of each project, so the stage is never blank */
      previewStates.forEach((state) => preloadPreviewImage(state.images[0]));
      showSlide(idleLink());
    } else {
      const shots = document.querySelector('.site-menu [data-menu="shots"]');
      shots?.classList.remove("is-active");
      shots?.setAttribute("aria-expanded", "false");
      releaseRuler();
      setHoveredLink(null);
      showSlide(null);
      dropCursorMode();
    }
  }

  if (tocToggle) {
    tocToggle.addEventListener("click", () => {
      playSound("press");
      setTocOpen(!toc.classList.contains("is-open"));
    });

    document.addEventListener("pointerdown", (event) => {
      if (toc.classList.contains("is-open") && !(event.target instanceof Node && (toc.contains(event.target) || event.target.closest?.(".site-menu")))) {
        setTocOpen(false);
      }
    });

    /* right-click on empty space opens the TOC instead of the browser menu;
       links, media, form fields, text and selections keep the native menu */
    function isEmptySpace(target) {
      if (!(target instanceof Element) || toc.contains(target)) {
        return false;
      }
      if (target.closest("a, button, input, textarea, select, label, img, video, audio, canvas, svg, iframe, [contenteditable], [role='button']")) {
        return false;
      }
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) {
        return false;
      }
      return !Array.from(target.childNodes).some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()
      );
    }

    /* opens the TOC as a submenu beside the menu's Shots row: to the
       right when it fits, otherwise to the left; the page never moves */
    function openTocBeside(anchor) {
      const scroll = [scrollX, scrollY];
      const row = anchor.getBoundingClientRect();
      const owner = menu.getBoundingClientRect();
      const gap = 6;
      const pad = 12;
      window.clearTimeout(cursorTimer);
      toc.classList.add("is-cursor");
      toc.style.visibility = "hidden";
      toc.style.left = "0px";
      toc.style.top = "0px";
      setTocOpen(true);
      requestAnimationFrame(() => {
        const box = toc.querySelector(".project-toc-panel").getBoundingClientRect();
        const stage = toc.querySelector(".project-toc-panel.has-stage .project-toc-stage");
        const right = stage ? Math.max(box.right, stage.getBoundingClientRect().right) : box.right;
        const width = right - box.left;
        let x = owner.right + gap;
        if (x + width > innerWidth - pad) {
          x = Math.max(pad, owner.left - gap - width);
        }
        const y = Math.max(pad, Math.min(row.top - 4, innerHeight - pad - box.height));
        toc.style.left = `${x}px`;
        toc.style.top = `${y}px`;
        toc.style.visibility = "";
        if (scrollX !== scroll[0] || scrollY !== scroll[1]) {
          scrollTo(scroll[0], scroll[1]);
        }
      });
    }

    /* the right-click menu: site sections, with Shots opening the TOC
       where the menu stood. Items without a page yet show "Soon". */
    const menu = document.createElement("nav");
    menu.className = "site-menu";
    menu.setAttribute("aria-label", "Site menu");
    menu.hidden = true;
    menu.innerHTML = `
      <a class="site-menu-item" href="/reads/">Reads</a>
      <a class="site-menu-item" href="/thoughts/">Thoughts</a>
      <a class="site-menu-item" href="/cases/">Cases</a>
      <a class="site-menu-item" href="/skills/">Skills</a>
      <a class="site-menu-item" href="/lab/">Lab</a>
      <a class="site-menu-item" href="/curation/">Curation</a>
      <button class="site-menu-item" type="button" data-menu="shots">Shots <span aria-hidden="true">›</span></button>`;
    document.body.append(menu);
    let menuAt = null;

    function closeMenu() {
      menu.hidden = true;
      menuAt = null;
      setTocOpen(false);
    }

    function openMenuAt(clientX, clientY) {
      menu.querySelectorAll(".site-menu-item[href]").forEach((item) =>
        item.classList.toggle("is-active", location.pathname.startsWith(item.getAttribute("href"))));
      menu.hidden = false;
      const pad = 12;
      const box = menu.getBoundingClientRect();
      const x = Math.max(pad, Math.min(clientX, innerWidth - pad - box.width));
      const y = Math.max(pad, Math.min(clientY, innerHeight - pad - box.height));
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
      menuAt = { x, y };
    }

    const shotsItem = menu.querySelector('[data-menu="shots"]');
    function showShots() {
      if (toc.classList.contains("is-open")) {
        return;
      }
      shotsItem.classList.add("is-active");
      shotsItem.setAttribute("aria-expanded", "true");
      openTocBeside(shotsItem);
    }
    shotsItem.addEventListener("click", () => {
      playSound("press");
      showShots();
    });
    shotsItem.addEventListener("pointerenter", showShots);
    /* other rows fold the submenu back, like a native menu */
    menu.querySelectorAll(".site-menu-item:not([data-menu])").forEach((item) =>
      item.addEventListener("pointerenter", () => setTocOpen(false))
    );
    menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => playSound("press")));

    document.addEventListener("pointerdown", (event) => {
      if (!menu.hidden && !(event.target instanceof Node && (menu.contains(event.target) || toc.contains(event.target)))) {
        closeMenu();
      }
    });
    window.addEventListener("blur", closeMenu);

    document.addEventListener("contextmenu", (event) => {
      if (event.shiftKey || menu.contains(event.target) || !isEmptySpace(event.target)) {
        return;
      }
      event.preventDefault();
      playSound("press");
      setTocOpen(false);
      openMenuAt(event.clientX, event.clientY);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toc.classList.contains("is-open")) {
        setTocOpen(false);
        tocToggle.focus();
      }
    });
  }

  function setActive(id) {
    if (activeId === id) {
      return;
    }

    activeId = id;

    const index = sections.findIndex((item) => item.id === id);
    if (tocToggle && index >= 0) {
      const label = sections[index].link.getAttribute("aria-label") || "";
      tocToggleNum.textContent = String(index + 1).padStart(2, "0");
      tocToggleName.textContent = label;
      tocToggle.setAttribute("aria-label", `Table of contents, current section: ${label}`);
    }

    ruler.current = sections.findIndex((item) => item.id === id);
    runRuler();

    if (toc.classList.contains("is-open") && !hoveredLink) {
      showSlide(idleLink());
    }

    sections.forEach(({ id: sectionId, link }) => {
      const isActive = sectionId === id;
      link.classList.toggle("is-active", isActive);
      link.toggleAttribute("data-on", isActive);

      if (isActive) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateActiveFromScroll() {
    const marker = window.innerHeight * 0.38;
    const current = sections.reduce((candidate, item) => {
      const rect = item.section.getBoundingClientRect();

      if (rect.top <= marker) {
        return item;
      }

      return candidate;
    }, sections[0]);

    setActive(current.id);
  }

  sections.forEach(({ id, link, section }) => {
    buildPreview(link, section);

    link.addEventListener("pointerenter", () => {
      setHoveredLink(link);
      playHoverSound("hover");
    });
    link.addEventListener("pointerleave", (event) => {
      if (event.relatedTarget instanceof Node && link.contains(event.relatedTarget)) {
        return;
      }

      clearHoveredLink(link);
    });
    link.addEventListener("focus", () => {
      pointRulerAt(link);
      setHoveredLink(link);
      playHoverSound("hover");
    });
    link.addEventListener("blur", () => {
      clearHoveredLink(link, 0);
      releaseRuler();
    });
    link.addEventListener("pointerdown", () => playSound("press"));

    link.addEventListener("click", (event) => {
      event.preventDefault();
      setActive(id);
      playSound("press");
      section.scrollIntoView({ block: "start", behavior: prefersReducedMotion ? "auto" : "smooth" });
      history.replaceState(null, "", `#${id}`);
      setTocOpen(false);
      document.querySelector(".site-menu")?.setAttribute("hidden", "");
    });
  });

  /* over a tooltip the bulge holds where it was, so reading one
     does not drag the ruler about */
  rulerList.addEventListener("pointermove", (event) => {
    if (!shouldMoveRuler(event)) {
      return;
    }

    ruler.y = rulerRowsAt(event.clientY);
    runRuler();
  });

  rulerList.addEventListener("pointerleave", releaseRuler);

  if ("IntersectionObserver" in window) {
    const visibleSections = new Map();

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        visibleSections.set(entry.target.id, entry.intersectionRatio);
      });

      const mostVisible = sections.reduce((winner, item) => {
        const ratio = visibleSections.get(item.id) || 0;
        const winnerRatio = visibleSections.get(winner.id) || 0;
        return ratio > winnerRatio ? item : winner;
      }, sections[0]);

      if ((visibleSections.get(mostVisible.id) || 0) > 0) {
        setActive(mostVisible.id);
      } else {
        updateActiveFromScroll();
      }
    }, {
      rootMargin: "-24% 0px -52% 0px",
      threshold: [0, 0.16, 0.32, 0.48, 0.64, 0.8, 1]
    });

    sections.forEach(({ section }) => observer.observe(section));
  } else {
    let ticking = false;

    function requestScrollUpdate() {
      if (ticking) {
        return;
      }

      ticking = true;
      window.requestAnimationFrame(() => {
        updateActiveFromScroll();
        ticking = false;
      });
    }

    window.addEventListener("scroll", requestScrollUpdate, { passive: true });
    window.addEventListener("resize", requestScrollUpdate);
  }

  updateActiveFromScroll();

  /* at rest nothing is out, so the first frame is simply drawn */
  drawRuler();
}

/* The feed page has no project sections, so the TOC is drawn from the
   feed itself: Welcome, then one row per project in feed order, each
   jumping to that project's first card. */
function buildFeedToc() {
  const hero = document.getElementById("welcome");
  const cards = Array.from(document.querySelectorAll("#feed .shot[data-project]"));
  if (!hero || !cards.length || document.querySelector(".project-toc")) {
    return;
  }

  const slug = (name) => `project-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  const projects = new Map();
  cards.forEach((card) => {
    const name = card.dataset.project;
    if (!projects.has(name)) {
      const shot = (window.SHOTS || []).find((item) => item.project === name);
      const anchor = card.closest(".shot-group") || card;
      anchor.id = slug(name);
      anchor.dataset.tocProject = name;
      projects.set(name, { id: anchor.id, description: shot?.description || "" });
    }
  });

  const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const rows = [["welcome", "Welcome", ""], ...Array.from(projects, ([name, p]) => [p.id, name, p.description])]
    .map(([id, name, description], index) => `
        <div class="lsb-slot">
          <a class="lsb-row" href="#${id}" aria-label="${esc(name)}"${index === 0 ? ' aria-current="true"' : ""}>
            <span class="lsb-line" aria-hidden="true"></span>
            <span class="lsb-num">${String(index + 1).padStart(2, "0")}</span>
            <span class="lsb-name">${esc(name)}</span>${index === 0 ? "" : `
            <span class="project-toc-tooltip" role="tooltip">
              <span class="project-toc-copy">
                <strong>${esc(name)}</strong>
                <span>${esc(description)}</span>
              </span>
            </span>`}
          </a>
        </div>`)
    .join("");

  document.body.insertAdjacentHTML("afterbegin", `
    <nav class="project-toc lsb" aria-label="Project table of contents">
      <button class="project-toc-toggle" type="button" aria-expanded="false" aria-controls="project-toc-list" aria-label="Table of contents, current section: Welcome">
        <span class="project-toc-toggle-line" aria-hidden="true"></span>
        <span class="project-toc-toggle-num">01</span>
        <span class="project-toc-toggle-name">Welcome</span>
      </button>
      <div class="lsb-list" id="project-toc-list">${rows}
      </div>
    </nav>`);
}

/* Feed / Reads switch in place: the header stays, the page
   keeps its scroll position, and the URL follows (/ or /reads/). */
function initSiteTabs() {
  const tabs = document.querySelector(".site-tabs");
  if (!tabs) {
    return;
  }
  /* each tab: its URL, its title, and (Feed aside) the panel it fills */
  const TABS = {
    work: { path: "/", title: "Hashib — Product Designer", panel: "projects", load: () => Promise.resolve() },
    feed: { path: "/feed/", title: "Feed · Hashib", panel: "feed", load: () => Promise.resolve() },
    reads: { path: "/reads/", title: "Reads · Hashib", panel: "reads", load: loadReads },
    takes: { path: "/thoughts/", title: "Thoughts · Hashib", panel: "takes", load: loadTakes },
    cases: { path: "/cases/", title: "Cases · Hashib", panel: "cases", load: loadCases },
    skills: { path: "/skills/", title: "Skills · Hashib", panel: "skills", load: (panel) => fetch("/skills/list.html").then((r) => (r.ok ? r.text() : Promise.reject())).then((html) => { panel.innerHTML = html; panel.querySelectorAll("video").forEach((v) => { v.muted = true; v.play().catch(() => {}); }); }) },
    lab: { path: "/lab/", title: "Lab · Hashib", panel: "lab", load: (panel) => Promise.resolve(window.renderLab(panel, window.LAB || [])) },
    curation: { path: "/curation/", title: "Curation · Hashib", panel: "curation", load: loadCuration }
  };
  const tabFor = (path) => Object.keys(TABS).find((key) => key !== "work" && path.startsWith(TABS[key].path)) || "work";
  const loaded = {};

  const pill = document.createElement("span");
  pill.className = "site-tabs-pill";
  pill.setAttribute("aria-hidden", "true");
  tabs.prepend(pill);
  function placePill(animate) {
    const current = tabs.querySelector("[aria-current]");
    if (!current) return;
    if (!animate) pill.style.transition = "none";
    pill.style.width = `${current.offsetWidth}px`;
    pill.style.height = `${current.offsetHeight}px`;
    pill.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
    if (!animate) {
      pill.offsetWidth;
      pill.style.transition = "";
    }
  }
  addEventListener("resize", () => placePill(false));
  document.fonts?.ready.then(() => placePill(false));

  function loadReads(panel) {
    return fetch("/reads/list.html")
      .then((response) => (response.ok ? response.text() : Promise.reject()))
      .then((html) => {
        panel.innerHTML = html;
        /* prerender an essay as soon as the pointer heads for it, so the
           click lands on a page that is already there */
        if (HTMLScriptElement.supports?.("speculationrules")) {
          const rules = document.createElement("script");
          rules.type = "speculationrules";
          rules.textContent = JSON.stringify({ prerender: [{ where: { href_matches: "/reads/*/" }, eagerness: "moderate" }] });
          document.head.append(rules);
        }
      });
  }

  function loadCases(panel) {
    return fetch("/cases/list.html")
      .then((response) => (response.ok ? response.text() : Promise.reject()))
      .then((html) => { panel.innerHTML = html; });
  }

  function loadCuration(panel) {
    return fetch("/curation.json")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => window.renderCuration(panel, data.folders || []));
  }

  function loadTakes(panel) {
    return fetch("/hot-takes.json")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((takes) => window.renderHotTakes(panel, takes));
  }

  function show(tab, push) {
    const keep = scrollY;
    document.querySelector(".site-menu")?.setAttribute("hidden", "");
    document.querySelector(".project-toc")?.classList.remove("is-open");
    /* hold the page at least as tall as it is now so the scroll can't jump */
    document.body.style.minHeight = `${document.documentElement.scrollHeight}px`;
    const config = TABS[tab];
    const panel = config.panel && document.getElementById(config.panel);
    if (tab === "work") delete document.body.dataset.tab;
    else document.body.dataset.tab = tab;
    if (panel && !loaded[tab]) {
      loaded[tab] = config.load(panel).catch(() => { loaded[tab] = null; });
    }
    tabs.querySelectorAll("a").forEach((link) => {
      if (tabFor(link.getAttribute("href")) === tab) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    placePill(true);
    /* the incoming content fades in; restarting the class replays it */
    if (push) {
      const incoming = tab === "feed" ? [panel, document.querySelector(".feed-filters")] : [panel];
      incoming.forEach((el) => {
        if (!el) return;
        el.classList.remove("tab-enter");
        void el.offsetWidth;
        el.classList.add("tab-enter");
      });
      history.pushState({ tab }, "", config.path);
    }
    document.title = config.title;
    scrollTo(scrollX, keep);
  }
  window.showSiteTab = (tab) => show(tab, location.pathname !== TABS[tab].path);

  const tabLinks = Object.values(TABS).map(({ path }) => `a[href="${path}"]`).join(", ");
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element && event.target.closest(tabLinks);
    if (!link || (link.getAttribute("href") === "/" && !link.closest(".site-tabs")) ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    window.showSiteTab(tabFor(link.getAttribute("href")));
  });
  addEventListener("popstate", () => show(tabFor(location.pathname), false));

  if (document.body.dataset.tab) {
    show(document.body.dataset.tab, false);
  }
  placePill(false);
}

/* Thoughts: tweets drawn as cards in the Reads style. Like and Repost
   open X's own intent window, where the visitor confirms with their
   account; the page itself never touches anyone's X account. */
window.renderHotTakes = function renderHotTakes(panel, takes) {
  const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const count = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K` : n ? String(n) : "");
  const when = (iso) => {
    const date = new Date(iso);
    const days = (Date.now() - date) / 864e5;
    if (days < 1) return `${Math.max(1, Math.round(days * 24))}h`;
    if (days < 7) return `${Math.round(days)}d`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(days > 330 ? { year: "numeric" } : {}) });
  };
  const linkify = (text) => esc(text)
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" target="_blank" rel="noreferrer">${url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 32)}${url.length > 40 ? "…" : ""}</a>`)
    .replace(/(^|\s)@(\w{1,15})/g, '$1<a href="https://x.com/$2" target="_blank" rel="noreferrer">@$2</a>')
    .replace(/(^|\s)#(\w+)/g, '$1<a href="https://x.com/hashtag/$2" target="_blank" rel="noreferrer">#$2</a>');
  const icons = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.17h1.7L7.4 4.74H5.58l11.09 14.43Z"/></svg>',
    reply: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.75 10c0-4.42 3.58-8 8-8h4.37c4.48 0 8.13 3.64 8.13 8.13 0 2.95-1.6 5.66-4.19 7.08l-8.06 4.42v-3.63h-.07c-4.49.1-8.18-3.5-8.18-8Zm8-6c-3.32 0-6 2.69-6 6 0 3.37 2.77 6.08 6.13 6l.35-.01h1.77v2.26l5.1-2.8a6.13 6.13 0 0 0-2.98-11.45H9.75Z"/></svg>',
    repost: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 3.88 8.93 8l-1.36 1.46L5.5 7.54V16c0 1.1.9 2 2 2H13v2H7.5c-2.21 0-4-1.79-4-4V7.55L1.43 9.46.07 8 4.5 3.88ZM16.5 6H11V4h5.5c2.21 0 4 1.79 4 4v8.45l2.07-1.91L23.93 16l-4.43 4.12L15.07 16l1.36-1.46 2.07 1.92V8c0-1.1-.9-2-2-2Z"/></svg>',
    like: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.7 5.5c-1.11-.04-2.41.48-3.5 2.02l-1.2 1.69-1.2-1.69c-1.1-1.54-2.4-2.06-3.51-2.02-1.13.04-2.15.6-2.84 1.43-1.43 1.71-1.48 4.67 1.36 7.39 1.4 1.34 3.37 2.98 6.19 5.01 2.82-2.03 4.79-3.67 6.19-5.01 2.84-2.72 2.79-5.68 1.36-7.39-.69-.83-1.71-1.39-2.85-1.43Zm.08-2c1.75.06 3.31.93 4.32 2.15 2.14 2.57 1.78 6.65-1.52 9.82-1.58 1.51-3.81 3.37-7.08 5.67l-.5.35-.5-.35c-3.27-2.3-5.5-4.16-7.08-5.67-3.3-3.17-3.66-7.25-1.52-9.82 1.01-1.22 2.57-2.09 4.32-2.15A5.82 5.82 0 0 1 12 5.92a5.82 5.82 0 0 1 4.78-2.42Z"/></svg>'
  };

  if (!takes.length) {
    panel.innerHTML = '<p class="takes-empty">No thoughts yet.</p>';
    return;
  }

  panel.innerHTML = `<div class="takes">${takes.map((t) => {
    const media = (t.media || []).slice(0, 4);
    const ratio = media.length === 1 && media[0].width ? `${media[0].width} / ${media[0].height}` : "16 / 9";
    return `
    <article class="take" data-id="${esc(t.id)}">
      <header class="take-head">
        <a class="take-author" href="https://x.com/${esc(t.handle)}" target="_blank" rel="noreferrer">
          <img class="take-avatar" src="${esc(t.avatar)}" alt="" width="36" height="36" loading="lazy" />
          <span class="take-who"><span class="take-name">${esc(t.name)}</span><span class="take-meta">@${esc(t.handle)} · <time datetime="${esc(t.date)}">${when(t.date)}</time></span></span>
        </a>
        <a class="take-x" href="${esc(t.url)}" target="_blank" rel="noreferrer" aria-label="View on X">${icons.x}</a>
      </header>
      <p class="take-text">${linkify(t.text)}</p>
      ${media.length ? `<div class="take-media is-${media.length}" style="--take-ratio:${ratio}">${media.map((m) =>
        `<a href="${esc(t.url)}" target="_blank" rel="noreferrer"><img src="${esc(m.src)}" alt="" loading="lazy" />${m.type === "video" || m.type === "animated_gif" ? '<span class="take-play" aria-hidden="true"></span>' : ""}</a>`).join("")}</div>` : ""}
      <footer class="take-actions">
        <a class="take-action" href="https://x.com/intent/tweet?in_reply_to=${esc(t.id)}" data-intent aria-label="Reply">${icons.reply}<span>${count(t.replies)}</span></a>
        <a class="take-action is-repost" href="https://x.com/intent/retweet?tweet_id=${esc(t.id)}" data-intent aria-label="Repost">${icons.repost}<span>Repost</span></a>
        <a class="take-action is-like" href="https://x.com/intent/like?tweet_id=${esc(t.id)}" data-intent aria-label="Like">${icons.like}<span>${count(t.likes)}</span></a>
      </footer>
    </article>`;
  }).join("")}</div>`;

  if (!panel.dataset.intents) {
    panel.dataset.intents = "1";
    panel.addEventListener("click", (event) => {
      const link = event.target instanceof Element && event.target.closest("[data-intent]");
      if (!link) return;
      event.preventDefault();
      const w = 560, h = 640;
      const popup = window.open(link.href, "x-intent", `popup,width=${w},height=${h},left=${Math.round(screenX + (outerWidth - w) / 2)},top=${Math.round(screenY + (outerHeight - h) / 2)}`);
      if (!popup) location.href = link.href;
      link.classList.add("is-done");
    });
  }
};

/* Curation: bookmarked tweets sorted into folders (curation.json, filled by
   add-curation.mjs). The tab opens on one card per folder, in the Reads row
   style; picking one shows its tweets as Thoughts cards. ?folder= keeps the
   open folder in the address, so Back returns to the cards. */
/* Folder 01 from Hugeicons (MIT, @hugeicons/core-free-icons), for a folder
   without its own icon (add-curation.mjs --icon=<name> saves one) */
const CURATION_FOLDER_ICON = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.6656 6.49446H16C18.8284 6.49446 20.2426 6.49446 21.1213 7.37314C22 8.25182 22 9.66603 22 12.4945V14.5C22 17.3284 22 18.7426 21.1213 19.6213C20.2426 20.5 18.8284 20.5 16 20.5H8C5.17157 20.5 3.75736 20.5 2.87868 19.6213C2 18.7426 2 17.3284 2 14.5V8.99183C2 6.65409 2 5.48521 2.61604 4.67881C2.7778 4.46706 2.96706 4.2778 3.17881 4.11604C3.98521 3.5 5.15409 3.5 7.49183 3.5C8.16633 3.5 8.50358 3.5 8.81392 3.60442C8.8976 3.63257 8.97932 3.66623 9.05854 3.70518C9.35239 3.84965 9.59179 4.08719 10.0706 4.56227L10.8483 5.33389C11.4254 5.9066 11.714 6.19295 12.08 6.3437C12.446 6.49446 12.8525 6.49446 13.6656 6.49446Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/></svg>`;

window.renderCuration = function renderCuration(panel, folders) {
  folders = folders.filter((folder) => folder.items?.length);
  if (!folders.length) {
    panel.innerHTML = '<p class="takes-empty">Nothing curated yet.</p>';
    return;
  }
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const urlFor = (slug) => {
    const url = new URL(location.href);
    if (slug) url.searchParams.set("folder", slug);
    else url.searchParams.delete("folder");
    return url;
  };

  function overview() {
    const list = el("div", "curation-cards");
    for (const folder of folders) {
      const row = el("a", "curation-card");
      row.href = urlFor(folder.slug).pathname + urlFor(folder.slug).search;
      row.dataset.folder = folder.slug;
      const thumb = el("div", "curation-thumb");
      thumb.innerHTML = folder.icon?.svg || CURATION_FOLDER_ICON;
      const text = el("div");
      const n = folder.items.length;
      text.append(el("h2", null, folder.name), el("p", null, folder.description || `${n} saved post${n === 1 ? "" : "s"}`));
      row.append(thumb, text);
      list.append(row);
    }
    return list;
  }

  function folderView(folder) {
    const wrap = el("div", "curation-folder-view");
    const head = el("div", "curation-head");
    const back = el("a", "curation-back", "All folders");
    back.href = urlFor(null).pathname;
    back.dataset.folder = "";
    const n = folder.items.length;
    head.append(back, el("h2", "curation-title", folder.name), el("span", "curation-count", `${n} post${n === 1 ? "" : "s"}`));
    const list = el("div");
    window.renderHotTakes(list, folder.items);
    wrap.append(head, list);
    return wrap;
  }

  function render(animate) {
    const slug = new URLSearchParams(location.search).get("folder");
    const folder = folders.find((f) => f.slug === slug);
    panel.replaceChildren(folder ? folderView(folder) : overview());
    if (animate) {
      panel.classList.remove("tab-enter");
      void panel.offsetWidth;
      panel.classList.add("tab-enter");
    }
  }

  if (!panel.dataset.curation) {
    panel.dataset.curation = "1";
    panel.addEventListener("click", (event) => {
      const link = event.target instanceof Element && event.target.closest("a[data-folder]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      history.pushState(history.state, "", urlFor(link.dataset.folder || null));
      render(true);
      const top = panel.getBoundingClientRect().top + scrollY - 24;
      if (scrollY > top) scrollTo({ top, behavior: "smooth" });
    });
    addEventListener("popstate", () => {
      if (location.pathname.startsWith("/curation/")) render(true);
    });
  }
  render(false);
};

/* Skills: resting on a card's cover floats its video beside the cursor, a
   picture-in-picture window that trails the pointer and picks up where
   the card's own video is, so the loop never jumps. */
function initSkillPip() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const pip = document.createElement("div");
  pip.className = "skill-pip";
  pip.setAttribute("aria-hidden", "true");
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  pip.append(video);
  document.body.append(pip);

  const OFFSET = 24;
  let card = null, raf = 0, x = 0, y = 0, tx = 0, ty = 0;
  const size = () => [pip.offsetWidth, pip.offsetHeight];
  /* below-right of the cursor; flips to the other side near an edge */
  function target(cx, cy) {
    const [w, h] = size();
    tx = cx + OFFSET + w > innerWidth - 12 ? cx - OFFSET - w : cx + OFFSET;
    ty = cy + OFFSET + h > innerHeight - 12 ? cy - OFFSET - h : cy + OFFSET;
  }
  function frame() {
    const k = still.matches ? 1 : 0.22;
    x += (tx - x) * k;
    y += (ty - y) * k;
    pip.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.1 ? requestAnimationFrame(frame) : 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function show(next, e) {
    const source = next.querySelector(".skill-cover video");
    if (!source) return;
    card = next;
    const src = source.currentSrc || source.src;
    if (video.getAttribute("src") !== src) {
      video.src = src;
      video.poster = source.poster;
    }
    const sync = () => { try { video.currentTime = source.currentTime; } catch {} video.play().catch(() => {}); };
    video.readyState >= 1 ? sync() : video.addEventListener("loadedmetadata", sync, { once: true });
    target(e.clientX, e.clientY);
    if (!pip.classList.contains("is-on")) { x = tx; y = ty; pip.style.transform = `translate3d(${x}px, ${y}px, 0)`; }
    pip.classList.add("is-on");
  }
  /* only the cover itself opens it, and only after the pointer rests
     there for a second, so passing over a card on the way elsewhere
     never pops a video */
  const DWELL = 1000;
  let pending = null, timer = 0, px = 0, py = 0;
  function hide() {
    clearTimeout(timer);
    pending = null;
    card = null;
    pip.classList.remove("is-on");
    video.pause();
  }

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const cover = e.target.closest?.(".skills-panel .skill-cover");
    if (cover === pending) return;
    hide();
    if (!cover) return;
    pending = cover;
    px = e.clientX;
    py = e.clientY;
    timer = setTimeout(() => {
      if (pending === cover && cover.matches(":hover")) show(cover.closest(".skill-card"), { clientX: px, clientY: py });
    }, DWELL);
  });
  document.addEventListener("pointermove", (e) => {
    px = e.clientX;
    py = e.clientY;
    if (!card) return;
    target(px, py);
    kick();
  }, { passive: true });
  document.addEventListener("pointerleave", hide);
  addEventListener("blur", hide);
  addEventListener("scroll", () => { if (pending && !pending.matches(":hover")) hide(); }, { passive: true });
  document.addEventListener("pointerdown", hide);
}

initSiteTabs();
initSkillPip();
buildFeedToc();
initProjectToc();

// Buttons and icon links: hero, feed cards, spotlight.
document.querySelectorAll(".hero-links a, .hero-cta, .hero-icon, .shot-button, .spotlight-close, .spotlight-nav").forEach((link) => {
  link.addEventListener("pointerenter", () => playHoverSound("hover"));
  link.addEventListener("focus", () => playHoverSound("hover"));
  link.addEventListener("pointerdown", () => playSound("press"));
});

// Underlined text links.
document.querySelectorAll(".text-link, a.hero-u").forEach((link) => {
  link.addEventListener("pointerenter", () => playHoverSound("textHover"));
  link.addEventListener("focus", () => playHoverSound("textHover"));
  link.addEventListener("pointerdown", () => playSound("press"));
});
