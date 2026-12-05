// Load Three.js dynamically so a CDN/import-map failure never traps visitors
// behind the preloader or hides the semantic page content.
let THREE, GLTFLoader;
try {
  THREE = await import("three");
  ({ GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"));
} catch (error) {
  console.error("The 3D engine could not be loaded. Showing the non-WebGL experience.", error);
  const notice = document.querySelector("#webgl-fallback");
  if (notice) notice.hidden = false;
  document.querySelector("#loader")?.classList.add("is-hidden");
  document.body.classList.add("webgl-failed");
}

if (THREE && GLTFLoader) {
const $ = (selector) => document.querySelector(selector);
const experience = $(".experience");
const canvas = $("#world");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;
const beats = [...document.querySelectorAll(".beat")];
const progressLabel = $("#progress-label");
const sceneCode = $("#scene-code");
const railCurrent = $("#rail-current");
const railFill = $("#rail-fill");
const loader = $("#loader");
const loaderBar = $("#loader-bar");
const loaderStatus = $("#loader-status");

let renderer, scene, camera, avatarGroup, avatar, modelReady = false;
let targetProgress = 0, progress = 0, pointerX = 0, pointerY = 0;
let animationFrame = 0;
const clock = new THREE.Clock();

// The supplied GLB is a static mesh (no embedded animation clips), so its
// performance is choreographed with transforms, camera moves and lighting.
function setLoadProgress(value, message = "PREPARING THE CHAMBER") {
  const percent = Math.round(clamp(value) * 100);
  if (loaderBar) loaderBar.style.width = `${percent}%`;
  if (loaderStatus) loaderStatus.innerHTML = `${message} <span>— ${String(percent).padStart(2, "0")}%</span>`;
}
function finishLoader() {
  setLoadProgress(1, "CHAMBER READY");
  window.setTimeout(() => loader?.classList.add("is-hidden"), reducedMotion ? 0 : 450);
}

function createWorld() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: window.innerWidth > 760, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    console.warn("WebGL is unavailable; showing the accessible page fallback.", error);
    document.body.classList.add("webgl-failed");
    $("#webgl-fallback").hidden = false;
    finishLoader();
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.25 : 1.65));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070907, 0.045);
  camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0.2, 8.7);

  scene.add(new THREE.HemisphereLight(0xb8ffc2, 0x080d09, 1.55));
  const keyLight = new THREE.DirectionalLight(0xf0fff1, 2.5); keyLight.position.set(3.5, 5, 5); scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x22ff55, 2.1); rimLight.position.set(-4, 1, -3); scene.add(rimLight);
  const greenLight = new THREE.PointLight(0x22ff44, 25, 16); greenLight.position.set(2.4, 1.1, 2); scene.add(greenLight);
  const redLight = new THREE.PointLight(0xc41e2a, 12, 13); redLight.position.set(-3, -1, 1); scene.add(redLight);

  const environment = new THREE.Group(); scene.add(environment);
  const ringMaterial = new THREE.MeshStandardMaterial({ color: 0x22ff44, metalness: .55, roughness: .22, emissive: 0x087a1c, emissiveIntensity: 1.2 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x111a13, metalness: .9, roughness: .2, emissive: 0x06190a, emissiveIntensity: .45 });
  const core = new THREE.Group(); environment.add(core);
  const coreShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.03, 1), darkMetal); core.add(coreShell);
  const coreInner = new THREE.Mesh(new THREE.DodecahedronGeometry(.61, 0), ringMaterial); coreInner.scale.setScalar(.72); core.add(coreInner);
  const rings = [];
  [[1.45,.014],[1.82,.009],[2.15,.008]].forEach(([radius, tube], i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 128), ringMaterial);
    ring.rotation.set(.72 + i * .48, .35 + i * .4, .2 - i * .3); core.add(ring); rings.push(ring);
  });
  const nodeGroup = new THREE.Group(); core.add(nodeGroup);
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 10), ringMaterial);
    bead.position.set(Math.cos(angle) * 1.46, Math.sin(angle) * 1.46, 0); nodeGroup.add(bead);
  }

  // A circular portal and a receding floor grid provide depth between chapters.
  const portal = new THREE.Group(); scene.add(portal);
  for (let i = 0; i < 3; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.2 + i * .42, .009, 8, 128), ringMaterial);
    hoop.rotation.set(Math.PI / 2.3 + i * .18, .2, i * .45); portal.add(hoop);
  }
  const grid = new THREE.GridHelper(42, 60, 0x1a7730, 0x12351b);
  grid.position.y = -2.15; grid.material.transparent = true; grid.material.opacity = .25; scene.add(grid);

  // Deterministic particle field: avoids a different composition on each refresh.
  const particleCount = 420;
  const positions = new Float32Array(particleCount * 3);
  let seed = 417;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (random() - .5) * 17;
    positions[i * 3 + 1] = (random() - .5) * 10;
    positions[i * 3 + 2] = (random() - .5) * 13;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particleMaterial = new THREE.PointsMaterial({ color: 0x8aff9a, size: .018, transparent: true, opacity: .65, depthWrite: false });
  const particles = new THREE.Points(particleGeometry, particleMaterial); scene.add(particles);

  // Floating technical frames enter in the system chapter.
  const systemGroup = new THREE.Group(); scene.add(systemGroup);
  const moduleSpecs = [
    { x: -2.15, y: .5, z: -.2, rz: -.16 },
    { x: 0, y: -.72, z: -.65, rz: .08 },
    { x: 2.15, y: .52, z: -.1, rz: .18 }
  ];
  const modules = moduleSpecs.map((spec, i) => {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry(.9, 1.28, .09);
    const panel = new THREE.Mesh(geometry, darkMetal);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x35ff58, transparent: true, opacity: .8 }));
    group.add(panel, outline);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(.58 + i * .07, .009, 8, 64), ringMaterial);
    orbit.rotation.x = .85 + i * .24; group.add(orbit);
    group.position.set(spec.x, spec.y, spec.z); group.rotation.z = spec.rz; systemGroup.add(group);
    return group;
  });

  avatarGroup = new THREE.Group(); scene.add(avatarGroup); avatarGroup.visible = false;
  const loaderGLB = new GLTFLoader();
  loaderGLB.load("assets/de4kt-hero.glb", (gltf) => {
    avatar = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(avatar);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 3.65 / Math.max(size.y, size.x, size.z, .001);
    avatar.scale.setScalar(scale);
    avatar.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    avatar.traverse((object) => {
      if (!object.isMesh) return;
      object.frustumCulled = true;
      object.castShadow = false;
      object.receiveShadow = false;
      if (Array.isArray(object.material)) object.material = object.material.map((material) => material.clone());
      else if (object.material) object.material = object.material.clone();
    });
    avatarGroup.add(avatar);
    modelReady = true;
    setLoadProgress(1, "MODEL INITIALISED");
    finishLoader();
  }, (event) => {
    if (event.total) setLoadProgress(event.loaded / event.total, "LOADING THE 4KT MODEL");
  }, (error) => {
    console.error("Could not load assets/de4kt-hero.glb", error);
    $("#webgl-fallback").hidden = false;
    finishLoader();
  });

  return { greenLight, core, rings, nodeGroup, portal, particles, systemGroup, modules, moduleSpecs };
}

const world = createWorld();
function updateScrollTarget() {
  if (!experience) return;
  const rect = experience.getBoundingClientRect();
  const travel = Math.max(1, experience.offsetHeight - window.innerHeight);
  targetProgress = clamp(-rect.top / travel);
}
window.addEventListener("scroll", updateScrollTarget, { passive: true });
updateScrollTarget();
window.addEventListener("pointermove", (event) => {
  pointerX = (event.clientX / Math.max(1, window.innerWidth) - .5) * 2;
  pointerY = (event.clientY / Math.max(1, window.innerHeight) - .5) * 2;
}, { passive: true });

function resize() {
  if (!renderer || !camera) return;
  const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.25 : 1.65));
  renderer.setSize(width, height);
}
window.addEventListener("resize", resize, { passive: true });

// Scroll is the timeline. Each keyframe describes the camera and model pose.
const cameraKeys = [
  { p: 0, cam: [0, .15, 8.8], look: [0, -.05, 0], model: [1.55, 0, 0], rot: [-.02, -.2, 0], scale: 1.0 },
  { p: .17, cam: [-.18, .05, 7.4], look: [.1, -.05, 0], model: [1.55, 0, 0], rot: [0, .28, 0], scale: 1.04 },
  { p: .33, cam: [.35, .02, 5.8], look: [.25, -.12, 0], model: [1.48, 0, 0], rot: [0, 1.0, 0], scale: 1.14 },
  { p: .49, cam: [-.3, .1, 7.1], look: [0, -.1, 0], model: [1.42, 0, 0], rot: [0, 2.3, 0], scale: 1.05 },
  { p: .66, cam: [0, .1, 8.5], look: [0, 0, 0], model: [1.75, 0, -.3], rot: [0, 3.2, 0], scale: .88 },
  { p: .83, cam: [.05, .15, 8.3], look: [0, 0, 0], model: [1.45, 0, 0], rot: [0, 4.4, 0], scale: 1.0 },
  { p: 1, cam: [0, .1, 8.7], look: [0, 0, 0], model: [1.3, 0, 0], rot: [0, 6.0, 0], scale: 1.0 }
];
function sampleKeys(value) {
  let index = 0;
  while (index < cameraKeys.length - 2 && value > cameraKeys[index + 1].p) index++;
  const a = cameraKeys[index], b = cameraKeys[index + 1];
  const t = smooth(a.p, b.p, value);
  const mix = (key) => a[key].map((v, i) => lerp(v, b[key][i], t));
  return { cam: mix("cam"), look: mix("look"), model: mix("model"), rot: mix("rot"), scale: lerp(a.scale, b.scale, t) };
}

function render() {
  animationFrame = requestAnimationFrame(render);
  if (!renderer || !scene || !camera || !world) return;
  const dt = Math.min(clock.getDelta(), .04);
  const time = clock.elapsedTime;
  progress += (targetProgress - progress) * (reducedMotion ? 1 : .075);
  const pose = reducedMotion ? cameraKeys[0] : sampleKeys(progress);
  const mobile = window.innerWidth < 760;
  const activeIndex = Math.min(6, Math.floor(progress * 7));

  const coreFade = 1 - smooth(.12, .29, progress);
  const avatarFade = reducedMotion ? 1 : smooth(.13, .27, progress) * (1 - smooth(.79, .96, progress));
  world.core.visible = !reducedMotion && coreFade > .012;
  world.core.position.set(mobile ? .55 : .2, .1, -.15);
  world.core.scale.setScalar((mobile ? .76 : 1) * (1 + smooth(.08, .28, progress) * .16));
  world.core.rotation.set(reducedMotion ? 0 : Math.sin(time * .2) * .12, reducedMotion ? 0 : time * .14 + progress * 2.2, reducedMotion ? 0 : Math.cos(time * .16) * .08);
  world.rings.forEach((ring, i) => { ring.rotation.z += reducedMotion ? 0 : dt * (.08 + i * .025); });
  world.nodeGroup.rotation.z = reducedMotion ? 0 : -time * .12;
  world.portal.visible = !reducedMotion && progress > .34 && progress < .9;
  world.portal.position.set(0, .05, -2.6);
  world.portal.rotation.y = progress * 1.8;
  world.portal.scale.setScalar(.7 + smooth(.34, .57, progress) * .55);
  world.particles.rotation.y = reducedMotion ? 0 : time * .009;
  world.particles.rotation.x = reducedMotion ? 0 : Math.sin(time * .12) * .025;
  world.greenLight.intensity = reducedMotion ? 22 : 22 + Math.sin(time * 1.35) * 4;

  if (modelReady && avatarGroup) {
    avatarGroup.visible = avatarFade > .01;
    avatarGroup.position.set(pose.model[0] + (mobile ? -.45 : 0), pose.model[1], pose.model[2]);
    avatarGroup.rotation.set(pose.rot[0], pose.rot[1] + (reducedMotion ? 0 : Math.sin(time * .32) * .035), pose.rot[2]);
    avatarGroup.scale.setScalar(pose.scale * avatarFade * (mobile ? .92 : 1));
  }
  const systemFade = reducedMotion ? 0 : smooth(.55, .68, progress) * (1 - smooth(.88, .98, progress));
  world.systemGroup.visible = systemFade > .01;
  world.systemGroup.position.set(mobile ? 0 : -.15, 0, -.5);
  world.systemGroup.scale.setScalar(.78 + systemFade * .22);
  world.modules.forEach((module, i) => {
    module.rotation.y = reducedMotion ? 0 : Math.sin(time * .4 + i * 1.5) * .22;
    module.position.y = world.moduleSpecs[i].y + (reducedMotion ? 0 : Math.sin(time * .65 + i * 2) * .1);
  });

  camera.position.set(pose.cam[0] + pointerX * (reducedMotion ? 0 : .12), pose.cam[1] - pointerY * (reducedMotion ? 0 : .08), pose.cam[2]);
  camera.lookAt(...pose.look);
  beats.forEach((beat, index) => {
    const active = index === activeIndex;
    beat.classList.toggle("active", active);
    beat.setAttribute("aria-hidden", String(!active));
  });
  const percent = Math.round(progress * 100);
  progressLabel.textContent = `${String(percent).padStart(2, "0")}%`;
  sceneCode.textContent = `SEQUENCE 0${activeIndex + 1} — 07`;
  railCurrent.textContent = `0${activeIndex + 1}`;
  railFill.style.height = `${progress * 100}%`;
  renderer.render(scene, camera);
}
if (world) render();
else {
  // Keep the chapter text in sync with scrolling when WebGL cannot initialise.
  const fallbackUpdate = () => {
    const index = Math.min(6, Math.floor(targetProgress * 7));
    beats.forEach((beat, i) => beat.classList.toggle("active", i === index));
  };
  window.addEventListener("scroll", fallbackUpdate, { passive: true });
}

// Accessible compact navigation; links close the panel after activation.
const menuToggle = $("#menu-toggle");
const mobileNav = $("#mobile-nav");
menuToggle?.addEventListener("click", () => {
  const open = menuToggle.getAttribute("aria-expanded") !== "true";
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  mobileNav.hidden = !open;
});
mobileNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  mobileNav.hidden = true;
  menuToggle?.setAttribute("aria-expanded", "false");
  menuToggle?.setAttribute("aria-label", "Open navigation");
}));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobileNav && !mobileNav.hidden) {
    mobileNav.hidden = true;
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.focus();
  }
});

$("#year").textContent = new Date().getFullYear();
window.addEventListener("pagehide", () => cancelAnimationFrame(animationFrame));

} // end Three.js-enabled experience
