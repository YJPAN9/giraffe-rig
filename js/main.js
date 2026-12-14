// Giraffen-Viewer: Sculta-Modell + BoneDry-Animationen + interaktives Rig.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GiraffeRig, SkeletonView } from "./rig.js";

const FILES = {
  model: "models/giraffe.glb", // Geometrie + Farben (Sculta)
  anim: "models/giraffe_rigged.glb", // Animationsclips (BoneDry)
  rig: "models/giraffe_rig.json", // Gelenke (aus source/giraffe_rig.bd)
};

const CLIP_LABELS = { walk: "Gehen", eat: "Fressen", idle: "Ruhen" };

const JOINT_GROUPS = [
  { title: "Hals & Kopf", joints: { j_neck: "Hals", j_head: "Kopf" } },
  {
    title: "Vorderbeine",
    joints: {
      j_hip_fl: "Schulter links", j_knee_fl: "Knie links",
      j_hip_fr: "Schulter rechts", j_knee_fr: "Knie rechts",
    },
  },
  {
    title: "Hinterbeine",
    joints: {
      j_hip_bl: "Hüfte links", j_knee_bl: "Sprunggelenk links",
      j_hip_br: "Hüfte rechts", j_knee_br: "Sprunggelenk rechts",
    },
  },
  { title: "Schwanz", joints: { j_tail: "Schwanz" } },
];

// ---------- Szene ----------
const viewer = document.getElementById("viewer");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3e6cf);
scene.fog = new THREE.Fog(0xf3e6cf, 14, 30);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(4.2, 3.4, 6.4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.2, 2.2, 0);
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xfff4e0, 0x9a7b55, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -2 });
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(12, 48),
  new THREE.MeshStandardMaterial({ color: 0xe2c896, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function resize() {
  const { clientWidth: w, clientHeight: h } = viewer;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewer);

// ---------- Laden ----------
const status = document.getElementById("status");
const loader = new GLTFLoader();

let rig, skeleton, mixer, clips;
let action = null;
const sliders = new Map();

// ---------- Animation ----------
const modeLabel = document.getElementById("mode");
const playBtn = document.getElementById("play");
const speed = document.getElementById("speed");
const speedOut = document.getElementById("speed-out");

function setMode(text) {
  modeLabel.textContent = text;
}

function buildClipButtons() {
  const box = document.getElementById("clips");
  for (const clip of clips) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = CLIP_LABELS[clip.name] ?? clip.name;
    b.dataset.clip = clip.name;
    b.addEventListener("click", () => playClip(clip));
    box.appendChild(b);
  }
}

function playClip(clip) {
  rig.restore();
  mixer.stopAllAction();
  action = mixer.clipAction(clip);
  action.reset().play();
  action.paused = false;
  playBtn.textContent = "Pause";
  playBtn.disabled = false;
  document.querySelectorAll("#clips .chip").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.clip === clip.name)));
  setMode(`Animation: ${CLIP_LABELS[clip.name] ?? clip.name}`);
}

playBtn.addEventListener("click", () => {
  if (!action) return;
  action.paused = !action.paused;
  playBtn.textContent = action.paused ? "Weiter" : "Pause";
});

speed.addEventListener("input", () => {
  if (mixer) mixer.timeScale = +speed.value;
  speedOut.textContent = `${(+speed.value).toFixed(2)}×`;
});

// ---------- Posen ----------
function enterPoseMode() {
  if (action) {
    mixer.stopAllAction();
    action = null;
    playBtn.disabled = true;
    playBtn.textContent = "Pause";
    document.querySelectorAll("#clips .chip").forEach((b) => b.setAttribute("aria-pressed", "false"));
  }
  setMode("Freie Pose");
}

function buildSliders() {
  const box = document.getElementById("joints");
  for (const group of JOINT_GROUPS) {
    const fs = document.createElement("fieldset");
    fs.innerHTML = `<legend>${group.title}</legend>`;
    for (const [name, label] of Object.entries(group.joints)) {
      const j = rig.joints.get(name);
      if (!j) continue;
      const id = `s-${name}`;
      const row = document.createElement("div");
      row.className = "slider";
      row.innerHTML = `
        <label for="${id}">${label}</label>
        <output for="${id}">0°</output>
        <input id="${id}" type="range" min="${j.min}" max="${j.max}" step="1" value="0">`;
      const input = row.querySelector("input");
      const out = row.querySelector("output");
      input.addEventListener("input", () => {
        enterPoseMode();
        out.textContent = `${rig.setAngle(name, +input.value)}°`;
        rig.apply();
      });
      sliders.set(name, { input, out });
      fs.appendChild(row);
    }
    box.appendChild(fs);
  }
}

function setSliders(values) {
  enterPoseMode();
  for (const [name, { input, out }] of sliders) {
    const v = rig.setAngle(name, values(rig.joints.get(name)));
    input.value = v;
    out.textContent = `${v}°`;
  }
  rig.apply();
}

document.getElementById("reset").addEventListener("click", () => rig && setSliders(() => 0));
document.getElementById("random").addEventListener("click", () =>
  rig && setSliders((j) => Math.round(THREE.MathUtils.lerp(j.min, j.max, Math.random()) * 0.6)));

// ---------- Skelett ----------
document.getElementById("show-skeleton").addEventListener("change", (e) => {
  if (!skeleton) return;
  skeleton.group.visible = e.target.checked;
  rig.model.traverse((o) => {
    if (!o.isMesh) return;
    o.material.transparent = e.target.checked;
    o.material.opacity = e.target.checked ? 0.35 : 1;
    o.material.needsUpdate = true;
  });
});

// ---------- Renderloop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  mixer?.update(dt);
  skeleton?.update();
  controls.update();
  renderer.render(scene, camera);
});

// ---------- Start ----------
async function init() {
  try {
    const [modelGltf, animGltf, rigDef] = await Promise.all([
      loader.loadAsync(FILES.model),
      loader.loadAsync(FILES.anim),
      fetch(FILES.rig).then((r) => {
        if (!r.ok) throw new Error(`${FILES.rig}: HTTP ${r.status}`);
        return r.json();
      }),
    ]);

    const model = modelGltf.scene;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.material.flatShading = true;
        o.material.needsUpdate = true;
      }
    });
    scene.add(model);

    rig = new GiraffeRig(model, rigDef);
    skeleton = new SkeletonView(rig, scene);

    // Die BoneDry-Spuren adressieren die Glieder ueber ihre Namen; sie passen
    // daher direkt auf das farbige Sculta-Modell.
    mixer = new THREE.AnimationMixer(model);
    clips = animGltf.animations;
    const missing = clips.flatMap((c) => c.tracks)
      .map((t) => t.name.split(".")[0])
      .filter((n) => !model.getObjectByName(n));
    if (missing.length) console.warn("Animationsspuren ohne Glied:", [...new Set(missing)]);

    buildClipButtons();
    buildSliders();
    playClip(clips.find((c) => c.name === "idle") ?? clips[0]);
    status.hidden = true;
  } catch (err) {
    console.error(err);
    status.textContent = location.protocol === "file:"
      ? "Die Modelle können über file:// nicht geladen werden. Starte einen lokalen Server (siehe README)."
      : `Fehler beim Laden: ${err.message}`;
    status.classList.add("error");
  }
}

init();
